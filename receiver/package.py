"""Build the Apple silicon receiver ZIP. Run with python3 receiver/package.py."""
import os
from pathlib import Path
import stat
import subprocess
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parent
DEST = ROOT.parent / 'cloudflare' / 'receiver.zip'
NAME = '180 Live Receiver'
README = """180 Live Receiver for Apple silicon Macs

Development build. This executable is not notarized. Only open it if you
trust its source. Follow your organization's Mac security policy.

1. Put the Mac and phone on the same trusted local network. Keep these
   ports private. Do not forward them through your router.
2. Extract this ZIP. Double-click 180 Live Receiver to start it in Terminal.
   Leave the Terminal window open while using the camera.
3. In desktop Chrome, open 180 Live, choose Blackmagic Camera and click
   Connect to Preview. Follow Studio's phone setup instructions. Check the
   picture in Preview before TAKE.
4. When finished, stop the camera feed. Press Control-C in Terminal to
   stop the receiver.

Network access
  TCP 1935              Local network RTMP video and audio input
  HTTP 18181            Local network camera setup XML
  127.0.0.1:18180       Local Chrome connection on this Mac only

RTMP and HTTP are unencrypted. Use a trusted network.
Keep the QR code and imported preset private. The receiver saves the
publisher key locally in the 180 Live Receiver folder under Application
Support. Run with -rotate-key to invalidate the old key and pair again.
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


def main():
    with tempfile.TemporaryDirectory(dir=DEST.parent) as folder:
        binary = Path(folder) / NAME
        go('build', '-mod=readonly', '-trimpath', '-ldflags=-s -w', '-buildvcs=false',
           '-o', str(binary), '.')
        archive = Path(folder) / DEST.name
        with ZipFile(archive, 'w') as out:
            add(out, NAME, binary.read_bytes(), 0o755)
            add(out, 'README.txt', README)
            add(out, 'Third-party notices.txt', notices())
        archive.replace(DEST)
    print(f'Created {DEST} ({DEST.stat().st_size:,} bytes)')


if __name__ == '__main__':
    main()
