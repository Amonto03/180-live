"""Local RTMP integration test with a generated pattern and quiet test tone.

Usage: python3 check_direct.py path/to/native/receiver [output.webm]
Requires a private IPv4 interface, free receiver ports, Chromium, FFmpeg and ffprobe.
"""
from pathlib import Path
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.request as request
import xml.etree.ElementTree as ET

from playwright.sync_api import expect, sync_playwright

ORIGIN = 'https://present.thedominicmontoya.com'
LOCAL = 'http://127.0.0.1:18180/'
client = request.build_opener(request.ProxyHandler({}))


def destination(use_hd=False):
    pair = request.Request(LOCAL+'pair', headers={'Origin': ORIGIN})
    with client.open(pair, timeout=3) as response:
        link = json.load(response)['pair']
    with client.open(link+'/180-IP.xml', timeout=3) as response:
        config = ET.fromstring(response.read())
    profiles = config.findall('.//profile/config')
    assert {(c.get('resolution'), c.get('fps'), c.get('codec')) for c in profiles} == {
        ('1080p','30','H264'), ('1080p','24','H264')}
    assert all(c.findtext('audio-bitrate')=='128000' for c in profiles)
    if use_hd:
        with client.open(link+'/180-HD-IP.xml', timeout=3) as response:
            alternate = ET.fromstring(response.read())
        assert alternate.findtext('.//service/name')=='180 Live HD'
        assert alternate.find('.//profile/config').attrib=={'resolution':'HD'}
        assert alternate.findtext('.//key')==config.findtext('.//key')
        config=alternate
    return config.findtext('.//url')+'/'+config.findtext('.//key')


def publish(url, video_only=False, gop=30, source="1280x720:r=30"):
    # No logging of per-test credentials. Do not point this at a running show.
    return subprocess.Popen([
        'ffmpeg','-nostdin','-v','error','-re','-f','lavfi','-i','testsrc2=s='+source,
        '-f','lavfi','-i','sine=frequency=523:sample_rate=48000','-filter:a','volume=0.4',
        '-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-g',str(gop),'-threads','2',
        '-b:v','2M', *(['-an'] if video_only else ['-c:a','aac','-b:a','128k']),
        '-output_ts_offset','180','-t','60','-f','flv',url
    ], stderr=subprocess.DEVNULL)


def test(browser, receiver, output):
    page = browser.new_page(viewport=dict(width=1366,height=900))
    page.context.grant_permissions(['local-network-access'],origin=ORIGIN)
    errors = []
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.route(ORIGIN+'/',lambda r:r.fulfill(
        body=Path('cloudflare/rehearsal.html').read_text(),content_type='text/html',
        headers={'Content-Security-Policy':"frame-ancestors 'none'; base-uri 'none'; form-action 'none'; script-src 'unsafe-inline'; connect-src http://127.0.0.1:18180"}))
    page.goto(ORIGIN+'/')
    page.set_default_timeout(10000)
    click,loc = page.click,page.locator
    expect(loc('#bmQR')).to_be_hidden()
    expect(loc('#preSource')).to_have_text('Stage photo')
    click('#blackmagic')
    expect(loc('#bmStart')).to_have_text('Connect to Preview')
    click('#bmFrame')
    expect(loc('#bmQR')).to_be_visible(timeout=6000)
    assert receiver.poll() is None
    expect(loc('#bmReceiverVersion')).to_be_hidden()
    expect(loc('#bmStatus')).to_contain_text('Receiver 5')
    # Only one keyframe in the first 30s. Receiver 3 dropped it before
    # Studio joined and the preview timed out even on a healthy connection.
    silent = publish(destination(), video_only=True, gop=900)
    try:
        expect(loc('#bmProgress')).to_be_visible(timeout=6000)
        expect(loc('#bmQR')).to_be_hidden()
        expect(loc('#bmStatus')).to_contain_text('bytes since publish')
        print('PASS: accepted phone replaces setup QR with media progress')
        expect(loc('#bmUse')).to_be_visible(timeout=15000)
        expect(loc('#bmStatus')).to_contain_text('No AAC audio')
        click('#bmUse')
        expect(loc('#audioStatus')).to_have_text('No input')
        expect(loc('#recordSample')).to_be_disabled()
        expect(loc('#proName')).to_have_text('Standby')
        print('PASS: video-only phone reaches Preview and cannot create a false audio sample')
    finally:
        silent.terminate()
        silent.wait(timeout=6)
    expect(loc('#cameraStatus')).to_have_text('Camera lost')
    click('#blackmagic')
    click('#bmStart')
    expect(loc('#bmStatus')).to_contain_text('Listening for a new stream')
    sender = publish(destination(use_hd=True), gop=24, source="1920x1080:r=24")
    try:
        expect(loc('#bm')).to_be_hidden(timeout=10000)
        expect(loc('#preSource')).to_have_text('Blackmagic Camera')
        expect(loc('#cameraStatus')).to_contain_text('Blackmagic · Direct · 1920×1080')
        expect(loc('#preName')).to_have_text('Camera · Wide')
        page.evaluate("window.firstFrame=document.querySelector('#prev').toDataURL()")
        page.wait_for_function("document.querySelector('#prev').toDataURL()!==window.firstFrame")
        print('PASS: Connect to Preview shows a moving camera picture without a second click')
        expect(loc('#proName')).to_have_text('Standby')
        expect(loc('#recordSample')).to_be_disabled()
        expect(loc('#audioStatus')).to_contain_text('dBFS')
        # Reproduce a running phone with Studio back on the stage photo.
        click('#blackmagic')
        click('#bmStop')
        expect(loc('#cameraStatus')).to_have_text('Stage photo')
        expect(loc('#preSource')).to_have_text('Stage photo')
        expect(loc('#recButton')).to_have_text('Take stage photo')
        expect(loc('#banner')).to_contain_text('stage photo')
        expect(loc('#proName')).to_have_text('Standby')
        click('#blackmagic')
        click('#bmStart')
        expect(loc('#bm')).to_be_hidden(timeout=10000)
        expect(loc('#preSource')).to_have_text('Blackmagic Camera')
        expect(loc('#proName')).to_have_text('Standby')
        expect(loc('#audioStatus')).to_contain_text('dBFS')
        print('PASS: reconnect to an already streaming phone from the stage photo with manual TAKE')
        click('#take')
        click('#recordSample')
        expect(loc('#recordDownload')).to_be_visible(timeout=20000)
        expect(loc('#recordStatus')).to_contain_text('Sample complete')
        with page.expect_download() as d:
            click('#recordDownload')
        d.value.save_as(output)
        click('.reviewClip')
        player=loc('#recordReview video')
        expect(player).to_be_visible()
        expect(player).to_have_js_property('videoWidth',1280)
        page.wait_for_timeout(1000)
        assert player.evaluate('v=>v.currentTime>0.2 && v.muted')
        click('#closeReview')
        print('PASS: completed sample, local download, muted review and playback')
    finally:
        sender.terminate()
        sender.wait(timeout=6)
    expect(loc('#proName')).to_have_text('Standby',timeout=10000)
    expect(loc('#audioStatus')).to_have_text('No input')
    assert not errors,errors
    result=json.loads(subprocess.check_output(['ffprobe','-v','error','-count_frames',
        '-show_streams','-of','json',output]))
    streams={t['codec_type']:t for t in result['streams']}
    assert streams['video']['height']==720 and int(streams['video']['nb_read_frames'])>30
    assert int(streams['audio']['nb_read_frames'])>100
    levels=subprocess.run(['ffmpeg','-hide_banner','-i',output,'-vn','-af','volumedetect',
                           '-f','null','-'],capture_output=True,text=True,check=True).stderr
    assert float(re.search(r'mean_volume: ([-.0-9]+)',levels)[1])>-50
    print('PASS: decoded 720p, non-silent audio, disconnect and Standby')


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        receiver=subprocess.Popen([str(Path(sys.argv[1]).resolve())],
            env={**os.environ,'XDG_CONFIG_HOME':temp,'HOME':temp})
        try:
            time.sleep(.6)
            assert receiver.poll() is None
            browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
            try:
                test(browser,receiver,sys.argv[2] if len(sys.argv)>2 else temp+'/sample.webm')
            finally:
                browser.close()
        finally:
            receiver.terminate()
            receiver.wait(timeout=5)
