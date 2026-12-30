"""Blackmagic monitor workflow using Chromium's synthetic window and camera devices."""
import os
from pathlib import Path
import sys

from playwright.sync_api import expect, sync_playwright


def check(browser, html):
    origin = 'https://studio.invalid/'
    page = browser.new_page(permissions=['camera'])
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(8000)

    def load(route):
        if route.request.url == origin:
            route.fulfill(body=html, content_type='text/html')
        else:
            errors.append(route.request.url)
            route.abort()

    page.route('**/*', load)
    page.goto(origin)
    page.evaluate("""() => {
        const d=navigator.mediaDevices
        const get=d.getDisplayMedia.bind(d), camera=d.getUserMedia.bind(d)
        window.shares=[]
        d.getDisplayMedia=async opts=>{
            window.options=opts
            const s=await get(opts)
            shares.push(s)
            return s
        }
        d.getUserMedia=async opts=>{
            window.cameraOptions=opts
            return window.deviceStream=await camera(opts)
        }
    }""")
    click, loc, js = page.click, page.locator, page.evaluate
    click('#blackmagic')
    click('#bmWifi')
    assert js('!shares.length && !window.cameraOptions')
    click('#bmStart')
    expect(loc('#bmUse')).to_be_visible()
    assert js("""!options.audio && shares[0].getTracks().length===1 &&
        shares[0].getVideoTracks()[0].getSettings().displaySurface==='window'""")
    expect(loc('#proName')).to_contain_text('Camera')
    click('#bmBack')
    assert js("shares[0].getVideoTracks()[0].readyState==='ended'")
    expect(loc('#cameraStatus')).to_have_text('Stage photo')
    print('PASS: opt-in window video only, Back releases unused capture')

    click('#bmStart')
    expect(loc('#bmUse')).to_be_visible()
    js("""() => {
        document.getElementById('bmZoom').value=2
        const original=CanvasRenderingContext2D.prototype.drawImage
        CanvasRenderingContext2D.prototype.drawImage=function(img,...args){
            if(this.canvas.id==='prev' && img.srcObject===shares[1])window.cropWidth=args[2]
            return original.call(this,img,...args)
        }
    }""")
    click('#bmUse')
    expect(loc('#cameraStatus')).to_contain_text('Blackmagic · Window')
    expect(loc('#proName')).to_have_text('Standby')
    assert js("Math.abs(window.cropWidth-shares[1].getVideoTracks()[0].getSettings().width/2)<2")
    js("window.still=document.getElementById('prev').toDataURL()")
    page.wait_for_function("document.getElementById('prev').toDataURL()!==window.still")
    click('#reset')
    expect(loc('#proName')).to_have_text('Standby')
    click('#take')
    expect(loc('#proName')).to_contain_text('Camera')
    print('PASS: moving Chromium window, crop, reset safety and approved TAKE')

    click('#blackmagic')
    click('#bmWifi')
    js("""() => {
        const d=navigator.mediaDevices
        d.getDisplayMedia=async()=>{throw new DOMException('Canceled','NotAllowedError')}
    }""")
    click('#bmStart')
    expect(loc('#bmStatus')).to_contain_text('canceled')
    expect(loc('#proName')).to_contain_text('Camera')
    js("""() => {
        navigator.mediaDevices.getDisplayMedia=async()=>{
            const s=document.createElement('canvas').captureStream()
            window.screenTrack=s.getVideoTracks()[0]
            screenTrack.getSettings=()=>({displaySurface:'monitor'})
            return s
        }
    }""")
    click('#bmStart')
    expect(loc('#bmStatus')).to_contain_text('blocked')
    assert js("screenTrack.readyState==='ended' && shares[1].getVideoTracks()[0].readyState==='live'")
    click('#bmClose')
    js("""() => {
        const track=shares[1].getVideoTracks()[0]
        track.stop()
        track.dispatchEvent(new Event('ended'))
    }""")
    expect(loc('#proName')).to_have_text('Standby')
    expect(loc('#banner')).to_contain_text('Blackmagic input lost')
    print('PASS: canceled picker and rejected desktop preserve Program, loss cuts to Standby')

    click('#blackmagic')
    click('#bmWired')
    expect(loc('#bmDevice option').nth(1)).to_be_attached()
    loc('#bmDevice').select_option(index=1)
    click('#bmStart')
    expect(loc('#bmUse')).to_be_visible()
    assert js("""cameraOptions.audio===false &&
        cameraOptions.video.deviceId.exact===document.getElementById('bmDevice').value""")
    click('#bmUse')
    expect(loc('#proName')).to_have_text('Standby')
    expect(loc('#cameraStatus')).to_contain_text('Blackmagic · HDMI')
    click('#recButton')
    expect(loc('#proName')).to_contain_text('Camera')
    click('#blackmagic')
    click('#bmStop')
    assert js("deviceStream.getTracks().every(t=>t.readyState==='ended')")
    expect(loc('#cameraStatus')).to_have_text('Stage photo')
    expect(loc('#proName')).to_have_text('Standby')
    assert not errors, errors
    print('PASS: exact device selection, approval, disconnect and no network traffic')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=[
            '--use-fake-device-for-media-stream=display-media-type=window',
            '--use-fake-ui-for-media-stream'])
        try:
            check(browser, Path(sys.argv[1] if len(sys.argv)>1 else '180-Live.html').read_text())
        finally:
            browser.close()
