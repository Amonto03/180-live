# Off-air Mac camera rehearsal

Use a Mac disconnected from public displays. Leave OBS, ProPresenter, audio routing and the switcher configuration alone. Use a test source that is safe to disconnect. Stop if any action would interrupt a working show.

## Record the setup

Record the date, Mac model and chip, macOS version, Xcode or Command Line Tools and SDK versions, camera model, connection type and build revision. Keep private device identifiers and pictures out of Git. For each check record pass, fail or skipped, the observed Program and room pictures, and any delay or error.

## Run the checks

1. From the project root run `python3 build.py` and `bash Mac/build.command`. Confirm compilation and signature verification. Open the new app and verify **REHEARSAL · OFF AIR**, a sample picture and no camera use before selection.
2. On a fresh permission prompt, deny access. Verify that practice with the sample still works and no camera opens. Test the allowed path with permission granted. Check the selected device name and verify the moving picture in Preview. Program must stay on Standby until TAKE. Check all crops in concert lighting.
3. Take Worship and advance lyrics in Present. Disconnect the test camera. Expect Standby on Program, unchanged full lyrics in the room and a camera warning in Present. Record detection time. Check a connected device that stops sending frames separately if possible. The launcher checks for 12 seconds without frames.
4. Choose **Restore inputs** in Help before reconnecting. Try taking Camera, Worship and Slides + Cam. Each must stay blocked. Reconnect and select the device in the Mac Camera menu. Verify a fresh, moving picture in Preview. Reset Studio and check that Program stays on Standby. Press TAKE once and confirm the picture returns.
5. Select Countdown and TAKE. Disconnect during the clip. Reconnect and reselect before the end, using normal speed if necessary. Let the full clip finish. Expect the ONE80 logo in the room and Standby on Program until TAKE. Repeat with the device absent through the end. Confirm a healthy opening still switches automatically after prior approval.
6. Switch sources, cancel a pending selection using **Stop Camera • Use Sample**, and stop during capture. Confirm no old frames return and each new source waits for TAKE. Verify the device is released after stopping and quitting. Reopen and check that camera access remains opt-in.

A browser test using generated frames exercises the page only. It cannot establish AVFoundation behavior, WebKit delivery, hardware latency or suitability for a live service.
