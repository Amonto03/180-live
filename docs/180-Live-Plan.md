# 180 Live | Church production plan

December 29, 2026 • Planning checkpoint • Resume at question 61

**Historical planning snapshot.** Development has since begun. See [STATUS.md](STATUS.md) for the working rehearsal prototype and outstanding tests. Concepts and proposed production features below are design goals.

## Purpose and boundaries

Build a standalone Mac application for this church, independent of OBS. Keep operation simple for volunteers and avoid required monthly charges. Start in the ONE80 concert room. Leave the main sanctuary setup alone until concert testing proves the system reliable. Keep the current production setup available as a fallback.

Use ProPresenter initially. Eventually build a separate presentation app, working name **180 Present**. Plan for independent operation and two-way communication. An interruption in one app should leave the other usable. Test this before relying on it.

## Agreed operator experience

- Use the approved V2 design. Dark background, 180 Live branding, large green Preview and red YouTube Program monitors, Cut / Fade and blue TAKE, compact named scene buttons with icons, audio meters and expandable mixer. Show stream health in the top bar. Keep warnings understandable.
- Sign in with an individual profile and four-digit PIN. Two roles only. Administrators are Anthony, Pastor and Dominic. Everyone else is an Operator.
- Administrators configure inputs, profiles, permissions, scenes, automation, recording and defaults. Operators run the concert, switch scenes, adjust audio, access help and start or stop the broadcast.
- Require pre-service checks and named sign-off before going live. Combine automatic checks with active volunteer confirmation. Use the signed-in profile for accountability. Keep rehearsal and troubleshooting accessible before sign-off.
- Proposed checks include camera framing and focus, both room displays, headphones, sound sync, slide order, opening scene, internet, YouTube, recording storage and alerts. Record the operator, time, issues and any administrator override with reason. Finalize the exact checks and override rules later.

## Production and scene behavior

**Assisted mode is the default.** Select a scene to prepare it in Preview. TAKE sends it to Program and runs its enabled actions. Selecting a scene for preview must never unexpectedly change the room or broadcast. The monitors in the room can show something different from YouTube.

Allow both Live → Present and Present → Live communication, with each direction switchable per scene. For example, selecting a song can prepare Worship. Taking Welcome can cue a matching room graphic. Decide which changes within an active scene follow instantly, particularly lyrics versus newly opened scriptures. Prevent reciprocal triggers from looping.

| Button | Intended YouTube output | Room behavior |
|---|---|---|
| Welcome | Welcome graphic | Matching graphic if linked |
| Countdown | Selected band’s complete countdown and intro video | Same clip at the same time |
| Camera | Live camera with selected framing | Independent presentation |
| Slides | Full-screen slides | Full-screen presentation |
| Slides + Cam | Slides with camera inset | Slides only |
| Worship | Camera with lyrics | Full-screen lyrics |
| Standby | Holding graphic | Leave unchanged |

The table is the working scene map. Countdown behavior is confirmed. Review other room actions before enabling automation.

**Countdown is an intentional exception to Assisted mode.** Use the church’s existing, edited videos. Each band can have one continuous countdown and introduction clip. Pick it from a library, cue without playing, then press TAKE. Play it to YouTube and both room displays with audio to both destinations. Show time remaining to the operator and prepare the camera. On completion automatically cut YouTube to the live camera and show the existing ONE80 logo in the room. Avoid a duplicate audio path through the soundboard. Test what happens if the camera is unavailable at the end.

Use the church’s existing graphics and logo first. Only create missing assets. Confirm file formats, audio routing and looping behavior in rehearsal.

## YouTube and local recording

1. **Create Broadcast** prepares the title, editable description, default thumbnail or custom upload. Default to “Not made for kids” for general-audience events. Set the correct audience before creating child-directed events.
2. **Ready to Stream** allows preparation without going on air. Keep the event private until the operator starts it. Do not start automatically during setup.
3. **Start Livestream** (manual or scheduled after checklist and explicit arming) makes the event public, sends the program feed and starts local recording unless disabled by an administrator. Display ON AIR only after confirmation from YouTube.
4. **End Livestream** confirms the stop, ends the event and finalizes the recording. Leave the replay public. Never automatically delete recordings or take down replays. YouTube controls archive availability.

Target 1080p60 for the broadcast and local recording. Reduce streaming bitrate under poor network conditions and recover gradually. Prioritize audio and reconnect after disconnection. Preserve local recording quality even when the stream degrades or disconnects. Verify hardware capacity.

Record **one program feed only**, including graphics, transitions and mixed audio. No separate clean-camera file. Administrator selects storage and can turn automatic recording off. Check the drive before service, warn locally when space is low and escalate critical storage issues. Never auto-delete. Plan for crashes and disconnected drives.

### Default YouTube description

The Door Christian Fellowship Church  
119 W Taylor Street  
Hobbs, NM 88240

**Service Times**

- Sunday Morning — 10:30 AM
- Sunday Evening — 6:30 PM
- Wednesday Evening — 7:30 PM

**The ONE80 Concert**

- Saturday — 7:00 PM

https://www.thedoorhobbs.com

## Volunteer help and alerts

Use a built-in offline troubleshooting guide. No AI, paid API or automatic repairs. Teach one step at a time with yes/no branches, actual equipment photographs and plain language. Cover audio, camera, displays, streaming, lyrics, frozen software and other issues.

- Always offer a manual **Notify Anthony & Dominic** button. Both receive assistance requests and serious automatic alerts simultaneously. Pastor has full admin access but receives no alerts.
- Minor warnings stay in the booth. Suppress repeats and intentional changes. Define exact thresholds for persistent stream loss, unexpected audio loss, active camera failure and critical storage.
- Proposed delivery is a private 180 Remote web app added to each iPhone Home Screen with notifications enabled. Avoid Telegram and paid SMS. Verify hosting, cost, phone pairing, delivery and acknowledgments. If one responds, show the operator and other recipient who is coming.
- Never imply delivery without confirmation. If offline or nobody acknowledges, give direct contact instructions. Test this fallback independently of the church network.

## Concert hardware and camera decisions

| Item | Current understanding |
|---|---|
| Mac Studio | Probably M1 Max, possibly M2 Max. Confirm chip, memory, ports and storage. |
| Operator displays | Two. Proposed layout is 180 Live on one, ProPresenter on the other. |
| Concert displays | Two audience monitors. Mac Studio → HDMI-to-SDI converter → ATEM → SDI splitter → monitors. Base Blackmagic ATEM SDI confirmed by photo. Converter model pending. Keep separate from sanctuary wiring. |
| Camera | Likely iPhone 17 Pro Max first, dedicated camera later. Stationary and wired, with continuous power. |
| Distances | Roughly 15–30 ft to the Mac and 30–50 ft to the stage. Focus on the roughly 10 ft wide concert performance area. |
| Placement | Pastor’s designated position is fixed. Do not move the camera to solve framing problems. |

Use one camera with saved Wide, Center, Left, Right and Custom framings. Prefer cuts for energetic music and occasional slow pushes or pullbacks for quiet moments. Avoid frequent digital pans. Adjust speeds and limit magnification based on tested sharpness. Only keep presets that look good.

A true 3840 × 2160 feed provides enough pixels for a 2× crop to 1920 × 1080. That does not guarantee equal detail in low light. A 1080p input loses resolution as soon as it is cropped. Test the iPhone lenses and clean output under concert lighting. A separate 4K60 capture path to the Mac, bypassing an HD-only ATEM for camera capture, is a proposal. Verify the entire path before buying equipment.

## Concert setup confirmed through question 48

- Camera presets appear only when Camera is selected. Use one shared set with pre-show framing adjustments. Leave routine interface details to the designer.
- The sound team owns the mix. Mac headphone output goes through a 3.5 mm to dual ¼-inch cable into the soundboard. The board feeds the ATEM, which connects to the Mac over USB-C. Ask Dominic later which bus feeds the ATEM and whether it includes playback. If it does, use that return alone for stream audio. Check for duplicate embedded SDI and direct app audio. Never monitor that return back through the same headphone jack.
- Base ATEM SDI has four SDI inputs, two SDI outputs and USB webcam output. It supports HD up to 1080p60 but cannot independently stream to YouTube. Keep any 4K framing source separate. See [Blackmagic specifications](https://www.blackmagicdesign.com/products/atemsdi/techspecs).
- Ethernet runs directly to the router. No issues noticed. No UPS or backup computer. A full Mac or power failure can stop the stream.
- Proposed crash recovery separates the dashboard from the streaming process. Restart a failed dashboard without interrupting output. If the engine fails, attempt to rejoin the same active broadcast on standby, restore audio, start a new recording segment and alert Anthony and Dominic. Verify intentional stops cannot trigger recovery. Test before relying on this.

## Concert workflow through question 54

One person operates visuals and streaming across two separate apps, 180 Live and eventually 180 Present. The sound team handles the mix. Keep both applications independently usable. Use a shared running order as a proposed way to reduce switching between apps.

**Automatic opening confirmed.** Sound check and volunteer checks take place a couple of hours before the concert. Prayer usually ends around 6:30 PM. The operator must complete the checklist and explicitly arm that evening’s broadcast. Without both, stay offline. Use local Hobbs time.

- 6:50 PM — Start the public YouTube stream with looping announcements. Follow the existing local recording setting.
- 6:55 PM — Start the selected five-minute countdown on YouTube and both room screens. Let the attached band intro play through. Keep the start fixed even when the introduction extends past 7 PM.
- 7:00 PM — Target concert start. At clip end, switch YouTube to the camera and room screens to the ONE80 logo.
- Include a prominent Hold button for delays. Proposed behavior before going live is to stay offline. During announcements keep looping without interrupting the stream. Never jump ahead to the camera because a scheduled time passed. Use simple Resume to start the full countdown after a hold during announcements. Handling delays during the intro remains open.

After opening, use operator cues for songs, live testimonies, videos and the existing offering QR slide. The order varies. Continue streaming and recording through the altar call, keeping the camera live with lyrics along the bottom and full-screen lyrics in the room.

## Recovery and training through question 60

- If the on-air camera fails, switch the stream to the ONE80 logo. Continue soundboard audio if available. Leave room screens alone. Alert Anthony and Dominic and retry the camera automatically. Show the recovered shot in Preview until the operator presses TAKE CAMERA LIVE.
- During an internet outage, continue full-quality local recording if enabled and leave the room outputs alone. Keep retrying until connected or intentionally stopped. If YouTube has ended the event, require operator approval for a replacement. Send critical alerts when connectivity permits.
- Keep the existing Standby scene. Skip a dedicated emergency cut button.
- Rehearsal Mode is confirmed for volunteer training. Simulate startup, scene changes, countdowns, lyrics, faults and shutdown on the booth monitors. Keep YouTube and concert displays untouched.
- Proposed safeguards include a persistent REHEARSAL label, no outgoing broadcast or actual assistance alerts, and no playback to the soundboard via the Mac headphone output. Simulate the schedule, including the 6:50 PM trigger. Never carry rehearsal sign-off or arming into production. Test mode isolation during a scheduled start and restart.

## Resume here

**Question 61 — Should leaving Rehearsal Mode require an administrator PIN, or may a signed-in operator return to the normal pre-service checklist independently?**

Development of the rehearsal prototype is underway. Ask one operational question at a time when needed. Also decide whether individual accounts may be restricted to rehearsal. Both policies remain open.

### Remaining planning priorities

1. Verify the physical signal path, switcher routing, converters, soundboard, capture devices, available Mac outputs and sustained upload speed.
2. Map separate house and stream audio, monitoring, latency, video playback and fallback if an input disappears.
3. Define the remaining scene rules, rehearsal workflow, volunteer handoff, emergency behavior and end-stream confirmation.
4. Verify YouTube authorization, visibility changes, thumbnails, recovery and archive behavior with a private test event before any public use.
5. Test independent room output, recording during internet failures, device unplugging, storage failures, app crashes, notification delivery and restoration. Proposed acceptance targets are a four-hour endurance test and five full rehearsals before replacing the existing workflow.
6. Defer optional features such as chat, Stream Deck, replay buffer, remote switching and post-show reports until core operation is reliable.
