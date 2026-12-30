# 180 Live Rehearsal for Mac

This optional source project puts the same offline rehearsal page inside a Mac window using Apple WebKit. The Camera menu optionally previews a real video source. The app does not record, stream, capture audio, contact YouTube or control external screens or switcher settings. Demo PINs are visible by design.

## Quickest option

Open the **180-Live.html** file one folder above this one in a modern browser. No build or account is required.

## Build a local Mac app

1. Extract the complete project into a writable folder on a Mac with macOS 13 or newer and Apple Command Line Tools or Xcode with the macOS 14 SDK or newer. Keep the Mac folder next to **180-Live.html**.
2. Open Terminal. Type `bash ` with a trailing space, drag **build.command** from Finder into Terminal, and press Return.
3. The script prints a new location inside the Mac folder. In Finder, open the new **RehearsalBuild** folder and double-click **180 Live Rehearsal.app**.

Each build has a unique folder. No administrator privileges, network service, package downloads or changes to Applications are needed by this script. It signs only the new local bundle with an ad hoc signature for testing on this Mac. It is not a notarized or distributed release. If a Mac restricts local builds, use the HTML version instead.

## Optional camera preview in the Mac app

- The app launches with a sample and the camera off. Open the macOS **Camera** menu and choose a source. macOS requests permission the first time. If declined, keep practicing with the sample or use System Settings → Privacy & Security → Camera.
- Select a camera, capture device or compatible iPhone that macOS lists. Check the selected source in the title bar and choose Camera in the Studio panel to preview its picture. An ATEM input may show its program output rather than just the iPhone.
- Select **Camera → Stop Camera • Use Sample** to release the source. Do this before testing other applications. A disconnected camera or 12 seconds without frames stops capture and sends the camera fault to the simulator. Reconnect and select the device again. Verify the moving picture in Preview, then press TAKE. Help’s Restore inputs clears simulated faults only. Selecting a new source or switching back to the sample also requires TAKE.
- The preview uses a throttled JPEG path up to 10 frames per second with a maximum long edge of 960 pixels. It is for testing framing only. It cannot establish 4K image quality, audio sync or broadcast performance. The browser-only version has no Mac camera menu.

## First test on the Mac

Verify the rehearsal banner and confirm the Mac is not mirroring the booth display to the audience. Pick a local JPEG or PNG for a thumbnail and a short H.264 MP4 for a clip. Try Cancel in the picker as well. Verify camera permission, manual stop and camera disconnect while off air. Run the setup checklist, simulated opening, Hold, scene changes and ending. Quit with Command-Q. Choose media from your Mac again after a restart. Do not use this draft for a real concert.

The launcher permits navigation only to its bundled file. The page’s content policy blocks remote resources and connections. The file picker lets you select local images and movies. Use local files rather than cloud placeholders to stay offline.

Follow the [off-air camera checklist](TESTING.md) on the actual Mac. No prebuilt executable is included.
