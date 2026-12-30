"""Real browser storage and backup tests on an intercepted origin. No server or network."""
import json
import os
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

URL = 'http://127.0.0.1:32191/'
KEY = '180.present.rundown.v2'
LEGACY = '180.present.rundown.v1'
HTML = Path(sys.argv[1] if len(sys.argv) > 1 else '180-Live.html').read_text(encoding='utf-8')


@contextmanager
def session(pw, profile):
    browser = pw.chromium.launch_persistent_context(profile, executable_path=os.getenv('CHROME'),
                                                   viewport={'width': 1440, 'height': 900})
    errors = []

    def serve(route):
        if route.request.url == URL and route.request.is_navigation_request():
            route.fulfill(content_type='text/html; charset=utf-8', body=HTML)
        else:
            errors.append(route.request.url)
            route.abort()

    browser.route('**/*', serve)
    browser.on('weberror', lambda error: errors.append(str(error.error)))
    browser.set_default_timeout(5000)
    try:
        yield browser
        assert not errors, errors
    finally:
        browser.close()


def open_present(browser):
    page = browser.new_page()
    page.goto(URL)
    page.click('#bar [data-go=present]')
    return page


def stored(page):
    return page.evaluate('k => JSON.parse(localStorage.getItem(k))', KEY)


def download(page):
    with page.expect_download() as download_info:
        page.click('#p-download')
    file = download_info.value
    assert file.suggested_filename.endswith('.json')
    return json.loads(file.path().read_text(encoding='utf-8'))


def upload(page, data):
    payload = data if isinstance(data, bytes) else json.dumps(data).encode()
    page.locator('#p-import').set_input_files(dict(name='test.json', mimeType='application/json',
                                                  buffer=payload))


def edit(page, name):
    page.click('#p-edit')
    page.fill('#p-name', name)
    page.click('#p-form [type=submit]')


def accept(page, button):
    page.once('dialog', lambda dialog: dialog.accept())
    page.click(button)


def pictures(page):
    return page.evaluate("""() => ['preview', 'program', 'room'].map(mode => {
        const canvas = document.createElement('canvas')
        canvas.width = 320
        canvas.height = 180
        studio.draw(canvas, mode)
        return canvas.toDataURL()
    })""")


def operator_controls(pw, profile):
    with session(pw, profile) as browser:
        page = open_present(browser)
        loc = page.locator
        press = page.keyboard.press
        title, room = loc('#p-title'), loc('#p-room-status')
        expect(title).to_have_text('Altar Call')
        expect(room).to_contain_text('ONE80 logo')
        expect(loc('#p-list button').nth(8)).to_contain_text('Gather Here')
        assert stored(page) is None
        with browser.expect_page() as popup:
            page.click('#p-open-room')
        output = popup.value
        expect(output).to_have_title('180 · Room')
        expect(output.locator('canvas')).to_be_visible()
        output.evaluate('window.initial = document.querySelector("canvas").toDataURL()')
        page.bring_to_front()
        press('ArrowRight')
        expect(room).to_contain_text('Altar Call · Slide 1 of 6')
        output.wait_for_function('document.querySelector("canvas").toDataURL() !== window.initial')
        output.close()
        page.bring_to_front()
        press('ArrowRight')
        expect(room).to_contain_text('Slide 2 of 6')
        on_screen = pictures(page)
        loc('#p-list button').nth(8).click()
        expect(title).to_have_text('Gather Here')
        expect(room).to_contain_text('Altar Call · Slide 2 of 6')
        press('ArrowLeft')
        press('Shift+ArrowRight')
        page.evaluate("""document.body.dispatchEvent(new KeyboardEvent('keydown',
            {key:'ArrowRight',repeat:true,bubbles:true}))""")
        page.click('#p-slides')
        loc('#p-text').press('ArrowRight')
        page.click('#p-cancel')
        page.click('#bar [data-go=live]')
        press('ArrowRight')
        page.click('#bar [data-go=present]')
        assert pictures(page) == on_screen
        loc('#p-list button').nth(6).click()
        expect(loc('#p-content .ptile').nth(1)).to_have_attribute('aria-pressed', 'true')
        press('ArrowLeft')
        expect(room).to_contain_text('Slide 1 of 6')
        page.click('#p-clear')
        expect(room).to_contain_text('Text cleared')
        print('PASS: selected cue stays independent of the room, keyboard and editor guards')

        page.set_viewport_size({'width': 390, 'height': 844})
        before = pictures(page)
        page.click('#p-paste')
        page.fill('#p-song-text', 'First\nLine one\n---\nMissing lyrics')
        expect(loc('#p-song-add')).to_be_disabled()
        expect(loc('#p-song-review')).to_contain_text('Song 2')
        page.click('#p-song-cancel')
        assert stored(page) is None
        page.click('#p-paste')
        page.fill('#p-song-text', 'Luz ☀\r\nUno\r\nDos\r\nTres\r\n\r\nCuatro\r\n --- \r\nSecond\nA\n\nB\nC')
        expect(loc('#p-song-review')).to_contain_text('Luz ☀ · 3 slides')
        expect(loc('#p-song-review')).to_contain_text('Second · 2 slides')
        assert loc('#p-songs').evaluate('e => e.scrollWidth <= e.clientWidth')
        page.click('#p-song-add')
        saved = stored(page)
        assert saved['current'] == saved['previous'] + [
            dict(name='Luz ☀', s='Worship', slides=['Uno\nDos', 'Tres', 'Cuatro']),
            dict(name='Second', s='Worship', slides=['A', 'B\nC'])]
        assert pictures(page) == before
        expect(title).to_have_text('Luz ☀')
        for _ in range(4):
            press('ArrowRight')
        expect(room).to_contain_text('Luz ☀ · Slide 3 of 3')
        expect(title).to_have_text('Luz ☀')
        page.click('#bar [data-go=live]')
        page.click('#reset')
        page.click('#bar [data-go=present]')
        expect(room).to_contain_text('ONE80 logo')
        print('PASS: multi-song paste, no cue on add, last-slide boundary and Studio reset')


def run(pw, profile):
    name = 'Evening • sábado ☀'
    slides = ['First line\nSecond line', 'Closing <b>slide</b>']
    with session(pw, profile) as browser:
        page = open_present(browser)
        page.click('#p-add')
        page.fill('#p-name', name)
        page.select_option('#p-type', 'Worship')
        page.fill('#p-text', '\n\n'.join(slides))
        page.click('#p-form [type=submit]')
        page.click('#p-earlier')
        expect(page.locator('#p-storage')).to_contain_text('Saved in this browser')
        original = stored(page)['current']
        assert original[-2] == {'name': name, 's': 'Worship', 'slides': slides}
        page.click('#p-backups')
        backup = download(page)
        assert backup == {'format': '180-present', 'version': 1, 'cues': original}
        print('PASS: cue creation, order, Unicode slides and content-only JSON download')

    with session(pw, profile) as browser:
        page = open_present(browser)
        loc = page.locator
        expect(loc('#p-storage')).to_contain_text('Restored')
        loc('#p-list button').nth(-2).click()
        expect(loc('#p-title')).to_have_text(name)
        expect(loc('#p-content .ptile').last).to_contain_text(slides[-1])
        page.click('#p-slides')
        page.fill('#p-text', 'Revised slide')
        page.click('#p-form [type=submit]')
        edited = stored(page)['current']
        assert edited[-2]['slides'] == ['Revised slide']
        page.click('#p-edit')
        page.click('#p-remove')
        page.click('#p-remove')
        assert len(stored(page)['current']) == len(original)-1
        page.reload()
        page.click('#bar [data-go=present]')
        page.click('#p-backups')
        page.click('#p-previous')
        accept(page, '#p-replace')
        assert stored(page)['current'] == edited
        print('PASS: browser restart, slide edits and recovery after deletion and reload')

        loc('#p-list button').nth(-2).click()
        page.click('#p-next')
        page.evaluate("() => { studio.fault('camera'); studio.fault('restore') }")
        before = pictures(page)
        page.click('#p-backups')
        for invalid in (b'{', b'\xff', b'X'*(2*1024*1024+1), [], dict(backup, version=2),
                        [None], [{'name': 'Bad', 's': 'constructor', 'slides': []}],
                        [{'name': 'Empty', 's': 'Worship', 'slides': []}],
                        [{'name': 'Long', 's': 'Slides', 'slides': ['a\nb\nc']}]):
            upload(page, invalid)
            expect(loc('#p-file-error')).not_to_be_empty()
            expect(loc('#p-review')).to_be_hidden()
            assert stored(page)['current'] == edited
        upload(page, backup)
        expect(loc('#p-review')).to_be_visible()
        page.once('dialog', lambda dialog: dialog.dismiss())
        page.click('#p-replace')
        assert stored(page)['current'] == edited
        accept(page, '#p-replace')
        assert stored(page)['current'] == original
        assert pictures(page) == before
        # The recovered sample is labeled separately from a real camera.
        # Restoring a rundown must leave it waiting for explicit approval.
        expect(loc('#p-camera')).to_contain_text('stage photo')
        expect(loc('#proName')).to_have_text('Standby')
        expect(loc('#recButton')).to_have_text('Take stage photo')
        assert not loc('#recButton').evaluate('button => button.hidden')
        print('PASS: bad files, cancel and restore preserve outputs and camera approval')

        page.set_viewport_size({'width': 390, 'height': 844})
        page.click('#p-backups')
        page.click('#p-transfer summary')
        page.click('#p-show-json')
        assert json.loads(loc('#p-json').input_value()) == backup
        page.fill('#p-json', json.dumps(edited))
        page.click('#p-read-json')
        page.select_option('#p-options', str(len(edited)-2))
        expect(loc('#p-excerpt')).to_have_text('Revised slide')
        assert loc('#p-files').evaluate('e => e.scrollWidth <= e.clientWidth')
        page.click('#p-append')
        assert stored(page)['current'] == original+[edited[-2]]
        assert pictures(page) == before
        print('PASS: narrow-screen backup review and individual cue transfer')

        page.set_viewport_size({'width': 1440, 'height': 900})
        other = open_present(browser)
        edit(other, 'Newer edit')
        saved = stored(other)
        expect(loc('#p-storage')).to_contain_text('Another tab')
        edit(page, 'My unsaved edit')
        assert stored(page) == saved
        page.click('#p-backups')
        assert download(page)['cues'][-1]['name'] == 'My unsaved edit'
        print('PASS: stale tab protects the newer save and can export its own changes')

    with session(pw, profile) as browser:
        page = open_present(browser)
        loc = page.locator
        page.evaluate("""() => {
          window.setter = Storage.prototype.setItem
          Storage.prototype.setItem = () => {throw new DOMException('Full', 'QuotaExceededError')}
        }""")
        saved = stored(page)
        edit(page, 'Retry this save')
        expect(loc('#p-storage')).to_contain_text('Session only')
        assert stored(page) == saved
        page.click('#p-backups')
        assert any(c['name'] == 'Retry this save' for c in download(page)['cues'])
        page.evaluate('() => { Storage.prototype.setItem = window.setter }')
        page.click('#p-retry')
        expect(loc('#p-file-status')).to_contain_text('Saved in this browser')
        assert stored(page)['current'] != saved
        print('PASS: quota failure keeps edited data exportable and supports retry')

        page.evaluate("""([key, old, cues]) => {
          localStorage.removeItem(key)
          localStorage.setItem(old, JSON.stringify(cues))
        }""", [KEY, LEGACY, original])
        page.reload()
        page.click('#bar [data-go=present]')
        page.click('#p-backups')
        assert download(page) == backup
        page.click('#p-close')
        edit(page, 'Migrated')
        assert stored(page)['previous'] == original
        assert page.evaluate('k => JSON.parse(localStorage.getItem(k))', LEGACY) == original
        page.evaluate("""([key, previous]) => localStorage.setItem(key, JSON.stringify({
            version:2, current:[], previous}))""", [KEY, original])
        page.reload()
        page.click('#bar [data-go=present]')
        expect(loc('#p-storage')).to_contain_text('previous version')
        page.click('#p-backups')
        assert download(page) == backup
        page.click('#p-retry')  # Default dialog handler cancels.
        assert stored(page)['current'] == []
        accept(page, '#p-retry')
        assert stored(page)['current'] == original
        print('PASS: legacy import and explicit repair of damaged browser data')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as profile, sync_playwright() as pw:
        with tempfile.TemporaryDirectory() as fresh:
            operator_controls(pw, fresh)
        run(pw, profile)
