# 180 Live • Quick start

Open [the studio](https://present.thedominicmontoya.com/) in a desktop browser or extract the ZIP and open 180-Live.html. Use the HTTPS site for device permissions. The sample show works without a camera or microphone. Edits stay in this browser. YouTube stays disconnected until you explicitly start a test in hosted Studio. Notifications are simulated.

## 1. Prepare Saturday’s opening

In **Setup**, save the title, date, description and audience. Choose **Save & review checklist**, enter your name, complete the checks and sign off. Start announcements immediately or schedule them for 6:50 PM Hobbs time. Leave the tab active and computer awake. Reloading disarms the opening and clears sign-off. The optional demo PIN exercise is separate from the saved show.

At 6:55 PM the countdown starts, followed by the intro. An imported countdown and intro clip plays to the end at normal speed, muted. **Hold** keeps announcements looping. **Resume** during announcements starts the full countdown. For a fast practice run, choose **60×** in Studio and press **Run opening**.

## 2. Switch a shot and advance lyrics

- **Studio → Inputs** — Connect a camera, check Preview, choose a shot and press **TAKE**. For audio, connect a separate input and watch the meter. Audio goes to new recordings only. Speakers stay silent.
- **180 Present** — Select **Altar Call** and click the first lyric slide. Take the Worship preview in Studio. In Present, use the left and right arrow keys to change slides. Use **Paste songs** to import several songs.
- **Room and Program** — Open either window from Studio, move it to the intended display and double-click for full screen. Keep the main tab open. Check the room slide independently of Program.
- **Record** — Press **Record**, then **Stop recording**. Download the clip or choose **Keep in browser** before leaving. Capture targets 720p at 24 fps and ends at five minutes or about 80 MiB. Format depends on your browser. Check the downloaded file before relying on it.
- **Settings** — Camera framing, scene links and transition choice persist locally. Reselect graphics and muted clips after reloading.

### Private YouTube test

This sends real video to YouTube. Use only a dedicated Private test event with your own test content. A stream key cannot confirm visibility. An instant stream or an event with Auto-start enabled may go live immediately.

1. End any webcam test. In [YouTube Studio](https://studio.youtube.com), choose **Create → Go live → Manage → Schedule stream**. Choose streaming software, set **Private** and turn **Auto-start** off. In **Stream settings → Select stream key**, create a separate test key. Use **Copy** beside the hidden key. Keep it out of chat, screenshots and the repository.
2. Download [180 Live YouTube](https://present.thedominicmontoya.com/youtube.zip) for Apple silicon. This is an unnotarized development build. Open only if you trust the source and your Mac policy permits it. Unzip, open the executable and leave its Terminal window open.
3. In [Studio](https://present.thedominicmontoya.com) in current desktop Chrome, check Program. Use **Inputs → Connect audio** for a mic and check the meter. The test sends the selected audio even during Standby. Without an audio input the test is silent. Imported clips remain muted. A camera is optional.
4. Choose **YouTube test**. Review the source, paste the test key, confirm the YouTube settings and choose **Send test to YouTube**. Allow local network access if prompted. Keep Studio visible beside YouTube Studio. Check the preview in YouTube. Leave **Go live** untouched for a preview-only test.
5. Try **Slides → TAKE**. Select **Stop test** in the top bar, end any active event in YouTube Studio and quit the helper with Control-C. Sending ends automatically within five minutes. YouTube controls broadcast status and archiving.

### iPhone Camera on Mac

1. Stop the Blackmagic stream, close Blackmagic Camera and quit the receiver if running. With [Apple Continuity Camera](https://support.apple.com/en-us/102546), the Mac and iPhone need the same Apple Account with two-factor authentication. Turn on Wi-Fi and Bluetooth. Lock the iPhone and mount it horizontally near the Mac with its rear cameras facing the scene.
2. Open Studio in desktop Chrome. Choose **iPhone Camera** and allow camera and microphone access if prompted. The permission step can briefly activate the default inputs. Studio releases them before connecting the devices you choose.
3. Check the camera and microphone names, then choose **Connect to Preview**. Leave the dialog open while waiting. Studio checks every two seconds and lists renamed phones alongside other cameras. If the phone stays missing, check **Settings → General → AirPlay & Continuity → Continuity Camera** on the phone. On the Mac, open **QuickTime Player → File → New Movie Recording** and check the arrow beside Record for the phone. Quit QuickTime before returning to Chrome.
4. Verify motion in Preview and watch the audio meter while speaking. Choose **TAKE → Record 10s sample**. In Program recordings, use **Review** or **Download**. Review starts muted. Video only supports normal recording without a mic.
5. Choose **iPhone Camera → Disconnect** to release the phone. Reconnecting requires a new TAKE. No receiver, QR code or window sharing is needed for this option.

### Direct Blackmagic Camera stream

1. On an Apple silicon Mac, [download the 180 Live Receiver](https://present.thedominicmontoya.com/receiver.zip), unzip it and open the executable. This development build is not notarized. Leave Terminal open. Allow incoming connections if prompted. Keep the Mac and phone on a trusted local network. RTMP and the XML transfer are unencrypted.
2. Open the [public Studio](https://present.thedominicmontoya.com/) in desktop Chrome. Select **Blackmagic Camera → Direct stream → Connect to Preview** and allow local network access. A private setup QR code appears while Studio waits for a phone. Leave this dialog open. Skip the import if you have already set up this phone.
3. Scan with the phone’s camera. Download the XML to Files. In Blackmagic Camera 3.2 or later on iPhone, use **Settings → Live Stream → Platform → Import Stream Settings**. Select the XML, choose **180 Live** and start streaming with H.264 and AAC enabled. If the key field is empty, copy the key from the phone setup page. Verify that the destination is 180 Live.
4. Check that the left Preview says **Blackmagic Camera**, the picture moves and the audio meter responds. **Stage photo** identifies the still image. If you chose **Frame first** or already had an input connected, check the crop and select **Use in Preview** to replace the input. Choose **TAKE → Record 10s sample**. Under Program recordings, choose **Review** or download the clip. Reviews start muted. Check headphone and speaker routing before unmuting a finished clip.
5. Stop the stream on the phone and press Control-C in the receiver Terminal when finished.

**Updating the receiver** — Stop streaming and press Control-C in the previous receiver. Download and unzip the latest package. Start the new copy and look for “180 Live Receiver 4 ready” in Terminal. Refresh Studio, choose **Connect to Preview**, then restart streaming with the existing preset.

**Phone connected** — The QR code disappears when the receiver accepts the phone. Leave Studio open. In Blackmagic Camera, enable **Settings → Monitor → Display Stream Status**. Check the camera view for 180 Live, a running timer and a data rate in Mbps. The receiver waits up to 60 seconds for startup. Selecting a preset alone does not confirm that video is arriving.

**LIVE shows 0.0 Mb/s** — A running stream timer confirms the phone started its session. If the rate stays at zero and Studio is still waiting, stop streaming. Note the current camera settings. Try **Settings → Record → Resolution → HD**, **Color Space → Rec. 709** and set the camera to **30 fps**. Restart streaming to 180 Live. Restore the original settings before your next recording. The original preset lists 30 fps. Receiver 4 also lists 24 fps in new XML downloads. Existing phone presets stay unchanged until you import the updated XML.

**If the phone disconnects** — Check the message after “Phone disconnected” in Terminal. A phone that reached this stage already passed the stream key check. The receiver accepts H.264 or HEVC video, subject to browser decoder support. For the widest compatibility use the 180 Live H.264 HD streaming preset and AAC audio. Open Gate is a recording resolution option. Check **Record → Codec** separately to identify RAW. If Studio reports video only, enable audio and microphone access on the phone and restart the stream before making a sample. Check the audio meter before TAKE.

The QR code refreshes while Studio waits. The saved phone preset uses the Mac’s Bonjour name where available, so DHCP changes normally need no action. If the network blocks local names, scan again, download the current IP preset and import it. Blackmagic controls preset imports. A network change during transmission can interrupt the stream. Reconnect and check Preview before TAKE.

Keep the preset and QR private. Setup links expire after ten minutes. The stream key stays on the Mac under Application Support in the 180 Live Receiver folder. Start the receiver with `-rotate-key` if the key is shared accidentally, then reimport. Avoid port forwarding. Run on a private network with peers permitted to communicate.

### Other Blackmagic input options

On a compatible Mac, use the [Blackmagic Camera app](https://apps.apple.com/us/app/blackmagic-camera/id6449580241) on both devices. The Mac version requires an M1 or later and macOS 15 or newer.

1. Connect both to one local network and allow local network access. On the phone enable **Settings → Remote Camera Control**, choose **Remote Camera**, set a password and select **Monitor Only**.
2. On the Mac set Blackmagic Camera to **Controller**. Add the phone in the camera manager and enter the password there. Open the single-camera view.
3. In desktop Chrome open **Studio → Blackmagic Camera → Mac window → Choose window**. Share only the Blackmagic Camera window. Verify motion, crop out controls and press **Use in Preview**. Press **TAKE** only to put that picture in Program.
4. Keep the window visible and avoid changing its contents. Menus or a disconnected phone warning inside that window may appear in the picture. A stopped capture track or resized source window requires reconnection. To finish, choose **Blackmagic Camera → Disconnect**.

For a wired picture, use the phone app’s **Monitor → HDMI Out → Video Feed → Clean Feed**, a compatible HDMI adapter and a USB video capture device. Choose **HDMI · USB capture** and select that exact input. See [Blackmagic’s specifications](https://www.blackmagicdesign.com/products/blackmagiccamera/techspecs). Both paths capture video only. For phone audio, use Direct stream.

## 3. Practice recovery

Practice between shows. This changes open outputs and recordings. With Camera in Program, open **Help** and choose **Camera loss**. Check Studio for the standby graphic. In Help, choose **Restore inputs**. Verify the picture in Preview before selecting **Take camera live**. Reset and Run opening keep a recovered camera off Program until you approve it.

For a disconnected browser camera, reconnect under **Studio → Inputs**. In the Mac launcher, use the **Camera** menu to reselect a disconnected device. **Restore inputs** only clears practice faults. Check that the picture moves in Preview before TAKE. If you choose **Stop Camera • Use Sample**, verify the sample and press TAKE to use it.

Try the offline guide and simulate a request to Anthony and Dominic. Choose a responder on the phone simulator and click **I’m on my way**. For an actual emergency, contact them directly.

## 4. Save a rundown and recover slides

In **180 Present**, press **Save** after editing a cue or slides. Moving or removing a cue saves immediately. Check the status beside **Backups**. Edits in an open dialog are still drafts.

- **Keep a copy** — Select **Backups → Download backup**. Store the dated JSON file privately. It contains all cues, their order, scene names and slide text, including inactive slides. It leaves out video, images, camera settings, sign-in and rehearsal progress.
- **Undo a change** — Open **Backups → Previous version**. Review the cue list and choose **Replace rundown**. Each change keeps just one earlier version.
- **Move to another device** — Open **Backups** and select the JSON file. Review its cues, then replace the rundown or choose **Add selected cue** to append one item. The pictures stay as they were until you cue content. Reselect local media in Settings.
- **If storage fails** — Download the current work immediately. Use **Retry save** after freeing space. If another tab saved changes, keep both backups and reload before combining them. Use one editing tab at a time.
- **In the Mac launcher** — Use **Copy or paste backup text**. Copy the selected text into a private plain text file. To restore, paste that text and choose **Review pasted text**. Verify this on the actual Mac before relying on it.

Browser storage is specific to a device, browser profile and site. Private browsing, clearing site data or changing the app address may leave you without the saved copy. Anyone with the same browser profile can see the slides.

**Finish** — In Studio, select **Save log** before closing. The log contains session events, not video. Save your show separately in Setup. Imported media is temporary. Keep a backup before closing.
