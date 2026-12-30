"""Build the Apple silicon receiver ZIP. Run with python3 receiver/package.py."""
import os
import hashlib
import struct
from pathlib import Path
import stat
import plistlib
import shutil
import sys
import re
import subprocess
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parent
DEST = ROOT.parent / 'cloudflare' / 'receiver.zip'
VERSION = re.search(r'const receiverVersion = "([0-9]+)"', (ROOT/'main.go').read_text()).group(1)
NAME = '180 Live Receiver ' + VERSION
README = f"""{NAME} for Apple silicon Macs

Development build with an ad hoc signature, without Apple notarization.
Only open it if you trust its source. Follow your organization's Mac
security policy.

1. Put the Mac and phone on the same trusted local network. Keep these
   ports private. Do not forward them through your router.
2. Stop older receivers with Control-C in Terminal. Unzip the download.
   Open {NAME}.app. Leave the receiver window open.
   If macOS cannot verify the developer, read Apple's guidance before
   deciding whether to approve this app in Privacy & Security.
   https://support.apple.com/en-us/102445
   Do not override a damaged file or malware detection warning.
3. In desktop Chrome, open 180 Live, choose Blackmagic Camera and click
   Connect to Preview. Follow Studio's phone setup instructions. Check the
   picture in Preview before TAKE.
4. When finished, stop the camera feed, then click Stop Receiver.

Network access
  TCP 1935              Local network RTMP video and audio input
  HTTP 18181            Local network camera setup XML
  127.0.0.1:18180       Local Chrome connection on this Mac only

RTMP and HTTP are unencrypted. Use a trusted network.
Keep the QR code and imported preset private. The receiver saves the
publisher key locally in the 180 Live Receiver folder under Application
Support. The command-line options -console and -rotate-key are available
for diagnostics and rotating a compromised key, respectively.
The Mac Bonjour name lets you keep using a preset after an IP change.
If local name resolution fails, scan the code for a current IP preset.
"""


def go(*args):
    env = os.environ.copy()
    env.update(GOOS='darwin', GOARCH='arm64', CGO_ENABLED='0', GOTOOLCHAIN='local',
               GOWORK='off', GOFLAGS='')
    # Support the workspace Go installation as well as a developer's own SDK.
    scratch = Path('/workspace/scratch')
    if (scratch / 'go/bin/go').is_file():
        env['PATH'] = str(scratch / 'go/bin') + os.pathsep + env['PATH']
        env.setdefault('GOPATH', str(scratch / 'gopath'))
        env.setdefault('GOCACHE', str(scratch / 'gocache'))
    return subprocess.check_output(['go', *args], cwd=ROOT, env=env, text=True).strip()


def notices():
    sdk = Path(go('env', 'GOROOT'))
    parts = [go('env', 'GOVERSION'), (sdk / 'LICENSE').read_text(), (sdk / 'PATENTS').read_text()]
    # Use the target dependency graph so unused Go test modules stay out.
    template = '{{if .Module}}{{if not .Module.Main}}{{.Module.Path}} {{.Module.Version}} {{.Module.Dir}}{{end}}{{else}}{{.ImportPath}}{{end}}'
    deps = set(go('list', '-mod=readonly', '-buildvcs=false', '-deps', '-f', template, '.').splitlines())
    for path in sorted((sdk / 'src/vendor').glob('golang.org/x/*/LICENSE')):
        name = path.parent.relative_to(sdk / 'src').as_posix()
        if any(dep.startswith(name + '/') for dep in deps):
            parts.extend([name, path.read_text()])
    for dep in sorted(deps):
        if ' ' not in dep:
            continue
        name, version, directory = dep.split(' ', 2)
        parts.extend([f'{name} {version}', (Path(directory) / 'LICENSE').read_text()])
        extra = Path(directory) / 'NOTICE'
        if extra.is_file():
            parts.append(extra.read_text())
    return '\n\n'.join(parts)


def add(archive, name, data, mode=0o644):
    # Fixed timestamps and Unix permission bits also work when built on Linux.
    item = ZipInfo(name, (2020, 1, 1, 0, 0, 0))
    item.create_system = 3
    item.external_attr = (stat.S_IFREG | mode) << 16
    archive.writestr(item, data, compress_type=ZIP_DEFLATED, compresslevel=9)


def verify_adhoc(binary):
    """Check the arm64 executable and ad hoc CodeDirectory, including bundle metadata.

    rcodesign verify expects a CMS certificate, absent on a development build.
    This integrity check makes no claim about Developer ID or notarization.
    """
    data = binary.read_bytes()
    def require(ok):
        if not ok:
            raise ValueError('Invalid receiver bundle signature or architecture')
    require(struct.unpack_from('<II',data)==(0xfeedfacf,0x100000c))
    pos=32
    for _ in range(struct.unpack_from('<I',data,16)[0]):
        kind,length=struct.unpack_from('<II',data,pos)
        if kind==0x1d:  # LC_CODE_SIGNATURE
            offset,size=struct.unpack_from('<II',data,pos+8)
            break
        pos+=length
    else:
        raise ValueError('Missing code signature')
    signature=data[offset:offset+size]
    magic,total,count=struct.unpack_from('>III',signature)
    require(magic==0xfade0cc0 and total<=len(signature))
    blobs={}
    for i in range(count):
        slot,at=struct.unpack_from('>II',signature,12+8*i)
        length=struct.unpack_from('>I',signature,at+4)[0]
        blobs[slot]=signature[at:at+length]
    directory=blobs[0]
    magic,_,_,flags,first,_,special,pages,limit=struct.unpack_from('>9I',directory)
    require(magic==0xfade0c02 and flags&2 and limit==offset and special>=3)
    require(directory[36:38]==bytes([32,2]))  # SHA-256
    page_size=1<<directory[39]
    require(pages==(limit+page_size-1)//page_size)
    def check(slot, contents):
        start=first+slot*32
        require(directory[start:start+32]==hashlib.sha256(contents).digest())
    root=binary.parent.parent
    check(-1,(root/'Info.plist').read_bytes())
    check(-2,blobs[2])
    check(-3,(root/'_CodeSignature'/'CodeResources').read_bytes())
    for i in range(pages):
        check(i,data[i*page_size:min(limit,(i+1)*page_size)])


def sign(bundle, binary):
    # A development signature binds the executable and bundle metadata.
    # Distribution still requires Apple Developer ID and notarization.
    if sys.platform == 'darwin':
        subprocess.run(['codesign','--force','--sign','-','--timestamp=none',bundle],check=True)
        subprocess.run(['codesign','--verify','--strict',bundle],check=True)
    else:
        tool = shutil.which('rcodesign') or '/workspace/scratch/signing/rcodesign'
        if not Path(tool).is_file():
            raise SystemExit("Install apple-codesign 0.29.0 (rcodesign) or build on macOS.")
        subprocess.run([tool, 'sign', '--config-file', '/dev/null', bundle], check=True)
        verify_adhoc(binary)


def main():
    with tempfile.TemporaryDirectory(dir=DEST.parent) as folder:
        bundle = Path(folder) / (NAME+'.app')
        contents = bundle / 'Contents'
        binary = contents / 'MacOS' / 'Receiver'
        binary.parent.mkdir(parents=True)
        (contents/'Info.plist').write_bytes(plistlib.dumps(dict(
            CFBundleIdentifier='com.thedominicmontoya.live.receiver',
            CFBundleName=NAME, CFBundleDisplayName=NAME,
            CFBundlePackageType='APPL', CFBundleExecutable=binary.name,
            CFBundleInfoDictionaryVersion='6.0', CFBundleVersion=VERSION,
            CFBundleShortVersionString=VERSION+'.0', LSMinimumSystemVersion='13.0',
            LSBackgroundOnly=True, NSLocalNetworkUsageDescription=
            'Receive camera video and audio and serve the private phone setup page on your local network.')))
        go('build', '-mod=readonly', '-trimpath', '-ldflags=-s -w', '-buildvcs=false',
           '-o', str(binary), '.')
        sign(bundle, binary)
        archive = Path(folder) / DEST.name
        with ZipFile(archive, 'w') as out:
            for file in sorted(contents.rglob('*')):
                if file.is_file():
                    add(out, file.relative_to(folder).as_posix(), file.read_bytes(),
                        0o755 if file == binary else 0o644)
            add(out, 'README.txt', README)
            add(out, 'Third-party notices.txt', notices())
        archive.replace(DEST)
    print(f'Created {DEST} ({DEST.stat().st_size:,} bytes)')


if __name__ == '__main__':
    main()
