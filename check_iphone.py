"""Exercise Continuity Camera controls with Chromium's synthetic pattern and tone."""
import os
import re
import subprocess
import tempfile
from pathlib import Path
from time import monotonic

from playwright.sync_api import expect, sync_playwright


URL = 'https://studio.invalid/'
HTML = Path(__file__).with_name('cloudflare').joinpath('rehearsal.html').read_text(encoding='utf-8')

# Change only the names seen during discovery. Keep the browser's real fake
# device IDs, capture implementation, camera frames and microphone samples.
FIXTURE = """
const api = navigator.mediaDevices
const list = api.enumerateDevices.bind(api)
const capture = api.getUserMedia.bind(api)
const test = window.fixture = {enumerations:0, ids:{}, calls:[], tracks:[]}
api.enumerateDevices = async () => {
    const devices = await list()
    const names = phone ? ["John's iPhone Camera", "John's iPhone Microphone"]
                        : ["FaceTime HD Camera (Built-in)", "MacBook Pro Microphone"]
    const result = ['video','audio'].map((kind,i) => {
        const device = devices.find(d => d.kind === kind+'input' && d.deviceId && d.deviceId !== 'default')
        if (!device) throw Error('Missing synthetic '+kind+' input')
        test.ids[kind] = device.deviceId
        return {...device.toJSON(), label:names[i]}
    })
    test.enumerations++
    return result
}
api.getUserMedia = async options => {
    test.calls.push(structuredClone(options))
    const stream = await capture(options)
    test.tracks.push(...stream.getTracks())
    return stream
}
"""


def check(browser, phone):
    page = browser.new_page(permissions=['camera', 'microphone'])
    page.set_default_timeout(10000)
    errors = []

    def serve(route):
        if route.request.url == URL and route.request.is_navigation_request():
            route.fulfill(body=HTML, content_type='text/html; charset=utf-8')
        else:
            errors.append(route.request.url)
            route.abort()

    page.route('**/*', serve)
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.add_init_script("(() => { const phone = " + str(phone).lower() + ";\n" + FIXTURE + "})()")
    page.goto(URL)
    loc = page.locator
    page.click('#iphone')
    expect(loc('#iphoneDialog')).to_be_visible()
    page.wait_for_function('fixture.enumerations > 0')
    page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    assert not page.evaluate('fixture.calls.length'), 'Discovery opened a device before Connect'
    if not phone:
        expect(loc('#iphoneConnect')).to_be_disabled()
        expect(loc('#iphoneNote')).to_contain_text('wirelessly')
        expect(loc('#iphoneVideo')).to_have_value('')
        expect(loc('#iphoneVideo option')).to_have_count(2)
        print('PASS: built-in camera listed without silent selection or capture')
        # No devicechange. Simulate macOS adding a phone to the list later.
        page.evaluate("""() => {
            const api=navigator.mediaDevices
            const initial=api.enumerateDevices
            api.enumerateDevices=async()=>[...await initial(),
              {label:"Booth iPhone Camera",kind:"videoinput",deviceId:"phone"},
              {label:"Booth iPhone Microphone",kind:"audioinput",deviceId:"mic"}]
        }""")
        expect(loc('#iphoneVideo')).to_have_value('phone',timeout=8000)
        expect(loc('#iphoneAudio')).to_have_value('mic')
        expect(loc('#iphoneConnect')).to_be_enabled()
        assert not page.evaluate('fixture.calls.length')
        page.click('#iphoneClose')
        assert not errors, errors
        page.close()
        print('PASS: delayed wireless discovery without Refresh, devicechange or capture')
        return

    # Simulate a first visit with device labels withheld until permission.
    page.evaluate('''() => {
        const api = navigator.mediaDevices
        const original = api.enumerateDevices
        api.enumerateDevices = async () => fixture.calls.length ? original() :
            [{kind:'videoinput',label:'',deviceId:''},{kind:'audioinput',label:'',deviceId:''}]
    }''')
    page.click('#iphoneRefresh')
    expect(loc('#iphoneGrant')).to_be_visible()
    expect(loc('#iphoneConnect')).to_be_disabled()
    page.click('#iphoneGrant')
    expect(loc('#iphoneConnect')).to_be_enabled()
    assert page.evaluate('fixture.tracks.length===2 && fixture.tracks.every(t=>t.readyState==="ended")')
    page.evaluate('fixture.calls.length=0')
    print('PASS: permission step releases temporary tracks before selecting the phone')
    page.click('#iphoneConnect')
    expect(loc('#iphoneDialog')).to_be_hidden(timeout=15000)
    expect(loc('#cameraStatus')).to_contain_text('iPhone')
    expect(loc('#preSource')).to_have_text('iPhone Camera')
    expect(loc('#proName')).to_have_text('Standby')
    expect(loc('#recordSample')).to_be_visible()
    expect(loc('#recordSample')).to_be_disabled()
    expect(loc('#audioStatus')).to_contain_text('dBFS')
    assert page.evaluate("""() => ['video','audio'].every(kind => {
        const requests = fixture.calls.filter(call => call[kind])
        return requests.length && requests.every(c => c[kind].deviceId?.exact === fixture.ids[kind]) &&
            fixture.tracks.some(t => t.kind === kind && t.readyState === 'live' &&
                t.getSettings().deviceId === fixture.ids[kind])
    })"""), 'The selected camera and microphone must use their exact device IDs'
    page.evaluate("window.previewFrame = document.querySelector('#prev').toDataURL()")
    page.wait_for_function("document.querySelector('#prev').toDataURL() !== window.previewFrame")
    print('PASS: exact camera and microphone IDs, moving Preview and metered audio before TAKE')

    page.click('#take')
    expect(loc('#recordSample')).to_be_enabled()
    expect(loc('#recordDownload')).to_be_hidden()
    started = monotonic()
    page.click('#recordSample')
    expect(loc('#recordBadge')).to_be_visible()
    expect(loc('#recordDownload')).to_be_visible(timeout=20000)
    assert monotonic() - started >= 9.9, 'Sample ended early'
    expect(loc('#recordStatus')).to_contain_text('Sample complete')
    expect(loc('#recordDownload')).to_contain_text('with audio')
    with page.expect_download() as download:
        page.click('#recordDownload')
    path = download.value.path()
    tracks = subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type',
                                      '-of','csv=p=0',path], text=True)
    assert set(tracks.split()) == {'video','audio'}
    volume = subprocess.run(['ffmpeg','-hide_banner','-i',path,'-vn','-af','volumedetect',
                             '-f','null','-'], capture_output=True, text=True, check=True).stderr
    assert float(re.search(r'mean_volume: ([-.0-9]+)',volume)[1]) > -50
    print('PASS: TAKE enabled a ten-second local Program sample with audio')

    # stop() alone does not dispatch ended. Reproduce a device disappearing.
    page.evaluate("""() => {
        const track = fixture.tracks.find(t => t.kind === 'video' && t.readyState === 'live')
        track.stop()
        track.dispatchEvent(new Event('ended'))
    }""")
    expect(loc('#proName')).to_have_text('Standby')
    expect(loc('#audioStatus')).to_have_text('No input')
    page.wait_for_function("fixture.tracks.every(t => t.readyState === 'ended')")
    expect(loc('#recordDownload')).to_be_visible()
    assert not errors, errors
    page.close()
    print('PASS: camera loss returned Program to Standby, released audio and kept the clip')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
        # Feed a constant signal so a single UI poll cannot miss a short synthetic beep.
        tone = Path(folder)/'microphone.wav'
        subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i',
                        'sine=frequency=440:sample_rate=48000:duration=2',tone],check=True)
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'),
                                     args=['--use-fake-device-for-media-stream',
                                           '--use-file-for-fake-audio-capture='+str(tone)])
        try:
            check(browser, False)
            check(browser, True)
        finally:
            browser.close()
