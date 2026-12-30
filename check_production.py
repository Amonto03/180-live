"""Browser camera, clean output windows, switcher preferences and Hobbs schedule."""
import os
import sys
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

html = Path(sys.argv[1] if len(sys.argv)>1 else '180-Live.html').read_text()
origin = 'https://studio.invalid/'


def test(browser):
    context = browser.new_context(permissions=['camera'], timezone_id='Europe/London')
    errors = []
    def serve(route):
        if route.request.url == origin and route.request.is_navigation_request():
            route.fulfill(content_type='text/html', body=html)
        else:
            errors.append(route.request.url)
            route.abort()
    context.route('**/*', serve)
    context.on('weberror', lambda error: errors.append(str(error.error)))
    page = context.new_page()
    page.set_default_timeout(6000)
    page.goto(origin)
    page.evaluate("""() => {
      const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
      navigator.mediaDevices.getUserMedia = async opts => window.input = await get(opts)
    }""")
    click, loc = page.click, page.locator
    click('#inputs')
    click('#connectVideo')
    expect(loc('#videoInfo')).to_contain_text('connected. Verify')
    click('#closeInputs')
    expect(loc('#proName')).to_have_text('Standby')
    assert page.evaluate("input.getAudioTracks().length===0")
    click('#recButton')
    expect(loc('#proName')).to_contain_text('Camera')
    page.evaluate("""() => {
      const track=input.getVideoTracks()[0]
      track.stop()
      track.dispatchEvent(new Event('ended'))
    }""")
    expect(loc('#proName')).to_have_text('Standby')
    page.evaluate("studio.fault('restore')")
    expect(loc('#banner')).to_contain_text('reconnect')
    click('#inputs')
    click('#connectVideo')
    expect(loc('#videoInfo')).to_contain_text('connected. Verify')
    click('#closeInputs')
    expect(loc('#proName')).to_have_text('Standby')
    click('#take')
    expect(loc('#proName')).to_contain_text('Camera')
    click('#inputs')
    click('#stopVideo')
    assert page.evaluate("input.getTracks().every(t => t.readyState==='ended')")
    click('#closeInputs')
    click('#recButton')
    print('PASS: Chromium video input, loss, recovery, approval and release')
    with page.expect_popup() as popup:
        click('#roomOut')
    room = popup.value
    with page.expect_popup() as popup:
        click('#programOut')
    program = popup.value
    for view in [room,program]:
        expect(view.locator('canvas')).to_have_count(1)
        assert view.evaluate('!window.opener && !document.body.innerText.trim()')
    def pixels(view):
        return view.evaluate("document.querySelector('canvas').toDataURL()")
    initial = pixels(program)
    blank = pixels(room)
    click('#bar [data-go=present]')
    loc('#p-list button').filter(has_text='Altar Call').click()
    click('#p-next')
    page.wait_for_timeout(250)
    assert pixels(room) != blank and pixels(program) == initial
    slide = pixels(room)
    click('#bar [data-go=live]')
    click('#take')
    page.wait_for_timeout(250)
    assert pixels(room) == slide and pixels(program) != initial
    room.close()
    program.close()
    expect(loc('#programOut')).to_have_attribute('aria-pressed','false')
    print('PASS: independent clean Room and Program canvases across view changes')

    click('#fade')
    click('#bar [data-go=settings]')
    loc('[aria-label="Camera from Present"]').uncheck()
    page.evaluate("const zoom=document.getElementById('zoom');zoom.value=1.3; zoom.dispatchEvent(new Event('input')); zoom.dispatchEvent(new Event('change'))")
    page.reload()
    expect(loc('#fade')).to_have_class('sel')
    expect(loc('#zoom')).to_have_value('1.3')
    expect(loc('[aria-label="Camera from Present"]')).not_to_be_checked()
    expect(loc('#cameraStatus')).to_have_text('Stage photo')
    print('PASS: switcher preferences restored with devices off')

    for date, target in [('2030-01-05','2030-01-06T01:50:00Z'),('2030-07-06','2030-07-07T00:50:00Z')]:
        page.evaluate("""([date,target])=>{
          window.time=Date.parse(target)-60000
          Date.now=()=>window.time
          studio.arm({name:'Operator',title:'Test',showDate:date,scheduled:true})
        }""", [date,target])
        expect(loc('#phase')).to_have_text('Opening armed')
        expect(loc('#proName')).to_have_text('Standby')
        expect(loc('#rate')).to_be_disabled()
        page.evaluate('window.time+=61000')
        expect(loc('#proName')).to_have_text('Announcements')
        click('#reset')
    assert page.evaluate("studio.arm({scheduled:true,showDate:'2020-01-01'})===false")
    page.evaluate("studio.arm({name:'Operator',title:'Immediate'})")
    expect(loc('#proName')).to_have_text('Announcements')
    expect(loc('#rate')).to_have_value('1')
    page.reload()
    expect(loc('#phase')).to_have_text('Opening')
    assert not errors, errors
    print('PASS: winter and summer local scheduling, past-date rejection, immediate start and disarm on reload')
    context.close()


with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=[
        '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'])
    try:
        test(browser)
    finally:
        browser.close()
