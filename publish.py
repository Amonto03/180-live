"""Publish a tested rehearsal commit and verify the signed-out response."""
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE = 'https://present.thedominicmontoya.com/'


def run(*args):
    subprocess.run(args, cwd=ROOT, check=True)


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT, text=True).strip()


def publish():
    if git('branch', '--show-current') != 'rehearsal':
        sys.exit('Publish only from rehearsal.')
    target = git('remote', 'get-url', '--push', 'origin')
    if target.removesuffix('.git').lower() not in (
        'https://github.com/amonto03/180-live', 'git@github.com:amonto03/180-live'
    ):
        sys.exit('Unexpected GitHub destination.')
    run(sys.executable, 'build.py')
    if git('status', '--porcelain'):
        sys.exit('Review and commit the rebuilt rehearsal before publishing.')
    run('node', '--test', 'cloudflare/check.mjs')
    expected = {
        '': (ROOT / 'cloudflare/rehearsal.html').read_bytes(),
        'receiver.zip': (ROOT / 'cloudflare/receiver.zip').read_bytes(),
        'youtube.zip': (ROOT / 'cloudflare/assets/youtube.zip').read_bytes(),
    }
    revision = git('rev-parse', 'HEAD')
    run('git', 'push', 'origin', 'HEAD:refs/heads/rehearsal')
    if git('ls-remote', 'origin', 'refs/heads/rehearsal').split()[0] != revision:
        sys.exit('Remote revision changed. Deployment stopped.')
    wrangler = shutil.which('wrangler')
    cli = [wrangler] if wrangler else ['npx', '--yes', 'wrangler@4.177.0']
    run(*cli, 'deploy', '--config', 'wrangler.jsonc')
    for attempt in range(8):
        for path, data in expected.items():
            result = subprocess.run(['curl', '--fail', '--silent', '--show-error', '--max-time',
                                     '25' if path else '12', SITE + path], stdout=subprocess.PIPE)
            if result.returncode or result.stdout != data:
                print('Waiting for the current build at', SITE + path)
                break
        else:
            print('Verified Studio, Mac receiver and YouTube helper', SITE, revision[:8])
            return
        time.sleep(3)
    sys.exit('The public response did not match this build. Verify the deployment.')


if __name__ == '__main__':
    publish()
