# Handoff for the next Codex session

## Implemented rehearsal draft

The portable browser build runs the Studio, 180 Present, Setup, Help and Settings screens together. These are local views, not yet two independently running production applications. The remaining details in the planning document are specifications.

- The sample stage is an illustrative still. Frame presets are crops. Use the optional Swift launcher on macOS to try real camera preview after local build. No encoder, 4K validation or soundboard feed is present.
- The opening uses a simulated clock and a 30-second sample introduction. An imported clip plays muted at normal media speed. One local session can load images and video. Present autosaves committed slide and rundown changes when browser storage is available. Logs download in the browser only.
- The browser smoke test ran on Linux Chromium, including simulated fault recovery, PIN setup, sign-off, linked lyrics, announcements, Hold and camera return. The countdown test also verifies that a recovered camera waits in Preview for the operator to press TAKE. No Mac compilation, physical console, iPhone, YouTube or network failover test has been performed.
- The schedule, recording indicator, internet, audio and phone alerts are simulated. There is no online service. The demo's visible PINs are not security.
- The timeline estimates from early planning were provisional. No Saturday broadcast readiness has been established.

## Camera recovery and Present cues

- A Mac source change or disconnect now blocks camera scenes until a picture decodes or the operator explicitly selects the sample. Verify Preview and press TAKE. Reset, re-arming and Help’s simulated Restore inputs cannot approve a recovered picture. A healthy, approved source still follows the normal opening.
- Present displays camera warnings and cue results. A disabled Present → Live link lets the room advance without changing the prepared slide or Program.
- Present keeps edits and confirmed removals tied to the original rundown item when an automatic Live cue changes the selection. Both cases passed the Chromium check.
- Rebuilt with `python3 build.py`. Linux Chromium passed `CHROME=/usr/bin/chromium python3 check.py 180-Live.html --in-memory` including generated JPEG frames, delayed callbacks, loss during Worship and the intro, room continuity, reset, re-arming and sample selection. No HTTP or HTTPS requests or uncaught page errors were observed. All five views had zero horizontal overflow at 390 px.
- Managed Chromium blocked direct file navigation. Direct file launch still needs checking. Browser storage has since been tested on an intercepted web origin. The simulated bridge exercises JavaScript only. The changed Swift launcher is uncompiled here. Follow the [off-air Mac checklist](../Mac/TESTING.md) before using a physical camera.

## Rundown recovery and clip failures

- Present retains the current and previous rundown together in browser storage. It reads legacy v1 saves. Backups contain cue order, scene mappings and slides. Review before replacing a rundown or adding a single cue. See [Quick Start](../Quick-Start.md).
- The new Chromium checks passed with real profile restarts, quota failure and retry, stale-tab conflicts, damaged saves, legacy data, backup download and restore, rollback after deletion, narrow screens and unchanged camera approval. Use one editing tab at a time. A comparison before saving detects stale browser data but cannot guarantee serialization of simultaneous edits.
- Live refuses a pending or invalid local intro. A scheduled opening stays on announcements until a manual TAKE. A blocked start, decoder error or five seconds without playback progress puts affected outputs on Standby. The operator can check the clip and take it again. Active clips cannot be replaced. Chromium passed the silent WebM checks including normal-speed completion and delayed callbacks.
- Mac WebKit, physical file selection, playback and the text transfer fallback remain untested. The Mac picker is limited to images and movies and the launcher blocks browser download navigation.
- [Cloudflare deployment](../cloudflare/README.md) serves the public sample at `https://present.thedominicmontoya.com/` without login. Confirmed an anonymous HTTP 200 and an exact match to the generated public bundle. The off-air browser tests also passed on this version. The private repository’s `rehearsal` branch uses `publish.py` for combined push and deployment. Cloudflare’s independent GitHub integration is disconnected.

## Next work on the church Mac

1. Build the Mac app locally. Confirm Swift compiler diagnostics, camera permissions, framing, disconnect and manual recovery. Keep the existing booth configuration and all production apps intact.
2. Trace the ATEM SDI audio feed with Dominic and verify if the Mac playback is already included. Test clipping and lip sync independently of monitoring. Do not connect the monitor output to its own input.
3. Prototype program composition and local recording in an isolated development target. Test with camera and audio together before researching or enabling any real stream. Keep the existing rehearsal tool usable.
4. Verify the two operator monitors, independent room routing, slide changes and countdown timing with the actual band file. Confirm volunteer access after training. The proposal to restrict individual accounts to rehearsal is still open.
5. Keep private-event testing, internet and disk faults, endurance checks and operator rehearsals ahead of public use. No backup computer or battery backup was reported.

## Opening this project in Codex

Open the root of the checkout in Codex. On a Mac with the Codex CLI installed, run `bash Open-Codex.command` from that folder. The project instructions are in AGENTS.md and CLAUDE.md.

## Sharing

Keep the repository private. Its planning materials include the team’s names, church details and booth layout. The owner has a separate conversation export. Invite only people who need access. Collaborators should create branches and open pull requests.
