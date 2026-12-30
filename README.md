# 180 Live

[Standalone Mac developer handoff and acceptance tests](180-Developer-Handoff.md)

[Start a new Codex project with the handoff and first task](180-Live-Handoff.md)

180 Live and 180 Present run together in a desktop browser. [Open the studio](https://present.thedominicmontoya.com/) or open the extracted [180-Live.html](180-Live.html) offline. The sample show is editable. No account is required.

**Local by default.** Camera, audio input, room and Program windows and short recordings use real browser features. The hosted Studio has a separate, opt-in [YouTube test](Quick-Start.md#private-youtube-test) for Apple silicon Macs. The offline build has no YouTube encoder. Venue hardware control and notifications remain disconnected. Keep the existing booth setup in place until verified on location.

## Try a show

1. In **Setup**, edit and save the show. In **180 Present**, select a song and click a slide.
2. In **Studio**, check Preview, then press **TAKE**. Open **Room** and **Program** and advance the lyrics with Present’s arrow keys.
3. Under **Inputs**, optionally connect a camera and audio source. Check the camera in Preview and press **TAKE**. Record a short clip and download it.
4. Follow the [quick start](Quick-Start.md) to schedule an opening, save a rundown or practice recovery.

## What's included

| Location | Purpose |
| --- | --- |
| [Studio](src/live.html) and [controller](src/studio.js) | Dashboard, transitions, local Program and Room outputs, schedule and camera framing |
| [Setup](src/setup.html) | Saved show, opening schedule, checklist, sign-off and optional training |
| [180 Present](src/present.html) | Editable running order, lyric slides and linked scene cues |
| [Help](src/help.html) | Offline troubleshooting, failure exercises and phone simulator |
| [Sample stage](src/stage.jpg) | Source image for the simulated camera |
| [Mac](Mac/README.md) | Optional local WebKit launcher source for macOS 13 or newer |
| [Build](build.py) and [checks](check.py) | Rebuild the portable HTML and run a browser smoke test |

The [production plan](docs/180-Live-Plan.md) and [illustrated proposal](docs/180-Church-Production-Plan.pdf) describe longer-term goals. Browser tests cannot verify a real audio route, image quality, internet connection or broadcast readiness.

## Web rehearsal

Open the [public studio](https://present.thedominicmontoya.com/). No site login is required. See the [deployment guide](cloudflare/README.md). Cloudflare serves the app with sample data. Slide edits stay on each device. Use a backup to move a rundown between the offline app and the test site.

## Privacy and development

Keep repository access limited to invited contributors. Demo PINs are visible examples and provide no account security. Use sample data only. Present saves committed edits in the current browser when storage is available. Use **Backups** to download and restore cues and slides. Keep private media, rehearsal logs, credentials, personal conversations and live event records out of version control.

Read [CONTRIBUTING.md](CONTRIBUTING.md) to rebuild, test and submit a change for review.

See [project status](docs/STATUS.md) and [private GitHub access](GITHUB.md).

## Open as a Codex project

Run `bash Open-Codex.command` in the checkout with Codex CLI installed, or open this directory in your desktop coding client. The project carries [Codex instructions](AGENTS.md) and [AI project context](CLAUDE.md). Start with the current state in [docs/STATUS.md](docs/STATUS.md).
