"""Test Studio's encoder against a loopback-only Go test bridge and RTMP sink.

Requires Playwright Chromium, Go, FFmpeg and ffprobe. Port 18182 must be free.
Only the test binary may bind the bridge. No live account or credential is used.
"""
from array import array
from contextlib import contextmanager
import json
import os
from pathlib import Path
import re
import select
import signal
import subprocess
import tempfile
import time

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parent
ORIGIN = 'https://present.thedominicmontoya.com'
SOCKET = 'ws://127.0.0.1:18182/test'
KEY = 'aaaa-bbbb-cccc-dddd-eeee'


@contextmanager
def helper(name, marker, **options):
    env = dict(os.environ, GOTOOLCHAIN='local', **options)
    scratch = Path('/workspace/scratch')
    if (scratch / 'go/bin/go').exists():
        env['PATH'] = str(scratch / 'go/bin') + os.pathsep + env['PATH']
        env.setdefault('GOPATH', str(scratch / 'gopath'))
        env.setdefault('GOCACHE', str(scratch / 'gocache'))
    test = subprocess.Popen(
        ['go', 'test', './youtube', '-run', '^' + name + '$', '-v', '-count=1', '-timeout=120s'],
        cwd=ROOT / 'receiver', env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        start_new_session=True)
    try:
        # Never connect to a helper that was already running on the machine.
        deadline = time.monotonic() + 60
        out = b''
        while marker not in out:
            if not select.select([test.stdout], [], [], max(0, deadline-time.monotonic()))[0]:
                raise RuntimeError('Timed out starting test bridge')
            line = os.read(test.stdout.fileno(), 8192)
            if not line:
                raise RuntimeError('Test bridge unavailable: ' + out.decode(errors='replace'))
            out += line
        if test.poll() is not None:
            raise RuntimeError('Test bridge exited')
        yield test, out.decode()
    finally:
        if test.poll() is None:
            # Stop both go test and the test process it spawned.
            os.killpg(test.pid, signal.SIGTERM)
            test.wait(timeout=5)
        test.stdout.close()


def take(page, scene):
    page.locator('#scenes').get_by_role('button', name=scene, exact=True).click()
    page.click('#take')
    expect(page.locator('#proName')).to_have_text(scene)
    # A small grayscale copy of clean Program for the decoded-frame comparison.
    return bytes(page.locator('#prog').evaluate("""canvas => {
        const c=document.createElement('canvas')
        c.width=96; c.height=54
        const ctx=c.getContext('2d')
        ctx.imageSmoothingQuality='high'
        ctx.drawImage(canvas,0,0,c.width,c.height)
        const rgb=ctx.getImageData(0,0,c.width,c.height).data
        const y=[]
        for(let i=0;i<rgb.length;i+=4)y.push(Math.round(.299*rgb[i]+.587*rgb[i+1]+.114*rgb[i+2]))
        return y
    }"""))


def browser_test(browser, test):
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    page.context.grant_permissions(['local-network-access'], origin=ORIGIN)
    page.set_default_timeout(8000)
    errors = []
    sockets = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('websocket', lambda ws: sockets.append(ws.url))
    html = (ROOT / 'cloudflare/rehearsal.html').read_text(encoding='utf-8')

    def serve(route):
        if route.request.url == ORIGIN + '/' and route.request.is_navigation_request():
            route.fulfill(content_type='text/html; charset=utf-8', body=html)
        else:
            errors.append('unexpected network request')
            route.abort()

    page.route('**/*', serve)
    page.add_init_script("""window.WebSocket = class extends WebSocket {
        constructor(url, ...args) {
            if (String(url) !== 'ws://127.0.0.1:18182/test') throw Error('Unexpected socket')
            super(url, ...args)
        }
    }""")
    page.goto(ORIGIN + '/')
    loc = page.locator
    page.click('#cut')
    standby = take(page, 'Standby')
    page.click('#ytOpen')
    expect(loc('#ytKey')).to_have_value('')
    expect(loc('#ytConfirm')).not_to_be_checked()
    page.fill('#ytKey', KEY)
    expect(loc('#ytStart')).to_be_disabled()
    page.click('#ytClose')
    expect(loc('#ytKey')).to_have_value('')
    page.click('#ytOpen')
    page.fill('#ytKey', KEY)
    expect(loc('#ytSilent')).to_be_hidden()
    loc('#ytConfirm').check()
    assert not sockets, 'Encoder started before explicit Start'
    assert test.poll() is None, 'Loopback test bridge stopped'
    expect(loc('#ytStart')).to_be_enabled()
    page.click('#ytStart')
    expect(loc('#ytState')).to_contain_text('Sending', timeout=15000)
    expect(loc('#ytKey')).to_have_value('')
    assert sockets == [SOCKET]
    expect(loc('#ytDialog')).to_be_hidden()
    page.wait_for_timeout(1600)
    slides = take(page, 'Slides')
    page.wait_for_timeout(1800)
    expect(loc('#ytState')).to_contain_text('Silent')
    page.click('#ytStop')
    expect(loc('#ytState')).not_to_contain_text('Sending')
    expect(loc('#ytKey')).to_have_value('')
    assert not page.evaluate("""key => [localStorage, sessionStorage].some(
        storage => JSON.stringify(storage).includes(key)) || document.body.innerText.includes(key)""", KEY)
    page.reload()
    page.click('#ytOpen')
    expect(loc('#ytKey')).to_have_value('')
    expect(loc('#ytConfirm')).not_to_be_checked()
    assert sockets == [SOCKET], 'Unexpected reconnect after Stop'
    print('PASS: explicit start, confirmed loopback delivery, key cleared and no restart after Stop')
    page.click('#ytClose')
    page.context.grant_permissions(['microphone', 'local-network-access'], origin=ORIGIN)
    page.click('#inputs')
    page.click('#connectAudio')
    expect(loc('#audioInfo')).to_contain_text('connected.')
    page.click('#closeInputs')
    # Force this fallback on platforms with a native AAC encoder too.
    page.evaluate('window.AudioEncoder = undefined')
    page.click('#ytOpen')
    expect(loc('#ytSilent')).to_be_visible()
    page.fill('#ytKey', KEY)
    loc('#ytConfirm').check()
    expect(loc('#ytStart')).to_be_disabled()
    loc('#ytSilent').check()
    expect(loc('#ytStart')).to_be_enabled()
    page.click('#ytClose')
    expect(loc('#ytKey')).to_have_value('')
    assert sockets == [SOCKET] and not errors, errors
    print('PASS: a microphone without AAC support requires explicit silent-test consent')
    return standby, slides


def verify(folder, standby, slides):
    def probe(output):
        return json.loads(subprocess.check_output([
            'ffprobe', '-v', 'error', '-count_frames', '-show_streams', '-of', 'json', output
        ]))['streams']
    picture, sound = folder/'program.h264', folder/'program.aac'
    video, = probe(picture)
    audio, = probe(sound)
    assert (video['codec_name'], video['width'], video['height']) == ('h264', 1280, 720)
    assert (audio['codec_name'], audio['channels'], audio['sample_rate']) == ('aac', 2, '48000')
    assert int(video['nb_read_frames']) >= 10 and int(audio['nb_read_frames']) >= 40
    decode = ['ffmpeg', '-nostdin', '-v', 'error', '-i']
    pcm = subprocess.check_output(decode + [sound, '-vn', '-f', 's16le', '-'])
    assert pcm and max(map(abs, array('h', pcm))) < 50, 'Expected silent AAC'
    raw = subprocess.check_output(decode + [
        picture, '-an', '-vf', 'scale=96:54:flags=area,format=gray', '-fps_mode', 'passthrough', '-f', 'rawvideo', '-'])
    n = len(standby)
    frames = [raw[i:i+n] for i in range(0, len(raw), n)]

    def difference(a, b):
        return sum(abs(x-y) for x, y in zip(a, b)) / n

    # Decode both sides of the TAKE. A frozen preview or the operator window
    # should not resemble the clean Program canvas before and after the cut.
    assert difference(standby, slides) > 5
    for frame, expected, other in [(frames[0], standby, slides), (frames[-1], slides, standby)]:
        distance = difference(frame, expected)
        assert distance < 6 and distance < difference(frame, other) / 2, distance
    print('PASS: decoded clean H.264 720p Standby → Slides and silent stereo AAC at 48 kHz')


def main():
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        with helper('TestCaptureProgram', b'Test sink ready', ONE80_TEST_CAPTURE=temp) as (sink, output):
            address = re.search(r'Test sink ready (127\.0\.0\.1:\d+)', output)[1]
            with helper('TestLoopbackBridge', b'Test bridge ready', ONE80_TEST_SINK=address) as (test, _):
                browser = pw.chromium.launch(executable_path=os.getenv('CHROME'),
                                             args=['--use-fake-device-for-media-stream'])
                try:
                    assert sink.poll() is None, 'Local RTMP listener failed'
                    frames = browser_test(browser, test)
                    result, _ = sink.communicate(timeout=10)
                    assert sink.returncode == 0, result.decode(errors='replace')
                    verify(Path(temp), *frames)
                finally:
                    browser.close()


if __name__ == '__main__':
    main()
