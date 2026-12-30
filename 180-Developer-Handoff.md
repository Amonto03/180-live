# 180 Live and 180 Present
## Developer handoff · standalone macOS production software

**The first milestone is a real camera-to-YouTube rehearsal.** A volunteer should be able to pair an iPhone running the Blackmagic Camera app, see and hear its feed on a Mac, put the shot on Program, add a lyric from 180 Present, and check the resulting feed in a private YouTube event. Record the same Program locally. The operator should never have to share a window, launch OBS, type a new IP address at each rehearsal, or run a Terminal helper.

The browser MVP establishes the workflow. The owner reports that the YouTube stream-key test worked. **The physical Blackmagic Camera ingest is still unresolved.** The first engineering task is to isolate that failure on hardware. Do not assume that the successful YouTube test used the phone.

### What to take from the package

| Component | Evidence and limits |
| --- | --- |
| 180 Live | Functional browser switcher with Preview, Program, TAKE, cuts, fades, camera crops, Room output, input meters, local recording and recovery drills. The stage photo is sample content. |
| 180 Present | Editable cues, songs and slides, autosave, previous-version recovery, JSON backup and restore, and assisted cues in both directions. Both apps currently share a browser process. |
| YouTube output | Owner-confirmed MVP test at revision `20269705`. Local tests decoded clean 720p H.264 cuts and stereo AAC silence. Synthetic mic samples reached the encoder boundary. Actual microphone content, lip sync, audience visibility, sustained operation and reconnect behavior were not established by the owner's report. |
| Phone input | Receiver 4 accepts synthetic RTMP video and audio. The actual Blackmagic iPhone session reached negotiation but produced no usable picture. Receiver 5 is a separate experiment at `4d9a7c1`. Keep both until the hardware comparison is complete. |
| Mac shell | Swift, WebKit and an opt-in AVFoundation preview bridge. The JPEG preview is limited to about 10 fps and 960 pixels on the long edge. The shell is a framing prototype. A native production engine is still needed. |

## First milestone and acceptance test

Use an isolated checkout, spare devices, a trusted private network and a dedicated test event. Keep existing booth systems available. Get the owner's approval before sending any media outside the lab.

1. **Pair** from a secondary Blackmagic Camera panel. Import the QR-linked XML once, then reconnect using a persistent local destination after a DHCP address change. Document the fallback when multicast DNS is unavailable.
2. **Prove phone media** with Blackmagic Camera itself. Film a moving clock, clap on camera, and verify changing frames, the selected phone mic on the meter, and a playable downloaded ten-second clip with audible, synchronized sound. Record actual formats, startup time and latency.
3. **Prove switching** with the camera in Preview. TAKE once, switch to Worship and advance a slide. The program shows camera and lyrics while Room shows full slides. The encoder and recorder must never capture controls, Preview, the QR code or a key.
4. **Prove delivery** first to a local receiver and then, with authorization, to a scheduled Private YouTube preview with Auto-start disabled. Compare the preview with the local recording. Record the selected audio source and check sync at the beginning and end. A preview-only test requires no public broadcast.
5. **Break and recover** by disconnecting the phone, restarting Present and interrupting internet access separately. Camera loss takes affected Program to Standby. Preserve independent board audio when available. Show recovered video in Preview until a volunteer presses TAKE. Keep Room and recording running through network loss. Stopping intentionally must cancel retries.
6. **Deliver evidence** with an installable test build, source, dependency versions, reproducible tests and a short hardware report. List what failed as well as what passed. Include redacted diagnostics, measured latency and A/V drift. Keep keys, QR payloads and personal media out of reports.

## Two separate streaming connections

~~~text
Blackmagic Camera on iPhone
  └─ LAN RTMP + local pairing key → Mac receiver → decoded picture + phone audio
                                                 ↓
180 Present ⇄ 180 Live → Preview → TAKE → Program compositor + selected mix
      ↓                                     ├─ local Program recording
Independent Room picture                    └─ H.264 + AAC → RTMPS → YouTube
                                                              YouTube key only
~~~

**Never put a YouTube key in the phone preset.** The camera publishes to the Mac. The Mac publishes the composed show to YouTube. Keep both credentials separate, revocable and out of logs, command lines, backups and screenshots. Use macOS Keychain for any credentials the user opts to retain.

### A. Blackmagic Camera investigation

- In the reported failure the phone showed ON AIR and a running timer at **0.0 Mb/s**. Receiver 4 reported **26 bytes since publish**. Control traffic can increment this counter. A connected socket, a successful publish command or a timer cannot establish that video frames arrived.
- The reported phone screen showed Open Gate 4:3, 24 fps and Apple Log 2 HDR. Open Gate describes sensor framing. It does not identify the streaming codec or prove RAW. Capture the live stream settings separately from recording settings. Start with an HD SDR H.264/AAC profile where available. Vary one setting at a time.
- Compare Receiver 4 with the Receiver 5 experiment. The latter adds explicit RTMP transaction replies including releaseStream and FCPublish, a second HD preset and a Mac app window. Try the original profile first. The alternate HD preset requests two-second keyframes and leaves codec and frame rate open. Stop one receiver before starting the other. Neither build is notarized.
- Collect timestamped stages for pairing, TCP accept, handshake, connect, publish acknowledgement, first audio/video packet, codec headers, first decodable keyframe, first displayed picture and first audio level. Record counters by media type without payloads or key-bearing URLs. If there are no media packets, compare the same phone against a known-good local ingest server. If packets arrive, isolate demux, decode and playback separately.
- Preserve Wi-Fi operation without a USB cable. Offer a wired, powered option for the venue. Continuity Camera, controller-window capture and HDMI capture remain useful alternatives. Direct Blackmagic Camera video **and its audio** are required for acceptance.

The MVP serves the QR setup page over HTTP on port 18181. Its setup link lasts ten minutes. The XML prefers a Bonjour name and offers a current-IP fallback. RTMP enters on TCP 1935. The local receiver key survives restarts and can be rotated with `-rotate-key`. Treat setup and RTMP as unencrypted. Keep them on a trusted LAN with no forwarded ports. Chrome accesses receiver status and fragmented MP4 through `127.0.0.1:18180` using `/pair` and `/stream`. Preserve restricted origins and replace this browser bridge with authenticated local IPC in the standalone build.

### B. YouTube stream-key output

The hosted UI uses WebCodecs for 1280×720 H.264 at a target 25 fps and 4 Mb/s with approximately two-second keyframes. Audio targets 48 kHz stereo AAC-LC at 128 kb/s. It uses the selected input even on Standby. Imported clips are muted in the MVP. Without an input it sends silence. A selected microphone with no AAC encoder requires explicit consent for a silent test.

The local helper accepts one WebSocket connection at `ws://127.0.0.1:18182/test` from the approved hosted origin. The first text message is the key. Binary messages carry a type byte (1 for Annex B H.264, 2 for raw AAC), a big-endian uint32 timestamp in microseconds and payload. The Go publisher waits for an IDR with SPS/PPS, aligns audio and video, and uses verified TLS to `rtmps://a.rtmps.youtube.com:443/live2`. The five-minute cutoff, foreground tab and manual helper are MVP constraints. The offline HTML excludes this encoder. Cloudflare serves the UI and downloads only.

For a private test, schedule a streaming-software event in YouTube Studio under **Create → Go live → Manage**. Verify **Private** and **Auto-start off** for that exact event. Copy a dedicated key under **Stream settings**, enter it locally, and check the YouTube preview. Stop sending and verify the event has ended if started. An instant event can go live on ingest. Stream keys authorize delivery. They cannot verify privacy, configure the event, confirm viewers are live or end an event. Keep “sending” distinct from “on air”. Add separately authorized YouTube API integration only for approved event-management features.

## Standalone build priorities

1. **Separate the media engine from the two UIs.** A practical starting point is Swift with AVFoundation, VideoToolbox, Core Audio and a GPU compositor. Reuse the tested Go protocol code where it helps. These are implementation suggestions. The owner needs two independently usable Mac apps that work locally, with the engine surviving UI restarts. Bundle and supervise any helpers. Sign with Developer ID and notarize distributions.
2. **Preserve the operator model.** One volunteer, two booth monitors, green Preview, red Program, blue TAKE, Cut/Fade, Wide/Center/Left/Right/Custom crops and readable signal warnings. Selecting a preview must never change Room or Program. Keep per-scene Live → Present and Present → Live switches. Carry cue IDs, revisions and origins across IPC to reject duplicate, stale or echoed commands. Allow ProPresenter alongside Live during migration.
3. **Protect show data.** Support the current `180-present` version 1 JSON envelope and legacy imports. Preserve cue order, scene mappings and slide text. Validate imports before atomic replacement, keep a recoverable prior version, and surface save failures and edit conflicts. Restore content without reactivating cameras, outputs, authorizations, arming or sign-off. Test an interrupted save, corrupt file, concurrent edits, relaunch and export/import on a second Mac.
4. **Build sustained output.** Target 1080p60 after profiling the actual Mac and input. Record one full-quality composed Program with mixed audio independently of uplink bitrate. Replace the browser recorder’s five-minute / approximately 80 MiB cap with recoverable segments, disk checks and explicit finalization. Never silently delete recordings. Rejoin only the same authorized active event after loss. Require approval for a replacement event.
5. **Make modes explicit.** Rehearsal must have no external broadcast, audience output, board playback or real alerts. A private encoder test transmits real media and needs separate consent. Production requires operator identity, preflight, named sign-off and explicit arming for that service. Demo PINs are public fixtures. Keep real access control and credentials separate.
6. **Preserve the approved opening.** Use America/Denver time for Hobbs. After arming, loop announcements at 6:50 PM. At 6:55 PM play the complete five-minute countdown and attached band intro in Room and Program. Honor Hold and Resume. At the end show the ONE80 logo in Room and cut to an approved, healthy camera on Program. When unavailable or awaiting recovery approval, remain on Standby. Never skip the intro just because 7 PM passed.

### Venue checks before rollout

Start in the ONE80 concert room. Keep the sanctuary and existing setup untouched. The planned Room path is Mac HDMI → HDMI-to-SDI converter → base ATEM SDI → splitter → two audience displays. The base ATEM SDI is HD. Verify a separate 4K input before relying on large digital crops. The fixed camera position should be tested in performance lighting.

The sound team owns the mix. Test phone audio in the lab. At the venue confirm which board bus feeds the ATEM USB-C return and whether it already contains Mac playback. Never route that return back through the Mac headphone output feeding the board. Avoid combining duplicate embedded, phone and board feeds. Verify sync, clipping, mute and failover with the sound team.

Suggested release gates from the prior plan include a four-hour endurance run and five full rehearsals. Also test sleep, unplugged displays, full or removed storage, dashboard and engine crashes, invalid keys, dropped internet, repeated reconnects and intentional stops. Obtain approval before replacing the current workflow.

## Source guide and isolated build

The ZIP root contains the working MVP sources from `rehearsal` at `202697050186667a3a9312ce1ab530a980743293`, plus this handoff. The separate `experiments/receiver-5/` tree uses `4d9a7c1034a60e1ce98b781fa42e2988409d7ee2`. That earlier branch predates the YouTube helper. Compare its receiver and direct-input changes selectively. Copying the whole tree over the baseline would discard later work.

| Start here | Responsibility |
| --- | --- |
| `180-Live.html`, `build.py`, `src/live.html`, `src/studio.js` | Offline demo, build, switcher, compositor, timing and scene logic |
| `src/blackmagic.*`, `src/direct.js`, `src/qr.js`, `receiver/` | Pairing, RTMP ingest, startup buffering, codec handling and playback |
| `src/youtube.*`, `receiver/youtube/` | Explicit encoder mode, local transport, RTMPS and loopback fixtures |
| `src/devices.js`, `src/iphone.*`, `src/recording.js` | Device loss, Continuity Camera, metering, outputs and sample recording |
| `src/present.html`, `src/rundown.js`, `src/setup.html`, `src/help.html` | Presentation, data recovery, opening, training and help |
| `Mac/`, `docs/180-Live-Plan.md` | Prototype launcher and historical product decisions. Use this handoff for current test status. |

Open `180-Live.html` to review the UI without an account. Work in a new private repository. The ZIP excludes Git history, deploy scripts and bindings, prebuilt Mac executables, user storage and credentials. Some source files reference the original hosted domain for strict origin checks. Use the intercepted local tests below. Maintain those checks when designing an isolated integration. The private source includes sample profiles and project context and is intended only for the assigned developer.

Run these commands from the extracted root. Use Python 3, Playwright with Chromium, FFmpeg including ffprobe and libx264, and the Go version in `receiver/go.mod`. Download dependencies before moving to a disconnected lab. Set `CHROME` to the Chromium executable if using a system browser.

~~~sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install playwright
python -m playwright install chromium
python build.py
(cd receiver && go mod download && go test ./...)
python check.py 180-Live.html --in-memory
python check_present.py
python check_recording.py
python check_youtube.py
python check_youtube_audio.py
~~~

The YouTube checks intercept the site locally and use a loopback destination or a stub. Stop any running helper first. For a synthetic camera run, use a private lab network with a private IPv4 interface and free receiver ports. These tests temporarily open local-network listeners. Run the two versions sequentially.

~~~sh
(cd receiver && go build -buildvcs=false -o ../test-receiver .)
python check_direct.py ./test-receiver
(
  cd experiments/receiver-5
  python build.py
  (cd receiver && go test ./... && go build -buildvcs=false -o ../test-receiver .)
  python check_direct.py ./test-receiver
)
~~~

On a Mac with Xcode command-line tools, `bash Mac/build.command` creates the ad hoc rehearsal shell. The separate commands `python receiver/package.py` and `python receiver/package.py youtube` build the two Apple silicon prototype downloads. No private repository, Cloudflare account, real stream key or live broadcast is required for the automated tests. Keep the QR library notice and dependency licenses with redistributed components.
