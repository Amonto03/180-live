"""Offline Live media regression checks. Requires FFmpeg and Playwright Chromium."""
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def check(page, artifact, clip):
    errors, requests = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: requests.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    page.set_content(artifact.read_text(encoding='utf-8'))
    page.set_default_timeout(5000)
    loc = page.locator
    program = loc('#proName')
    room = loc('#roomLabel')
    warning = loc('#banner')

    def take(scene):
        loc('#scenes').get_by_role('button', name=scene, exact=True).click()
        page.click('#take')

    def load(key):
        loc('#'+key+'File').set_input_files(clip)
        expect(loc('#'+key+'State')).to_contain_text('Ready')

    # Observe the actual detached video used by Studio and inject exceptional
    # browser behaviors without adding any test controls to the app.
    page.evaluate("""() => {
        const create = document.createElement.bind(document)
        document.createElement = (...args) => {
            const element = create(...args)
            if (args[0] === 'video') window.latestVideo = element
            return element
        }
    }""")
    loc('#introFile').set_input_files(dict(name='broken.webm', mimeType='video/webm', buffer=b'broken'))
    expect(loc('#introState')).to_contain_text('unavailable')
    take('Countdown')
    expect(program).to_have_text(re.compile('Camera.*'))
    expect(warning).to_contain_text('unavailable')
    page.select_option('#rate','60')
    page.click('#quick')
    expect(loc('#phase')).to_have_text('Manual controls', timeout=10000)
    expect(program).to_have_text('Announcements')
    expect(warning).to_contain_text('unavailable')
    print('PASS: invalid intro blocks manual TAKE and stops scheduled progression')

    load('intro')
    page.evaluate('() => { window.introClip = latestVideo }')
    expect(warning).to_contain_text('ready')
    take('Countdown')
    expect(program).to_have_text('Countdown')
    expect(room).to_have_text('Countdown')
    expect(loc('#introFile')).to_be_disabled()
    expect(loc('#defaultMedia')).to_be_disabled()
    page.wait_for_function('introClip.currentTime > 0.1 && !introClip.ended')
    assert page.evaluate('introClip.muted && introClip.playbackRate === 1')
    expect(program).to_have_text(re.compile('Camera.*'))
    expect(room).to_have_text('ONE80 logo')
    assert page.evaluate('introClip.ended')
    print('PASS: full muted clip at normal speed, replacement lock and healthy handoff')

    page.evaluate("() => { introClip.play = () => Promise.reject(new Error('blocked')) }")
    take('Countdown')
    expect(warning).to_contain_text('could not start')
    expect(program).to_have_text('Standby')
    expect(room).to_have_text('ONE80 logo')
    expect(loc('#phase')).to_have_text('Manual controls')
    expect(loc('#preName')).to_have_text('Countdown')
    page.evaluate("() => { introClip.play = () => Promise.resolve() }")
    page.click('#take')
    expect(warning).to_contain_text('stalled', timeout=7500)
    expect(program).to_have_text('Standby')
    expect(room).to_have_text('ONE80 logo')
    page.evaluate('() => { delete introClip.play }')
    page.click('#take')
    expect(program).to_have_text('Countdown')
    page.evaluate("() => { studio.fault('camera'); studio.fault('restore') }")
    expect(program).to_have_text('Standby')
    assert page.evaluate('introClip.ended')
    expect(loc('#recButton')).to_be_visible()
    page.click('#recButton')
    expect(program).to_have_text(re.compile('Camera.*'))
    print('PASS: blocked and stalled clips wait for retry, recovered camera waits for TAKE')

    load('video')
    page.evaluate("""() => {
        window.breakClip = latestVideo
        breakClip.play = () => new Promise((_, reject) => window.rejectOldPlay = reject)
    }""")
    take('Video')
    expect(program).to_have_text('Video')
    take('Slides')
    page.evaluate("() => rejectOldPlay(new Error('cancelled by TAKE'))")
    expect(program).to_have_text('Slides')
    expect(warning).to_be_hidden()
    page.evaluate('() => { delete breakClip.play }')
    take('Video')
    page.evaluate("""() => {
        studio.cue('Slides')
        breakClip.dispatchEvent(new Event('error'))
    }""")
    expect(program).to_have_text('Standby')
    expect(room).to_have_text('Slides')
    expect(warning).to_contain_text('unavailable')
    print('PASS: late play rejection ignored, playback error preserves independent room')

    # Queue replacements in one JS turn so decoding cannot race the test.
    page.evaluate("""() => {
        const input = document.getElementById('introFile')
        const retiredError = introClip.onerror
        input.dispatchEvent(new Event('change'))
        retiredError()
        const oldReady = latestVideo.onloadeddata
        input.dispatchEvent(new Event('change'))
        oldReady()
        document.getElementById('scenes').children[1].click()
        document.getElementById('take').click()
    }""")
    expect(program).to_have_text('Standby')
    expect(loc('#introState')).to_contain_text('Ready')
    expect(warning).to_contain_text('ready')
    page.evaluate("""() => {
        document.getElementById('introFile').dispatchEvent(new Event('change'))
        const oldError = latestVideo.onerror
        document.getElementById('defaultMedia').click()
        oldError()
    }""")
    expect(loc('#introState')).to_be_empty()
    expect(warning).to_be_hidden()
    assert not errors, errors
    assert not requests, requests
    print('PASS: stale loads, pending TAKE, reset cancellation and off-air isolation')


if __name__ == '__main__':
    artifact = Path(sys.argv[1] if len(sys.argv) > 1 else '180-Live.html')
    with tempfile.TemporaryDirectory() as directory, sync_playwright() as pw:
        clip = Path(directory) / 'silent.webm'
        subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=teal:s=160x90:r=15',
                        '-t', '2', '-an', '-c:v', 'libvpx', str(clip)], check=True)
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
        try:
            check(browser.new_page(), artifact, clip)
        finally:
            browser.close()
