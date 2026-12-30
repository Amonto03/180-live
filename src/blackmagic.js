// Direct RTMP, monitor window or named HDMI capture. Never open a default webcam.
const monitorCrops=new WeakMap()
let lastBlackmagic=false
;(()=>{
 const dialog=$('bm'), start=$('bmStart'), select=$('bmDevice')
 const status=message=>txt('bmStatus',message)
 let direct=true, quick=false, waiting=null, wired=false, staged=null, revision=0, listRevision=0, frame
 function discard(){
  revision++
  waiting?.abort()
  waiting=null
  $('bmQR').width=1
  $('bmPhone').hidden=$('bmProgress').hidden=$('bmReceiverVersion').hidden=true
  $('bmGuide').hidden=false
  cancelAnimationFrame(frame)
  const old=staged
  staged=null
  if(old){
   old.dispose?.()
   stopTracks(old.stream)
   old.video.srcObject=null
  }
  $('bmPreview').getContext('2d').clearRect(0,0,960,540)
 }
 // Direct Preview can replace an idle sample or lost camera only.
 function canPreview(){
  return !inputs.video&&!inputs.audio&&!audioPending&&!recording.active&&!nativeSelected&&
   (source==='sample'||source==='lost')&&!cameraDrill()&&location.origin==='https://present.thedominicmontoya.com'
 }
 function controls(){
  const checking=!!staged
  $('bmCheck').hidden=$('bmBack').hidden=$('bmUse').hidden=!checking
  $('bmSetup').hidden=start.hidden=checking
  $('bmStop').hidden=checking||!inputs.video?.blackmagic
  $('bmConnect').hidden=!direct
  $('bmMac').hidden=wired||direct
  $('bmDirect').setAttribute('aria-pressed',String(direct))
  txt('bmMode',direct?'H.264 + AAC · Local':'Video only · Local')
  txt('bmPicture',direct&&staged?.silent?'No AAC audio. This preview uses video only. Your existing audio selection stays unchanged.':direct?'Check the moving picture. Use in Preview replaces both camera and audio inputs. Speaker monitoring stays off.':'Check the 16:9 crop. Keep the source window on the same view and size.')
  $('bmHdmi').hidden=!wired
  $('bmWifi').setAttribute('aria-pressed',String(!wired&&!direct))
  $('bmWired').setAttribute('aria-pressed',String(wired))
  quick=direct&&canPreview()
  $('bmFrame').hidden=!quick||checking||!!waiting
  $('bmGuide').hidden=!!inputs.video?.direct
  txt('bmHow',quick?'Leave the receiver running on your Mac. Start streaming to 180 Live on your phone. Connect to Preview shows the picture and connects available phone audio. Choose Frame first to crop. Only TAKE sends the camera to Program.':'Start streaming to 180 Live on your phone. Connect the receiver, check the picture, then choose Use in Preview to replace your input.')
  start.textContent=direct?(quick?'Connect to Preview':'Connect receiver'):wired?'Check capture':'Choose window'
  start.disabled=nativeSelected||(direct?!!inputs.video?.direct||recording.active||!!waiting:wired?!select.value:!devices?.getDisplayMedia)
 }
 async function listCapture(){
  const seq=++listRevision
  const previous=select.value
  select.replaceChildren(new Option('Select a capture device',''))
  controls()
  let list=[]
  try{list=await devices?.enumerateDevices()||[]}catch{}
  if(seq!==listRevision||!dialog.open||!wired||staged)return
  for(const d of list){
   if(d.kind==='videoinput'&&d.deviceId&&d.deviceId!=='default'&&d.label)
    select.add(new Option(d.label,d.deviceId))
  }
  if(select.options.length<2)status('No named devices. Check the USB connection and site camera permission.')
  else{
   select.value=previous
   status('Select the USB capture input that carries the phone picture.')
  }
  controls()
 }
 function setup(useWire,useDirect=false){
  discard()
  direct=useDirect
  wired=useWire
  $('bmRefresh').disabled=false
  controls()
  status('')
  if(nativeSelected)status('Stop the Mac camera from its Camera menu first.')
  else if(direct){
   if(inputs.video?.direct)status(inputs.audio?.direct?'Receiving video and audio. Stop the stream in the phone app when finished.':'Direct video connected. No phone audio is selected.')
   else if(recording.active)status('Finish the recording before changing the audio source.')
   else if(location.origin!=='https://present.thedominicmontoya.com'){
    start.disabled=true
    status('For direct streaming, open present.thedominicmontoya.com in desktop Chrome.')
   }
  }
  else if(wired)listCapture()
  else if(!devices?.getDisplayMedia)status('Open Studio in desktop Chrome for window sharing, or use HDMI capture.')
  else if(inputs.video?.blackmagic)status('Connected. Disconnect here or choose a replacement window.')
 }
 function paint(){
  if(!staged)return
  const video=staged.video
  monitorCrops.set(video,{zoom:+$('bmZoom').value,pan:+$('bmPan').value,tilt:+$('bmTilt').value})
  drawImage($('bmPreview').getContext('2d'),video)
  frame=requestAnimationFrame(paint)
 }
 function failed(message){
  discard()
  controls()
  $('bmRefresh').disabled=false
  status(message)
 }
 /*__DIRECT__*/
 async function acquire(){
  if(start.disabled||staged)return
  if(direct)return connectDirect(quick&&canPreview())
  const seq=++revision, device=select.value, hdmi=wired
  start.disabled=$('bmRefresh').disabled=true
  status('Waiting for the picture…')
  let stream
  try{
   stream=hdmi?await devices.getUserMedia({
    audio:false,video:{deviceId:{exact:device},width:{ideal:1920},height:{ideal:1080}}
   }):await devices.getDisplayMedia({
    audio:false,video:{displaySurface:'window',frameRate:{ideal:30,max:60}},
    selfBrowserSurface:'exclude',monitorTypeSurfaces:'exclude',surfaceSwitching:'exclude'
   })
   if(seq!==revision){stopTracks(stream);return}
   const track=stream.getVideoTracks()[0]
   if(!track||stream.getTracks().length!==1||(!hdmi&&track.getSettings().displaySurface!=='window')){
    stopTracks(stream)
    failed('Select only the Blackmagic Camera window in desktop Chrome. Tabs and entire screens are blocked.')
    return
   }
   const video=document.createElement('video')
   const candidate={stream,video,blackmagic:hdmi?'HDMI':'Window'}
   staged=candidate
   const lost=()=>{
    if(staged===candidate)failed('The picture stopped. Reconnect and try again.')
    if(inputs.video===candidate){
     cameraOff(true)
     if(dialog.open&&!staged){controls();status('Signal lost. Reconnect to check the picture again.')}
    }
   }
   track.onended=track.onmute=video.onerror=lost
   video.muted=true
   video.playsInline=true
   video.srcObject=stream
   let timer
   try{
    await Promise.race([video.play(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error()),10000)})])
   }finally{clearTimeout(timer)}
   if(staged!==candidate)return
   if(track.readyState!=='live'||track.muted||!video.videoWidth)throw Error()
   $('bmZoom').value=1
   $('bmPan').value=$('bmTilt').value=.5
   status((hdmi?'HDMI':'Window')+' · '+video.videoWidth+'×'+video.videoHeight+
    ' · Applying replaces the camera. If it is in Program, Program will switch to Standby.')
   controls()
   paint()
  }catch(error){
   stopTracks(stream)
   if(seq!==revision)return
   failed(!hdmi&&error.name==='NotAllowedError'?
    'Window sharing canceled or blocked. Check macOS Privacy & Security → Screen & System Audio Recording for your browser.':inputError(error))
  }
 }
 async function use(){
  const next=staged
  if(!next||nativeSelected||!next.video.videoWidth||(!next.direct&&next.stream.getVideoTracks()[0].readyState!=='live'))return
  if(next.direct&&!next.silent){
   if(recording.active||audioPending){status('Finish recording or connecting audio first.');return}
   try{await next.direct.context.resume()}catch{return failed('Could not start audio. Reconnect the receiver.')}
   if(staged!==next||!dialog.open||nativeSelected)return
  }
  const video=next.video,w=video.videoWidth,h=video.videoHeight
  // Read the latest slider positions even if Apply lands between animation frames.
  cancelAnimationFrame(frame)
  paint()
  staged=null
  discard()
  releaseInput('video')
  if(next.direct&&!next.silent){
   releaseInput('audio')
   inputs.audio=next.direct
   video.muted=false
   txt('audioInfo','Blackmagic Camera · AAC connected. Recording input only.')
  }
  inputs.video=next
  browserLost=false
  blockCamera()
  source='connected'
  camera=video
  if(next.blackmagic==='Window'){
   video.onresize=()=>{
    if(inputs.video===next&&(video.videoWidth!==w||video.videoHeight!==h))cameraOff(true)
   }
  }
  $('stopVideo').disabled=false
  $('blackmagic').setAttribute('aria-pressed','true')
  txt('cameraStatus','Blackmagic · '+next.blackmagic+' · '+w+'×'+h+(next.silent?' · No phone audio':''))
  txt('videoInfo','Blackmagic Camera connected. Verify Preview before TAKE.')
  if(next.silent)toast('Phone video only. Enable AAC audio on the phone and restart its stream.')
  previewCamera()
  refresh()
  dialog.close()
 }
 click('blackmagic',()=>{dialog.showModal();setup(false,true)})
 click('bmClose',()=>dialog.close())
 click('bmDirect',()=>setup(false,true))
 click('bmWifi',()=>setup(false))
 click('bmWired',()=>setup(true))
 click('bmRefresh',listCapture)
 select.onchange=controls
 click('bmFrame',()=>{if(!start.disabled&&direct&&!staged)connectDirect(false)})
 click('bmStart',acquire)
 click('bmUse',use)
 click('bmStop',()=>{cameraOff();dialog.close()})
 click('bmBack',()=>setup(wired,direct))
 dialog.addEventListener('close',discard)
 window.addEventListener('pagehide',discard)
})()
