"""Exercise local show storage and the one-use opening sign-off in Chromium."""
import os
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def check(browser, artifact):
    page = browser.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    # Intercept the entire origin. No server or external service is contacted.
    url = 'http://127.0.0.1:32192/'
    page.route(url, lambda route: route.fulfill(path=artifact, content_type='text/html'))
    page.set_default_timeout(4500)
    page.goto(url)
    loc = page.locator

    def setup():
        page.click('#bar [data-go=setup]')

    def review():
        page.click('#suReview')
        for box in loc('#suVerify input[type=checkbox]').all():
            box.check()

    setup()
    expect(loc('#suLogin')).to_be_hidden()
    page.fill('#suTitle', 'Local setup test')
    page.fill('#suDesc', 'Local description')
    page.fill('#suDate', '2099-01-03')
    page.select_option('#suAudience', index=1)
    page.click('#suSave')
    expect(loc('#suSaved')).to_contain_text('Saved')
    page.reload()
    setup()
    expect(loc('#suTitle')).to_have_value('Local setup test')
    expect(loc('#suDesc')).to_have_value('Local description')
    expect(loc('#suDate')).to_have_value('2099-01-03')
    expect(loc('#suAudience')).to_have_value('Yes, made for kids')
    page.click('#suTraining')
    page.fill('#suPin', '1800')
    page.click('#suForm [type=submit]')
    page.fill('#suTitle', 'Training only')
    review()
    page.click('#suSign')
    assert page.evaluate('setupStatus().training')
    page.click('#suTraining')
    expect(loc('#suTitle')).to_have_value('Local setup test')
    print('PASS: saved show survives reload and isolated PIN practice')

    review()
    expect(loc('#suSign')).to_be_disabled()
    page.fill('#suOperator', 'Local operator')
    page.click('#suSign')
    expect(loc('#suSigned')).to_contain_text('Local operator')
    page.fill('#suOperator', 'Riley')
    expect(loc('#suArm')).to_be_hidden()
    page.click('#suSign')
    page.select_option('#suStart', 'scheduled')
    expect(loc('#suArm')).to_be_hidden()
    page.click('#suSign')
    page.reload()
    setup()
    assert not page.evaluate('setupStatus().signedOff')
    assert not page.evaluate('setupStatus().scheduled')
    assert not page.evaluate('setupStatus().checks.some(Boolean)')
    expect(loc('#suOperator')).to_have_value('')
    assert 'Riley' not in page.evaluate("localStorage.getItem('180.live.show.v1')")
    print('PASS: name, checklist, schedule and sign-off never restore')

    page.evaluate('() => { studio.arm = opts => { window.armRequest = opts } }')
    review()
    page.fill('#suOperator', 'Jordan')
    page.select_option('#suStart', 'scheduled')
    page.click('#suSign')
    page.click('#suArm')
    request = page.evaluate('armRequest')
    assert request['scheduled'] and request['showDate'] == '2099-01-03'
    assert request['name'] == 'Jordan' and request['signedAt']
    assert not request['training'] and not request['record']
    expect(loc('#suArm')).to_be_hidden()
    page.click('#suBack')
    page.evaluate("localStorage.setItem('180.live.show.v1', 'broken')")
    page.click('#suSave')
    expect(loc('#suSaved')).to_contain_text('Another tab')
    page.reload()
    setup()
    expect(loc('#suSaved')).to_contain_text('unreadable')
    page.evaluate("() => { Storage.prototype.setItem = () => { throw new Error('quota') } }")
    page.click('#suSave')
    expect(loc('#suSaved')).to_contain_text('Session only')
    assert not errors, errors
    print('PASS: one-use schedule handoff, stale saves, damaged data and quota errors')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
        try:
            check(browser, Path(sys.argv[1] if len(sys.argv)>1 else '180-Live.html').resolve())
        finally:
            browser.close()
