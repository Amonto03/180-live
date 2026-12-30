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
    expected = (ROOT / 'cloudflare/rehearsal.html').read_bytes()
    revision = git('rev-parse', 'HEAD')
    run('git', 'push', 'origin', 'HEAD:refs/heads/rehearsal')
    if git('ls-remote', 'origin', 'refs/heads/rehearsal').split()[0] != revision:
        sys.exit('Remote revision changed. Deployment stopped.')
    wrangler = shutil.which('wrangler')
    cli = [wrangler] if wrangler else ['npx', '--yes', 'wrangler@4.177.0']
    run(*cli, 'deploy', '--config', 'wrangler.jsonc')
    for attempt in range(8):
        result = subprocess.run(['curl', '--fail', '--silent', '--show-error', '--max-time', '12', SITE],
                                stdout=subprocess.PIPE)
        if result.returncode == 0 and result.stdout == expected:
            package = subprocess.run(['curl', '--fail', '--silent', '--show-error', '--max-time', '25', SITE+'receiver.zip'],
                                     stdout=subprocess.PIPE)
            if package.returncode or package.stdout != (ROOT/'cloudflare/receiver.zip').read_bytes():
                time.sleep(3)
                continue
            print('Verified Studio and Mac receiver', SITE, revision[:8])
            return
        time.sleep(3)
    sys.exit('The public response did not match this build. Verify the deployment.')


if __name__ == '__main__':
    publish()
