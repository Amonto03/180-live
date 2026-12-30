"""Isolate the browser microphone path. Stub AAC (unavailable in Linux Chromium)
and the entire transport. Do not request any real mic, keys or network access.
"""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


ORIGIN = 'https://present.thedominicmontoya.com/'
STUBS = """
window.stats={n:0,peak:0,created:0}
window.WebSocket=class {
    constructor(){
        stats.created++
        this.readyState=1
        setTimeout(()=>this.onopen(),20)
    }
    send(data){
        if(typeof data==='string')setTimeout(()=>this.onmessage({data:'sending'}),100)
    }
    close(){stats.closed=true}
}
window.AudioEncoder=class {
    static async isConfigSupported(){return {supported:true}}
    configure(){}
    encode(frame){
        stats.n++
        stats.rate=frame.sampleRate
        stats.channels=frame.numberOfChannels
        const samples=new Float32Array(frame.numberOfFrames)
        frame.copyTo(samples,{planeIndex:0,format:'f32-planar'})
        stats.peak=Math.max(stats.peak,...samples)
    }
    close(){}
}
"""


def check(browser):
    page = browser.new_page(permissions=['microphone'])
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('websocket', lambda ws: errors.append('unexpected real socket'))
    html = Path(__file__).with_name('cloudflare').joinpath('rehearsal.html').read_text()
    page.route('**/*', lambda r: r.fulfill(body=html, content_type='text/html')
               if r.request.url == ORIGIN else r.abort())
    page.add_init_script(STUBS)
    page.goto(ORIGIN)
    page.click('#inputs')
    page.click('#connectAudio')
    expect(page.locator('#audioInfo')).to_contain_text('connected.')
    page.click('#closeInputs')
    page.select_option('#rate', '60')
    page.click('#ytOpen')
    expect(page.locator('#ytIssue')).to_contain_text('1×')
    expect(page.locator('#ytStart')).to_be_disabled()
    page.click('#ytClose')
    page.select_option('#rate', '1')
    page.click('#ytOpen')
    page.fill('#ytKey', 'synthetic-test-only')
    page.check('#ytConfirm')
    page.click('#ytStart')
    for _ in range(80):
        if page.evaluate('stats.n>40 && stats.peak>0'):
            break
        page.wait_for_timeout(100)
    else:
        raise AssertionError('No synthetic microphone signal')
    assert page.evaluate('stats.channels===2 && stats.rate===48000 && stats.created===1')
    expect(page.locator('#ytState')).to_contain_text('Sending · Audio')
    assert not page.evaluate("studio.arm({quick:true})")
    page.click('#inputs')
    page.click('#stopAudio')
    expect(page.locator('#ytNotice')).to_contain_text('Audio or rehearsal state changed')
    assert page.evaluate('stats.closed')
    expect(page.locator('#ytStop')).to_be_hidden()
    assert not errors, errors
    print('PASS: practice guard, 48 kHz stereo microphone samples before encoding and stop on mic loss')
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'),
                                     args=['--use-fake-device-for-media-stream'])
        try:
            check(browser)
        finally:
            browser.close()
