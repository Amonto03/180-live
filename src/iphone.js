// Continuity Camera appears as named macOS inputs. No RTMP, LAN access or
// receiver. Never substitute a default camera for a missing phone.
;(()=>{
 const dialog=$('iphoneDialog'), videoList=$('iphoneVideo'), audioList=$('iphoneAudio')
 const connect=$('iphoneConnect'), grant=$('iphoneGrant'), disconnect=$('iphoneDisconnect')
 const note=s=>txt('iphoneNote',s)
 const isPhone=d=>/iphone|continuity camera/i.test(d.label)&&!/desk view/i.test(d.label)
 let revision=0,busy=false,cancelPending
 function lock(){
  return nativeSelected||recording.active||audioPending||source==='waiting'
 }
 function controls(){
  connect.disabled=busy||lock()||!videoList.value||!audioList.value
  grant.disabled=$('iphoneRefresh').disabled=busy||lock()
  disconnect.hidden=!inputs.video?.iphone
  disconnect.disabled=busy||recording.active
  videoList.disabled=audioList.disabled=busy
 }
 function fill(select,items,kind){
  const old=select.value
  const named=items.filter(d=>d.kind===kind+'input'&&d.deviceId&&d.deviceId!=='default'&&d.label)
  const matches=named.filter(isPhone)
  select.replaceChildren(new Option(kind==='video'?'Choose iPhone Camera':'Choose microphone',''))
  for(const d of matches)select.add(new Option(d.label,d.deviceId))
  if(kind==='video'){
   // A renamed phone can appear as e.g. “Booth Camera”. Offer an
   // explicit choice without ever auto-selecting a nonmatching camera.
   const other=document.createElement('optgroup')
   other.label='Other names (renamed iPhone)'
   for(const d of named)if(!isPhone(d)&&!/built.in|facetime|desk view/i.test(d.label))other.append(new Option(d.label,d.deviceId))
   if(other.children.length)select.append(other)
  }
  if(kind==='audio'){
   for(const d of named)if(!isPhone(d))select.add(new Option(d.label,d.deviceId))
   select.add(new Option('Video only','silent'))
  }
  if([...select.options].some(o=>old&&o.value===old))select.value=old
  else if(matches.length===1)select.value=matches[0].deviceId
 }
 async function scan(){
  if(busy||!dialog.open)return
  const id=++revision
  controls()
  if(lock()){
   note(nativeSelected?'Stop the Mac camera from its Camera menu first.':'Finish the current recording or device connection first.')
   return
  }
  if(!devices?.getUserMedia){note('Open Studio in Chrome on your Mac and allow camera access.');return}
  let all
  try{all=await devices.enumerateDevices()}catch{all=[]}
  if(id!==revision||!dialog.open)return
  fill(videoList,all,'video')
  fill(audioList,all,'audio')
  const hidden=kind=>!all.some(d=>d.kind===kind+'input'&&d.label&&d.deviceId)
  grant.hidden=!hidden('video')&&!hidden('audio')
  $('iphoneChoices').hidden=hidden('video')&&!videoList.value
  if(inputs.video?.iphone)note('iPhone connected. To use another device, choose it below.')
  else if(!grant.hidden)note('Allow Chrome to list devices. This briefly activates the default inputs, then releases them. Nothing is recorded.')
  else if(!videoList.value)note(videoList.options.length>1?'Choose your iPhone below.':'No iPhone camera detected. Try a USB cable, then Refresh.')
  else note(audioList.value?'Ready for Preview. Check the selected devices below.':'Choose a microphone or select Video only.')
  controls()
 }
 grant.onclick=async()=>{
  if(busy||lock())return
  busy=true
  const id=++revision
  controls()
  note('Waiting for Chrome permission…')
  let stream,problem
  try{
   stream=await devices.getUserMedia({video:true,audio:true})
  }catch(e){problem=inputError(e)}
  finally{stopTracks(stream)}
  if(id!==revision||!dialog.open)return
  busy=false
  await scan()
  if(problem&&dialog.open&&!busy)note(problem+' Check camera and microphone permissions in Chrome.')
 }
 connect.onclick=async()=>{
  if(connect.disabled||lock()||busy)return
  const cameraID=videoList.value,micID=audioList.value
  const sound=micID!=='silent'
  if(!cameraID||!micID)return
  const namedPhone=isPhone(videoList.selectedOptions[0])
  const id=++revision
  busy=true
  controls()
  note('Waiting for the iPhone picture…')
  let stream,ctx,timer,adopted=false
  const video=document.createElement('video')
  video.muted=true
  video.playsInline=true
  const cancel=()=>{
   clearTimeout(timer)
   if(adopted)return
   stopTracks(stream)
   video.pause()
   video.srcObject=null
   if(ctx&&ctx.state!=='closed')ctx.close().catch(()=>{})
  }
  cancelPending=cancel
  try{
   if(sound){
    ctx=new AudioContext()
    await ctx.resume()
   }
   if(id!==revision||!dialog.open)return
   stream=await devices.getUserMedia({
    video:{deviceId:{exact:cameraID},width:{ideal:1920},height:{ideal:1080}},
    audio:sound?{deviceId:{exact:micID},echoCancellation:false,autoGainControl:false,noiseSuppression:false}:false
   })
   if(id!==revision||!dialog.open)return
   const cam=stream.getVideoTracks()[0],mic=stream.getAudioTracks()[0]
   if(!cam||cam.getSettings().deviceId!==cameraID||(sound&&(!mic||mic.getSettings().deviceId!==micID)))throw Error()
   const picture=new MediaStream([cam])
   video.srcObject=picture
   await Promise.race([video.play(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error()),12000)})])
   if(id!==revision||!dialog.open)return
   if(!video.videoWidth||lock()||stream.getTracks().some(t=>t.readyState!=='live'||t.muted))throw Error()
   let audio=null
   if(sound){
    const feed=new MediaStream([mic]),analyser=ctx.createAnalyser(),node=ctx.createMediaStreamSource(feed)
    node.connect(analyser)
    audio={stream:feed,context:ctx,node,analyser,samples:new Float32Array(analyser.fftSize)}
   }
   const next={video,stream:picture,iphone:true,phoneAudio:audio,previewLabel:namedPhone?'iPhone Camera':'Selected camera'}
   cam.onended=cam.onmute=video.onerror=()=>{if(inputs.video===next)cameraOff(true)}
   if(mic)mic.onended=mic.onmute=()=>{if(inputs.audio===audio)audioOff(true)}
   // Hold existing inputs until the replacement is playable. Only the
   // operator's next TAKE may put this new picture in Program.
   releaseInput('video')
   releaseInput('audio')
   blockCamera()
   inputs.video=next
   inputs.audio=audio
   adopted=true
   camera=video
   source='connected'
   browserLost=false
   $('iphone').setAttribute('aria-pressed','true')
   $('stopVideo').disabled=false
   txt('cameraStatus',(namedPhone?'iPhone':'Camera')+' · '+video.videoWidth+'×'+video.videoHeight+(sound?'':' · Video only'))
   txt('videoInfo',next.previewLabel+' connected. Check Preview before TAKE.')
   txt('audioInfo',mic?mic.label+' connected. Recording input only.':'No microphone selected.')
   previewCamera()
   dialog.close()
  }catch(e){
   if(id===revision&&dialog.open)note(inputError(e)+' Make sure the iPhone is locked and available. Try Refresh.')
  }finally{
   cancel()
   if(id===revision){busy=false;cancelPending=null;controls()}
  }
 }
 videoList.onchange=audioList.onchange=controls
 click('iphone',()=>{
  dialog.showModal()
  videoList.replaceChildren()
  audioList.replaceChildren()
  $('iphoneChoices').hidden=grant.hidden=true
  note('Looking for your iPhone…')
  scan()
 })
 click('iphoneRefresh',scan)
 click('iphoneClose',()=>dialog.close())
 click('iphoneDisconnect',()=>{if(inputs.video?.iphone&&!recording.active){cameraOff();dialog.close()}})
 function discard(){
  revision++
  busy=false
  cancelPending?.()
  cancelPending=null
 }
 dialog.addEventListener('close',discard)
 window.addEventListener('pagehide',discard)
 devices?.addEventListener?.('devicechange',scan)
})()
