# 180 Live

[Start a new Codex project with the handoff and first task](180-Live-Handoff.md)

A private rehearsal tool for the ONE80 media team. One volunteer can practice switching camera shots, cueing 180 Present slides and running a Saturday concert from a desktop browser.

**Off air only.** This prototype simulates the program, room screens, recording, soundboard meter, device failures and phone alerts. The browser version does not capture a live camera, control hardware, start a YouTube broadcast, save a show or message anyone. The optional Mac launcher adds a consent-based camera preview only. Keep the existing production setup for real events.

## Try the rehearsal

1. Download the project from the team's private repository and extract the ZIP. Open [180-Live.html](180-Live.html) from the extracted folder in a desktop browser. No account, server or installation is needed.
2. Confirm the **REHEARSAL · OFF AIR** banner. Check that the computer is not mirroring the booth to public screens.
3. Choose **Try opening**. At 60× speed, one second represents one minute. Use **Hold** during announcements, then resume and watch for the camera handoff.
4. Select **Camera**, choose a framing preset and press **TAKE**. In **180 Present**, cue an altar call slide. Take the Worship preview in Studio, then advance the lyrics and compare the two simulated outputs.
5. See the [one-page practice guide](Quick-Start.md) for demo sign-in, fault recovery and local log export.

## What's included

| Location | Purpose |
| --- | --- |
| [Studio](src/live.html) and [controller](src/studio.js) | Dashboard, transitions, simulated program and room feeds, schedule and camera framing |
| [Setup](src/setup.html) | Demo profiles, broadcast draft, practice checks and sign-off |
| [180 Present](src/present.html) | Editable running order, lyric slides and linked scene cues |
| [Help](src/help.html) | Offline troubleshooting, failure exercises and phone simulator |
| [Sample stage](src/stage.jpg) | Source image for the simulated camera |
| [Mac](Mac/README.md) | Optional local WebKit launcher source for macOS 13 or newer |
| [Build](build.py) and [checks](check.py) | Rebuild the portable HTML and run a browser smoke test |

The [production plan](docs/180-Live-Plan.md) and [illustrated proposal](docs/180-Church-Production-Plan.pdf) describe longer-term goals. The demo cannot verify a real audio route, image quality, internet connection or broadcast readiness.

## Web rehearsal

Open the [public sample rehearsal](https://present.thedominicmontoya.com/). No site login is required. See the [deployment guide](cloudflare/README.md). Cloudflare serves the rehearsal app. Slide edits stay on each device. Use a backup to move a rundown between the offline app and the test site.

## Privacy and development

Keep repository access limited to invited contributors. Demo PINs are visible examples and provide no account security. Use sample data only. Present saves committed edits in the current browser when storage is available. Use **Backups** to download and restore cues and slides. Keep private media, rehearsal logs, credentials, personal conversations and live event records out of version control.

Read [CONTRIBUTING.md](CONTRIBUTING.md) to rebuild, test and submit a change for review.

See [project status](docs/STATUS.md) and [private GitHub access](GITHUB.md).

## Open as a Codex project

Run `bash Open-Codex.command` in the checkout with Codex CLI installed, or open this directory in your desktop coding client. The project carries [Codex instructions](AGENTS.md) and [AI project context](CLAUDE.md). Start with the current state in [docs/STATUS.md](docs/STATUS.md).
