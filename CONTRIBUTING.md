# Contributing to 180 Live

## Protect the team

Use a private clone and an invited account. Keep changes on a branch in the same private repository. If access is missing, ask the project owner. Never post a working copy, issue, screen recording or build to a public fork or public hosting service.

- Use invented operator names and sample credentials for new fixtures. Never put a real PIN, stream key, OAuth token, password, signing identity, certificate or private endpoint in source, examples, screenshots, commit messages or pull requests.
- Keep personal chat transcripts, exported conversations, volunteer records, phone numbers, production logs, giving details, attendee images and actual concert media outside the repository. Use approved placeholders for preview images.
- Check the existing planning documents and sample profiles with the project owner before expanding access. The HTML bundle embeds source and imagery. Treat every embedded value as readable.
- If a credential leaks, revoke or rotate it immediately and notify the owner privately. Coordinate cleanup of history and shared copies with the owner.

## Build and check

From the project root, create a focused branch. Edit the files under `src/`, then rebuild the root HTML.

```sh
git switch -c feature/rehearsal-improvement
python3 build.py
```

Open the rebuilt page and follow [Quick-Start.md](Quick-Start.md). Verify that cutting or fading a shot, advancing linked lyrics and recovering a disconnected camera all preserve the off-air boundary. Rehearse a delayed opening, then check that no remote requests or live-device actions occur. Keep the offline content policy intact.

For the optional automated check, use Python 3 and an isolated environment. Installing Playwright and its browser requires network access once. Run only reviewed code with sample data.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install playwright
python -m playwright install chromium
export CHROME="$(python -c 'from playwright.sync_api import sync_playwright; p=sync_playwright().start(); print(p.chromium.executable_path); p.stop()')"
python check.py 180-Live.html
```

The browser check exercises navigation, switching, presentation cues, simulated alerts, setup and the opening clock. Inspect the printed narrow-screen overflow values too. For launcher changes, follow the [Mac test instructions](Mac/README.md) on macOS and report any checks you could not run.

## Send a pull request

1. Run `git status --short`. Stage only the intended source, rebuilt HTML and relevant documentation. Leave local builds, downloaded media, environment folders and generated logs untracked.
2. Review `git diff --cached --stat` and `git diff --cached` for accidental data and unrelated changes. Check the source image independently if it changed.
3. Commit the focused change. Verify that the remote points to the team's private repository before pushing the feature branch.
4. Open a pull request to the default branch. Describe the volunteer task affected, your test steps and results, remaining risks and how to undo the change. Use sample-only screenshots. Request a second review before merging.

## Managed Chromium environments

If browser policy blocks local file navigation, use `CHROME=/usr/bin/chromium python3 check.py 180-Live.html --in-memory` with the installed Chromium path. This loads the rebuilt document into a blank page without a server. It tests rendering and controls under the document’s content policy. Repeat the standard file check separately to cover launch from disk. Verify saved slide edits across a restart on the target browser.

## Additional reliability checks

Rebuild with `python3 build.py` first. Use the same Chromium executable as for `check.py`.

- `python3 check_present.py` runs the built page on a Playwright-intercepted origin and a temporary browser profile. It closes and reopens Chromium to check local saves without a server.
- `python3 check_live.py` requires FFmpeg with libvpx to generate a temporary silent video. It tests failure handling and intro completion in memory.
- `node --test cloudflare/check.mjs` checks the Worker offline with Node 22 or newer. Follow the [rehearsal deployment guide](cloudflare/README.md) for the branch workflow.

- `python3 check_setup.py` covers the show draft, sign-off, conflict handling and schedule handoff.
- `python3 check_production.py` covers camera recovery, both output windows, preferences and Hobbs time with Chromium test devices.
- `python3 check_recording.py` uses Chromium test inputs and ffprobe to verify actual files, persistence and deletion.
- `python3 check_iphone.py` uses the rebuilt Cloudflare page, synthetic camera and tone, FFmpeg and ffprobe to check Continuity Camera selection, capture and disconnection.
- `python3 check_blackmagic.py` exercises window sharing and exact capture device selection using synthetic Chromium inputs.

### Direct receiver

The shipped ZIP is built from the Go module under `receiver/`. On receiver changes run `go test ./...` there and then `python3 receiver/package.py` from the repository root. Commit the refreshed ZIP with the source. Use Go 1.27.5 for a reproducible cross-build. Test on an isolated private network with ports 1935, 18180 and 18181 free. From the root, run the following with Chrome, Playwright, ffprobe and FFmpeg installed.

```sh
(cd receiver && go build -o /tmp/180-test-receiver .)
python3 build.py
python3 check_direct.py /tmp/180-test-receiver
```

This uses an isolated key directory and a test pattern. Keep any real setup codes and presets outside Git.
