"""Record actual browser canvas clips locally, with synthetic browser audio only."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

from playwright.sync_api import expect, sync_playwright

origin = 'http://127.0.0.1:32191/'
html = Path(sys.argv[1] if len(sys.argv)>1 else '180-Live.html').read_text(encoding='utf-8')


@contextmanager
def session(pw, profile):
    browser = pw.chromium.launch_persistent_context(
        profile, executable_path=os.getenv('CHROME'), permissions=['microphone'],
        args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'])
    errors = []

    def serve(route):
        if route.request.url == origin and route.request.is_navigation_request():
            route.fulfill(content_type='text/html; charset=utf-8', body=html)
        else:
            errors.append(route.request.url)
            route.abort()
    browser.route('**/*', serve)
    page = browser.new_page()
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.set_default_timeout(6000)
    page.goto(origin)
    try:
        yield page
        assert not errors, errors
    finally:
        browser.close()


def download(page):
    with page.expect_download() as pending:
        page.click('#recordDownload')
    path = pending.value.path()
    tracks = json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', '-count_frames', '-show_streams', '-of', 'json', path
    ]))['streams']
    video = next(t for t in tracks if t['codec_type'] == 'video')
    assert (video['width'], video['height']) == (1280, 720)
    assert int(video['nb_read_frames']) >= 3
    return path.read_bytes(), {t['codec_type'] for t in tracks}


def check(pw, profile):
    with session(pw, profile) as page:
        expect(page.locator('#recordBadge')).to_be_hidden()
        expect(page.locator('#recordDownload')).to_be_hidden()
        page.click('#recordStart')
        expect(page.locator('#recordBadge')).to_contain_text('REC')
        page.click('[data-go=present]')
        page.wait_for_timeout(1100)
        page.click('[data-go=live]')
        page.click('#recordStop')
        expect(page.locator('#recordBadge')).to_be_hidden()
        data, tracks = download(page)
        assert tracks == {'video'}
        page.on('dialog', lambda dialog: dialog.accept())
        page.get_by_role('button', name='Keep in browser').click()
        expect(page.locator('#recordings')).to_contain_text('Saved in this browser')
        print('PASS: actual silent Program capture, cross-view recording and explicit browser save')

        page.click('#inputs')
        page.click('#connectAudio')
        expect(page.locator("#audioInfo")).to_contain_text("connected.")
        expect(page.locator('#stopAudio')).to_be_enabled()
        page.click('#closeInputs')
        page.click('#recordStart')
        expect(page.locator('#recordStatus')).to_contain_text('with selected audio')
        page.wait_for_timeout(1200)
        page.click('#recordStop')
        expect(page.locator('#recordBadge')).to_be_hidden()
        _, tracks = download(page)
        assert tracks == {'video', 'audio'}
        expect(page.locator('#stopAudio')).to_be_enabled()
        expect(page.locator('#recordings a')).to_have_count(1)
        page.evaluate("() => { HTMLCanvasElement.prototype.captureStream = () => { throw Error('blocked') } }")
        page.click('#recordStart')
        expect(page.locator('#recordStatus')).to_contain_text('could not start')
        expect(page.locator('#recordBadge')).to_be_hidden()
        expect(page.locator('#recordDownload')).to_be_visible()
        expect(page.locator('#recordings a')).to_have_count(1)
        print('PASS: selected synthetic audio, multiple clips and start failure preserve downloads')

    with session(pw, profile) as page:
        expect(page.locator('#recordDownload')).to_be_visible()
        expect(page.locator('#recordings a')).to_have_count(0)
        assert download(page)[0] == data
        page.once('dialog', lambda dialog: dialog.dismiss())
        remove = page.get_by_role('button', name='Delete browser copy')
        remove.click()
        expect(page.locator('#recordDownload')).to_be_visible()
        page.once('dialog', lambda dialog: dialog.accept())
        remove.click()
        expect(page.locator('#recordDownload')).to_be_hidden()
        page.reload()
        page.evaluate("""() => new Promise((resolve, reject) => {
            const req = indexedDB.open('180.live.recordings')
            req.onsuccess = () => {
                const count = req.result.transaction('clips').objectStore('clips').count()
                count.onsuccess = () => count.result === 0 ? resolve() : reject(Error('clip remains'))
            }
        })""")
        print('PASS: only requested clip persisted across restart, confirmed browser deletion')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as profile, sync_playwright() as pw:
        check(pw, profile)
