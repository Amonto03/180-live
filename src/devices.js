// Permission is requested only after an operator selects an input. Never route to speakers.
const devices = navigator.mediaDevices
const inputs = {video:null, audio:null}
const generation = {video:0, audio:0}
const getAudioStream = () => inputs.audio?.stream || null
const stopTracks = stream => stream?.getTracks().forEach(t=>t.stop())
let audioPending = false
let browserLost = false
let lastIPhone = false
let nativeSelected = false

async function deviceList(){
 let list=[]
 try { list=await devices?.enumerateDevices() || [] } catch {}
 for(const kind of ['video','audio']){
  const select=$(kind+'Device'), prior=select.value
  const options=[new Option(kind==='video'?'Default camera':'Default audio input','')]
  for(const device of list){
   if(device.kind!==kind+'input'||!device.deviceId||device.deviceId==='default')continue
   options.push(new Option(device.label||'Input '+options.length,device.deviceId))
  }
  select.replaceChildren(...options)
  if(options.some(o=>o.value===prior))select.value=prior
 }
}
function releaseInput(kind){
 generation[kind]++
 const input=inputs[kind]
 inputs[kind]=null
 if(kind==='video'){
  lastIPhone=!!input?.iphone
  $('iphone').setAttribute('aria-pressed','false')
  if(input?.phoneAudio&&inputs.audio===input.phoneAudio)audioOff()
  lastBlackmagic=!!input?.blackmagic
  $('blackmagic').setAttribute('aria-pressed','false')
 }
 if(kind==='video'&&input?.direct){
  if(inputs.audio===input.direct)audioOff()
  input.dispose()
 }
 stopTracks(input?.stream)
 input?.context?.close().catch(()=>{})
 if(input?.video){input.video.pause();input.video.srcObject=null}
 $(kind==='video'?'stopVideo':'stopAudio').disabled=true
}
function cameraOff(lost=false){
 releaseInput('video')
 $('connectVideo').disabled=false
 browserLost=lost
 camera=null
 source=lost?'lost':'sample'
 blockCamera()
 txt('cameraStatus',lost?'Camera lost':'Stage photo')
 txt('videoInfo',lost?'Signal lost. Reconnect and verify Preview before TAKE.':'Stage photo selected. Verify Preview before TAKE.')
 if(lost)$('stopVideo').disabled=false
 if(!lost)previewCamera()
 log(lost?'Camera signal lost':'Camera disconnected by operator')
}
function audioOff(lost=false){
 if(recording.active && inputs.audio) recording.stop('Audio disconnected')
 audioPending=false
 releaseInput('audio')
 txt('audioInfo',lost?'Signal lost. Check the device and reconnect.':'Audio input off.')
 if(lost){log('Audio input disconnected');toast('Audio lost. Check Inputs before recording again.')}
}
function inputError(error){
 return ({NotAllowedError:'Permission denied. Check site permissions.',NotFoundError:'Device not found. Refresh devices.',OverconstrainedError:'Selected input unavailable.',NotReadableError:'Cannot open device. Check other apps.'})[error.name]||'No usable signal. Check the source and try again.'
}
async function connectInput(kind){
 const visual=kind==='video', button=$(visual?'connectVideo':'connectAudio')
 if(!devices?.getUserMedia){txt(kind+'Info','Use a supported browser over HTTPS.');return}
 if(visual && nativeSelected){txt('videoInfo','Stop the Mac camera first using the Camera menu.');return}
 if(!visual && recording.active)return
 const deviceId=$(kind+'Device').value
 const constraints=visual?{width:{ideal:1920},height:{ideal:1080}}:{echoCancellation:false,autoGainControl:false,noiseSuppression:false}
 if(deviceId)constraints.deviceId={exact:deviceId}
 if(visual){
  releaseInput('video')
  source='waiting';browserLost=false;camera=null
  blockCamera()
  txt('cameraStatus','Connecting…')
 }else {releaseInput('audio');audioPending=true}
 const id=generation[kind]
 button.disabled=true
 $(visual?'stopVideo':'stopAudio').disabled=false
 txt(kind+'Info','Waiting for the device…')
 let stream, context, video
 try{
  if(!visual){
   context=new AudioContext()
   await context.resume()
   if(id!==generation.audio)throw Error()
  }
  stream=await devices.getUserMedia({[kind]:constraints})
  if(id!==generation[kind]||(!visual&&recording.active))throw Error()
  const track=stream.getTracks()[0]
  const lost=()=>{
   if(inputs[kind]?.stream!==stream)return
   if(visual)cameraOff(true)
   else audioOff(true)
  }
  track.onended=track.onmute=lost
  if(visual){
   video=document.createElement('video')
   video.muted=true;video.playsInline=true;video.srcObject=stream
   inputs.video={stream,video}
   const timeout=new Promise((_,reject)=>setTimeout(()=>reject(Error()),10000))
   await Promise.race([video.play(),timeout])
   if(id!==generation.video||!video.videoWidth||track.readyState!=='live'||track.muted)throw Error()
   source='connected';camera=video
   txt('cameraStatus','Camera · '+video.videoWidth+'×'+video.videoHeight)
   txt('videoInfo',(track.label||'Camera')+' connected. Verify Preview before TAKE.')
   previewCamera()
   refresh()
  }else{
   if(track.readyState!=='live'||track.muted)throw Error()
   const analyser=context.createAnalyser()
   analyser.fftSize=2048
   const node=context.createMediaStreamSource(stream)
   node.connect(analyser)
   inputs.audio={stream,context,node,analyser,samples:new Float32Array(analyser.fftSize)}
   txt('audioInfo',(track.label||'Audio input')+' connected. Recording input only. Monitoring off.')
  }
  log(visual?'Camera connected':'Audio connected')
  deviceList()
 }catch(error){
  stopTracks(stream)
  if(context)context.close().catch(()=>{})
  if(id!==generation[kind])return
  if(visual)cameraOff(true)
  else audioOff()
  txt(kind+'Info',inputError(error))
 }finally{
  if(!visual&&id===generation.audio)audioPending=false
  if(id===generation[kind])button.disabled=false
 }
}
function meter(){
 const audio=inputs.audio
 $('connectAudio').disabled=recording.active || audioPending
 $('audioDevice').disabled=recording.active
 $('stopAudio').disabled=recording.active || (!audio&&!audioPending)
 let db=-Infinity
 if(audio){
  audio.analyser.getFloatTimeDomainData(audio.samples)
  let peak=0
  for(const v of audio.samples)peak=Math.max(peak,Math.abs(v))
  db=20*Math.log10(peak)
 }
 $('level').style.width=Math.min(100,Math.max(0,-db/60*100))+'%'
 txt('audioStatus',failed.has('audio')?'Drill · audio fault':!audio?'No input':db<-60?'Below −60 dB':Math.round(db)+' dBFS')
}
click('inputs',()=>{$('devices').showModal();deviceList()})
click('closeInputs',()=>$('devices').close())
click('refreshDevices',deviceList)
click('connectVideo',()=>connectInput('video'))
click('connectAudio',()=>connectInput('audio'))
click('stopVideo',()=>cameraOff())
click('stopAudio',()=>audioOff())
devices?.addEventListener?.('devicechange',()=>{if($('devices').open)deviceList()})

// Each destination has its own clean 16:9 canvas. No device or network routing.
const outputs=new Map()
function openOutput(mode){
 if(!['room','program'].includes(mode))return
 const previous=outputs.get(mode)
 if(previous&&!previous.win.closed){previous.win.focus();return}
 const win=window.open('','_blank','popup,width=960,height=540')
 if(!win){toast('Allow pop-ups for this site to open an output.');return}
 win.opener=null
 const doc=win.document
 doc.title='180 · '+(mode==='room'?'Room':'Program')
 doc.body.style.cssText='margin:0;background:black;display:grid;place-items:center;height:100vh;overflow:hidden'
 const canvas=doc.createElement('canvas')
 canvas.width=1280;canvas.height=720
 canvas.style.cssText='width:min(100vw,177.77778vh);height:auto;display:block'
 doc.body.append(canvas)
 canvas.ondblclick=async()=>{
  try{
   if(doc.fullscreenElement)await doc.exitFullscreen()
   else await doc.documentElement.requestFullscreen()
  }catch{toast('Use the output window’s full screen menu.')}
 }
 outputs.set(mode,{win,canvas})
 $(mode+'Out').setAttribute('aria-pressed','true')
 draw(canvas,mode)
 log(doc.title+' window opened')
 toast('Move the window to the display and double-click for full screen.')
}
function drawOutputs(){
 for(const [mode,{win,canvas}] of outputs){
  try{
   if(!win.closed&&win.document===canvas.ownerDocument){draw(canvas,mode);continue}
  }catch{}
  outputs.delete(mode)
  $(mode+'Out').setAttribute('aria-pressed','false')
  log(mode+' window closed')
 }
}
click('roomOut',()=>openOutput('room'))
click('programOut',()=>openOutput('program'))
window.addEventListener('pagehide',()=>{
 for(const {win} of outputs.values())win.close()
 outputs.clear()
 if(inputs.video)cameraOff(true)
 releaseInput('audio')
})
