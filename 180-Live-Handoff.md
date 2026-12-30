# 180 Live + 180 Present

**Private project handoff · The Door Hobbs · December 29, 2026**

The private repository is [Amonto03/180-live](https://github.com/Amonto03/180-live), branch `main`. Use it as the source for a new Codex project. If you have the ZIP instead, extract it and open the `180-live` folder containing `AGENTS.md`. The ZIP is a snapshot without Git history. Use one copy to avoid overwriting newer work.

## Paste this into the first Codex task

> Continue 180 Live and 180 Present for our church’s ONE80 concerts. Work from the existing code. Read AGENTS.md, CLAUDE.md, docs/STATUS.md and docs/180-Live-Plan.md. Keep rehearsal offline. Rebuild with python3 build.py and run python3 check.py with Playwright and Chromium. First priority is the Mac camera rehearsal. On macOS, build the launcher and verify that camera loss and recovery require an operator TAKE before the picture returns to Program. If macOS or a camera is unavailable, improve the automated recovery checks and document exactly what still needs a Mac. Preserve our working booth setup. Do not publish, contact anyone, request stream keys or enable live output. Update docs/STATUS.md with results and limitations. Ask one question at a time if blocked.

## What you have today

Open `180-Live.html` in a desktop browser and choose **Try opening**. See `Quick-Start.md` for the full volunteer walkthrough. Studio, Present, Setup, Help and Settings work together in one offline prototype. It includes a sample stage image, camera crops, local media, scene transitions, editable slides, a simulated schedule, practice sign-off and fault exercises.

The browser build passed checks on Linux Chromium for switching, lyrics and offering cues, roles, the checklist, Hold and Resume, camera recovery during the intro, simulated help and offline operation. The optional Swift launcher has opt-in camera preview source. It still needs a Mac build and physical testing. No real broadcast, recording, soundboard capture, room display control or phone messaging has been verified or enabled in the rehearsal build. Keep the current production setup for actual events.

## Decisions to carry forward

- **Operator experience.** One volunteer runs visuals. Keep the dashboard uncluttered. Choose a scene in green Preview, then press TAKE to send it to red Program. Offer Cut and Fade. Show framing presets only under Camera. Allow two-way assisted cues with per-scene switches and prevent feedback loops.
- **Two pictures.** Keep the room feed independent. During worship and altar call, show full lyrics in the room and lower lyrics over the camera online. Keep the broadcast going through altar call. Use the existing offering QR slide, graphics, videos and band intros when available. These assets are not bundled.
- **Opening.** Use local Hobbs time. In future production require individual sign-in, completed checks, sign-off and explicit arming. Start looping announcements at 6:50 PM. At 6:55 PM run the selected five-minute countdown and its entire attached intro on both feeds. Hold can delay the opening. On normal completion cut to the healthy camera online and the ONE80 logo in the room. A recovered camera must wait in Preview for approval. Subsequent songs, testimonies, videos, offering and altar call follow volunteer cues.
- **Access and help.** Use Operator and Admin roles with individual four-digit PINs. The demo PINs are examples. Anthony, Dominic and Pastor are admins. Only Anthony and Dominic should receive manual help requests and automatic critical alerts. Keep minor issues local. Use step-by-step offline troubleshooting. No paid AI or mandatory subscriptions. Phone delivery and costs are unresolved.
- **YouTube only.** Separate preparing a broadcast from going public. Include title, description, thumbnail and audience settings. Preserve public replays. Plan automatic local recording of Program with an admin opt-out. Continue local recording during internet loss and never delete recordings automatically. The 1080p60 target needs measurement.

## Booth constraints and the next test

Start in the concert room. Preserve OBS and ProPresenter until replacements pass on-site tests. Eventually Live and Present should run independently. Leave the sanctuary unchanged.

| Item | What the next developer should know |
| --- | --- |
| Computer | Apple silicon Mac Studio, likely M1 Max or M2 Max. Verify chip, macOS, free storage and ports. Two operator monitors. |
| Audience | Reported Mac video output through conversion to the base Blackmagic ATEM SDI, then an SDI splitter and two room monitors. Verify actual converters and routing. |
| Camera | Planned wired iPhone at the pastor’s fixed position. Test lighting, latency and usable crops. Do not promise sharp zoom from an unverified input. |
| Sound | The sound team owns the mix. Mac headphone output feeds the board, then the ATEM returns audio to the Mac over USB-C. Ask Dominic whether that return includes Mac playback. Never feed it back into the same headphone output or add the playback twice. |

First build on the Mac using `bash Mac/build.command` after reading `Mac/README.md`. Verify the off-air banner, permission denial, camera selection, disconnect during a shot and during the intro, Preview-only recovery and deliberate TAKE. Record the Mac model, OS, device and observations. Keep real production credentials and media outside Git.

Open decisions include who can leave rehearsal, whether profiles can be restricted to practice, the soundboard return bus, Hold during an intro and the alert delivery method. A real recording test, private YouTube test, long rehearsal and failure drills remain future milestones.

## Where to work

- `src/` contains the editable Studio, Present, Setup and Help views, controller and sample image. Rebuild the generated HTML after edits.
- `CONTRIBUTING.md` covers the test environment and private branch workflow. `Mac/` contains the Swift source and Mac checks.
- `docs/STATUS.md` records current progress. The longer plan and illustrated PDF in `docs/` describe design goals. Treat old planning language and mockups as historical.
- `AGENTS.md`, `CLAUDE.md` and `.codex/config.toml` carry project instructions. `Open-Codex.command` starts an installed CLI locally. No credentials or chat transcript are required.
