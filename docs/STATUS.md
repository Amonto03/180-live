# Handoff for the next Codex session

## Local production with sample content

Studio and Present still share one browser process. The public site opens directly. The initial show and rundown are sample data. Existing saved rundowns take precedence.

- Studio can open clean Room and Program windows and connect a browser camera and audio source on request. The meter reads the selected input. There is no speaker monitoring. Connecting or recovering a camera requires a verified TAKE. Switcher settings persist. Device selections do not.
- Short Program recordings target 1280×720 at 24 fps, with optional input audio. Each ends after five minutes or about 80 MiB. Download files or explicitly keep copies in IndexedDB. Imported clips remain muted.
- Setup saves a show locally. Checklist, operator, sign-off and running state clear on reload. The opening can start immediately or at 6:50 PM Hobbs time, with a five-minute announcement loop before the countdown. Leave the browser active and computer awake. The built-in countdown has a 30-second sample intro. Accelerated practice remains available.
- Present includes batch song paste, keyboard slide control, separate room status and an expanded sample rundown. The phone alerts, network and fault exercises are simulated. No venue hardware or YouTube connection starts automatically.
- Linux Chromium checks cover browser-generated test inputs, independent output canvases, camera recovery, clip encoding with and without audio, recording persistence, show save conflicts, one-use sign-off and Mountain Time scheduling across seasons. The Mac launcher, Safari, real devices, external displays, long sessions and booth routing remain unverified.

## YouTube test in hosted Studio

The hosted app includes a separate test for up to five minutes. It takes an explicit key and privacy confirmation, sends only Program and the selected input or silence to a loopback helper, and uses RTMPS to the fixed YouTube ingest address. No auto-reconnect. The operator must verify the audience and Auto-start in YouTube Studio. The helper cannot confirm visibility or end an event in YouTube Studio. Accelerated practice and automatic openings are excluded. The offline app retains its network policy and omits the encoder.

Linux Chromium and local RTMP tests covered H.264 Program cuts, 720p output and 48 kHz stereo silent AAC. A synthetic mic test checked nonzero stereo samples up to the encoder with a stub for AAC and networking. Go tests covered TLS rejection, origin and host restrictions, timestamps and cancellation. The Apple silicon build is cross-compiled and unnotarized. The owner reported that the YouTube stream-key test worked after the hosted deployment at `20269705`. That report establishes MVP feasibility. The exact audio source, sync, event visibility, sustained performance and end-to-end Blackmagic Camera feed remain unverified. See the [standalone developer handoff](../180-Developer-Handoff.md).

## iPhone demo on Mac

The MVP uses Apple Continuity Camera through desktop Chrome. Studio’s **iPhone Camera** control selects named camera and audio devices, with an explicit permission step when labels are hidden. The phone enters Preview and a 10-second audio sample requires a manual TAKE. A paired mic stops when its camera is lost. The dialog lists all named cameras and checks for late arrivals every two seconds while waiting in the foreground. Chromium tests use synthetic hardware with substituted device labels and cover delayed discovery without a device change event, no automatic capture and no automatic selection of the built-in camera. Verify actual macOS discovery, permissions and sync on the Mac.

Blackmagic remains a separate input. Direct streaming at 0.0 Mb/s after connecting is unresolved on the physical phone. Receiver 5 development is preserved on the separate feature/blackmagic-receiver-5 branch. The demo needs no receiver install.

## Blackmagic Camera input

Receiver 4 offers 1080p H.264 XML entries for 30 and 24 fps. A running phone timer with 0.0 Mb/s and no received media is still under investigation. Open Gate, frame rate and HDR have not been established as causes. Receiver 4 keeps the latest keyframe and subsequent packets in memory for up to five seconds, limited to 8 MiB and 600 packets. This lets Chrome start between keyframes. Before media arrives, Studio shows elapsed time and RTMP bytes after publish, including control messages. A ping reply confirms two-way communication only. A synthetic stream with 30-second keyframe spacing timed out on Receiver 3 and displayed in Receiver 4. **Connect to Preview** brings a decoded direct stream and available phone audio into an idle Preview. **Frame first** retains the crop workflow. Replacing an existing input requires manual review. The Preview source badge distinguishes the stage photo from Blackmagic Camera. TAKE is still required.

The receiver sends RTMP StreamBegin before Publish.Start, allows 60 seconds for startup and ends track discovery as soon as both video and AAC samples arrive. Studio hides the QR code on acceptance and displays incoming media status. Loopback tests cover a 16-second startup delay and both tracks starting at timestamp zero. The receiver handles nonzero camera timestamps, H.264 and HEVC streams, and video without AAC. HEVC playback depends on browser support. Startup and disconnect messages distinguish receiver access, RTMP negotiation and decoding. A missing phone audio track leaves the camera available to preview and disables the audio sample. Restart streaming after enabling AAC. A video-only source reproduced the old “Phone disconnected” failure. The exact failure on the user's phone remains unknown. Tests covered a video-only input followed by a new AAC stream and a recorded 720p sample, plus HEVC packet and container checks. Live iPhone HEVC decoding on a Mac remains unverified.

The hosted Studio now defaults to Direct stream inside the Blackmagic dialog. The standalone Apple silicon receiver accepts one keyed H.264/AAC RTMP publisher on the LAN, remuxes to fragmented MP4 and supplies local Chrome. The web build permits the receiver at 127.0.0.1 port 18180. The file build keeps its offline policy. Setup uses a rotating QR link, downloadable XML with a saved key and Bonjour hostname, and an IP fallback. See [Quick Start](../Quick-Start.md).

Linux tests exercised synthetic RTMP video and audio through the receiver and Chromium, the audio meter, 10-second Program recording, muted clip review and disconnect. FFprobe and FFmpeg decoded 720p video and non-silent audio. Go tests cover setup URL expiry, address updates, key persistence, key rotation and origin enforcement. Verify actual iPhone XML import, Mac permissions, Bonjour discovery, lip sync, latency and endurance on site. The Mac build is cross-compiled and unnotarized.

Studio also accepts a Blackmagic Camera monitor window via desktop browser window sharing, or a clean HDMI feed through a named USB capture device. The phone and controller pair inside Blackmagic Camera. These alternate options supply video only. See [Quick Start](../Quick-Start.md).

Chromium’s synthetic window and camera tracks passed preview, crop, cancellation, desktop rejection, signal loss, manual TAKE and disconnect tests. Verify actual Mac and iPhone pairing, latency, overlays and capture hardware in the room. Window capture cannot detect a frozen phone feed while the controller window itself remains active.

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
3. Verify composition and short local recordings, then prototype resilient full-show recording in an isolated target. Test with camera and audio together before researching or enabling any real stream. Keep the existing rehearsal tool usable.
4. Verify the two operator monitors, independent room routing, slide changes and countdown timing with the actual band file. Confirm volunteer access after training. The proposal to restrict individual accounts to rehearsal is still open.
5. Keep private-event testing, internet and disk faults, endurance checks and operator rehearsals ahead of public use. No backup computer or battery backup was reported.

## Opening this project in Codex

Open the root of the checkout in Codex. On a Mac with the Codex CLI installed, run `bash Open-Codex.command` from that folder. The project instructions are in AGENTS.md and CLAUDE.md.

## Sharing

Keep the repository private. Its planning materials include the team’s names, church details and booth layout. The owner has a separate conversation export. Invite only people who need access. Collaborators should create branches and open pull requests.
