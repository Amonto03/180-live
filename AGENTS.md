# Working in 180 Live

This repository is the Codex handoff for the ONE80 church concert room. Read README.md, docs/STATUS.md and docs/180-Live-Plan.md. The PDF is illustrative. Check current source before making claims about capabilities.

- The current build is an offline rehearsal sandbox. Preserve a hard boundary between practice and any future real output. No implicit publishing, real messages, hardware changes or production credentials. Use only sample data in fixtures.
- Keep camera preview on Mac opt-in. Do not route program monitoring into the Mac headphone feed to the soundboard. Confirm the board return with Dominic before adding live audio.
- One volunteer operates the visuals. Use two-way assisted cues with per-scene controls. Keep the two room monitors separate from the program. Never automatically take a recovered camera.
- Put production integration behind a distinct mode after explicit church approval. Room rehearsal comes before any sanctuary work. Ask one operational question at a time.
- Edit src/ and run python3 build.py to rebuild 180-Live.html. Run check.py with Playwright and Chromium as documented in CONTRIBUTING.md. Test Mac changes on the Mac using Mac/build.command. Report any platform checks that were unavailable.
- Update docs/STATUS.md when a milestone changes. Make small, reviewable commits. Keep full conversation exports and credentials outside the project.

For the full architecture and rehearsal rules read [CLAUDE.md](CLAUDE.md). Start the project in an installed Codex CLI with `bash Open-Codex.command`.
