"""Build the Apple silicon receiver ZIP, or run python3 receiver/package.py youtube."""
import argparse
import os
from pathlib import Path
import stat
import subprocess
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parent
WORKER = ROOT.parent / 'cloudflare'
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

YOUTUBE_README = """180 Live YouTube for Apple silicon Macs

This development build is not notarized. Only open it if you trust its
source. Follow your organization's Mac security policy.

WARNING: This helper can send real video and audio to YouTube. Use a
separate Private test stream in YouTube Studio, with Auto-start OFF.
Use only its dedicated test stream key. Never use the regular show key.
Keep the key private and check the audience setting before sending media.

1. Extract the ZIP. Double-click 180 Live YouTube to run it in Terminal.
   Leave that window open during the test.
2. On this same Mac, open https://present.thedominicmontoya.com/ in Chrome.
   In Studio, choose YouTube test and follow the instructions.
3. When finished, stop sending in 180 Live. Check YouTube Studio and end
   any active broadcast there. Press Control-C in Terminal to quit.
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


def notices(target):
    sdk = Path(go('env', 'GOROOT'))
    parts = [go('env', 'GOVERSION'), (sdk / 'LICENSE').read_text(), (sdk / 'PATENTS').read_text()]
    # Use the target dependency graph so unused Go test modules stay out.
    template = '{{if .Module}}{{if not .Module.Main}}{{.Module.Path}} {{.Module.Version}} {{.Module.Dir}}{{end}}{{else}}{{.ImportPath}}{{end}}'
    deps = set(go('list', '-mod=readonly', '-buildvcs=false', '-deps', '-f', template, target).splitlines())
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
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('helper', nargs='?', choices=['receiver', 'youtube'], default='receiver')
    if parser.parse_args().helper == 'youtube':
        target, name, readme = './youtube', '180 Live YouTube', YOUTUBE_README
        dest = WORKER / 'assets' / 'youtube.zip'
    else:
        target, name, readme = '.', NAME, README
        dest = WORKER / 'receiver.zip'
    dest.parent.mkdir(exist_ok=True)
    # Build outside the static assets directory so only the finished ZIP is served.
    with tempfile.TemporaryDirectory(dir=WORKER) as folder:
        binary = Path(folder) / name
        go('build', '-mod=readonly', '-trimpath', '-ldflags=-s -w', '-buildvcs=false',
           '-o', str(binary), target)
        archive = Path(folder) / dest.name
        with ZipFile(archive, 'w') as out:
            add(out, name, binary.read_bytes(), 0o755)
            add(out, 'README.txt', readme)
            add(out, 'Third-party notices.txt', notices(target))
        archive.replace(dest)
    print(f'Created {dest} ({dest.stat().st_size:,} bytes)')


if __name__ == '__main__':
    main()
