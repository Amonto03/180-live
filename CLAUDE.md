# 180 Live • Context for coding assistants

Work in the root of the private Amonto03/180-live repository. Check the current branch, status and latest commits before making changes. Respect uncommitted work. Start with AGENTS.md for repo instructions, docs/STATUS.md for implementation state and docs/180-Live-Plan.md for the church’s decisions. The PDF contains concepts. Source and test results establish what actually works.

## Product goal

One volunteer at The Door Hobbs runs visuals and YouTube for ONE80 Saturday concerts. The sound team owns the mix. Two booth monitors control two independently composed pictures. The audience sees the same room feed on two displays. YouTube may show the camera with lyrics while the room sees full slides. Keep the main dashboard simple. Prefer existing church graphics.

The eventual goal is two coordinated, independent Mac applications. Prove 180 Live alongside ProPresenter in the concert room first. Keep the working booth setup intact. No sanctuary rollout until testing is complete. Avoid required subscriptions and paid AI. Ask Anthony one operational question at a time.

## Implemented today

- The browser studio opens with editable samples. Local outputs, opt-in browser inputs and short Program recordings are functional. The studio remains isolated from broadcasts, device control and external messages. See src/devices.js and src/recording.js.
- Edit src/live.html for the shell. src/studio.js implements preview, TAKE, canvas composition, framing, the Hobbs schedule and practice clock, per-scene links, failures and recovery. src/stage.jpg is an illustrative still.
- src/present.html owns the editable rundown, lyrics and room/program previews. Use the existing window.studio bridge and presentCue callback. Suppress feedback loops and stale state when a link is disabled.
- src/setup.html owns optional training profiles, saved local show details, the checklist and sign-off. Demo PINs are public fixtures. They provide no real authentication.
- src/help.html provides offline branching guides and simulated alerts. Only Anthony and Dominic should get future manual and critical alerts. Pastor also has admin rights. Keep minor warnings local.
- Mac/Launcher.swift hosts WebKit. Mac/PreviewCamera.swift implements opt-in camera preview using AVFoundation, capped around 10 fps and 960 pixels on the long edge. This is for framing. The native path still needs macOS compilation and hardware tests.

## Behavior to preserve

1. Practice must stay isolated from YouTube, room displays, audio outputs and real notifications. Do not remove offline restrictions to make a test pass.
2. Preview prepares a scene. TAKE commits it. A lost camera switches the simulated output to standby. Return a recovered camera to Preview until the operator approves it.
3. A future production opening requires named sign-off and arming. In Hobbs local time, start announcements at 6:50 PM and the selected five-minute countdown at 6:55 PM. Let the entire intro finish, even past 7 PM. Show camera online and ONE80 logo in the room. Hold delays the start. The rehearsal shortcut must never arm production.
4. Later cues follow the operator. Keep the camera and lyrics during altar call. Record the program only when recording is implemented. No automatic deletion.
5. Physical routing is Mac HDMI to converter to ATEM SDI to splitter to two monitors. Playback goes from the Mac headphone jack to the board. The board feeds the ATEM and returns by USB-C. Verify which bus includes playback with Dominic. Avoid duplicate audio and never monitor the return back through that headphone feed.
6. The iPhone position is fixed. The base ATEM SDI is HD. Verify a separate 4K path before promising sharp crops. 1080p60, reconnect, separate process recovery and uninterruptible recording remain goals.

## Build, test and hand off

Run from the repository root.

- Rebuild with `python3 build.py`. Never hand-edit the generated 180-Live.html. Include the rebuilt file with source changes.
- Run `python3 check.py` with Playwright and Chromium installed. Set CHROME to a compatible browser executable if necessary. See CONTRIBUTING.md. Check off-air isolation, both preview outputs and recovery. On macOS use `bash Mac/build.command` and follow Mac/README.md.
- Update docs/STATUS.md with verified work, missing checks and the next concrete step. Keep credentials, real PINs, personal chat exports and production logs outside Git. Preserve the private repository and existing work. Do not claim a feature is ready for a show from a simulated test.
