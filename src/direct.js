// The receiver is loopback-only. Only an explicit Connect starts this request.
// Cloudflare serves the UI but never handles the key, stream or recordings.
async function connectDirect(toPreview){
 const seq=++revision
 const controller=new AbortController()
 waiting={abort:dispose}
 const {signal}=controller
 const get=path=>fetch('http://127.0.0.1:18180/'+path,{signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'})
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
 let candidate,mediaURL,watchdog,context
 const video=document.createElement('video')
 video.muted=true
 video.playsInline=true
 function dispose(){
  if(signal.aborted)return
  controller.abort()
  clearInterval(watchdog)
  video.pause()
  video.removeAttribute('src')
  if(mediaURL)URL.revokeObjectURL(mediaURL)
  if(context&&context.state!=='closed')context.close().catch(()=>{})
  stopTracks(candidate?.direct.stream)
 }
 const lost=(message='Stream ended. Restart the phone stream and connect again.')=>{
  if(signal.aborted)return
  if(candidate&&inputs.video===candidate){
   cameraOff(true)
   toast(message)
  }else{
   dispose()
   if(seq===revision)failed(message)
  }
 }
 $('bmFrame').hidden=true
 start.disabled=true
 start.textContent='Connecting…'
 status('Looking for 180 Live Receiver on this computer…')
 let problem='Chrome cannot reach this Mac’s receiver. Check that the receiver is open, then open the site controls beside the address, allow Local network access and reconnect.'
 try{
  if(!window.MediaSource||!window.AudioContext){failed('Use desktop Chrome for direct streaming.');return}
  let lastPair='', issue=''
  const waitingSince=performance.now()
  async function refreshPair(){
   const response=await get('pair')
   if(signal.aborted)return
   if(response.status===503){
    lastPair=''
    $('bmPhone').hidden=$('bmProgress').hidden=$('bmReceiverVersion').hidden=true
    $('bmQR').width=1
    status('Receiver connected · Waiting for private Wi-Fi or Ethernet…')
    return
   }
   if(!response.ok)throw Error()
   const {pair,state,version,phase}=await response.json()
   if(signal.aborted)return
   if(!/^http:\/\/(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)[\d.]+:18181\/[a-f0-9]{32}$/.test(pair))throw Error()
   const accepted=phase==='accepted'||phase==='streaming'||state==='Phone accepted · Reading stream settings'||state==='Phone streaming'
   $('bmGuide').hidden=true
   $('bmReceiverVersion').hidden=Number(version)>=5
   $('bmPhone').hidden=accepted
   $('bmProgress').hidden=!accepted
   if(accepted){
    issue=''
    status('Receiver '+(version||'')+' · Phone connected · '+state)
    return
   }
   if(pair!==lastPair){drawPairQR($('bmQR'),pair);lastPair=pair}
   const prompt=performance.now()-waitingSince>10000?
    'No phone stream yet. Check the 180 Live destination, stream key and Local Network permission for Blackmagic Camera.':
    'Waiting for the phone…'
   status('Mac connected · '+(version?'Receiver '+version+' · ':'')+(issue||(state&&state!=='Waiting for the phone'?state:prompt)))
  }
  await refreshPair()
  if(signal.aborted)return
  let feed
  while(!signal.aborted){
   feed=await get('stream')
   if(signal.aborted)return
   if(feed.status===503)issue=''
   else if(feed.status===415){
    issue=(await feed.text()).trim().slice(0,200)+' Listening for a new stream…'
    if(signal.aborted)return
   }else if(feed.status!==204)break
   await delay(800)
   if(!signal.aborted)await refreshPair()
  }
  if(signal.aborted)return
  if(feed.status===409)problem='Another tab is using the receiver. Disconnect that tab first.'
  if(!feed.ok)throw Error()
  $('bmPhone').hidden=$('bmProgress').hidden=true
  const mime=feed.headers.get('Content-Type')
  const silent=!mime?.includes('mp4a')
  const codec=mime?.includes('hvc1')?'HEVC':'H.264'
  problem=codec==='HEVC'?'This browser could not decode HEVC. Switch the phone’s streaming preset to H.264 HD.':'Could not decode this stream. Use Chrome with H.264 and AAC, 1080p or 720p at 30 fps.'
  if(!MediaSource.isTypeSupported(mime))throw Error()
  const media=new MediaSource()
  const opened=new Promise(resolve=>media.addEventListener('sourceopen',resolve,{once:true}))
  video.src=mediaURL=URL.createObjectURL(media)
  video.onerror=()=>lost(problem)
  await opened
  if(signal.aborted)return
  const buffer=media.addSourceBuffer(mime)
  buffer.onerror=()=>lost(problem)
  const reader=feed.body.getReader()
  let last=performance.now(),clock=-1,hasFrames=false
  watchdog=setInterval(()=>{
   const now=performance.now()
   if(video.currentTime!==clock&&video.readyState>=2){last=now;clock=video.currentTime}
   if(now-last>(candidate?6500:15000))lost(hasFrames?'Playback stalled. Reconnect with an HD H.264 live stream.':'No playable video arrived. Leave Studio open and restart streaming to 180 Live on the phone.')
  },500)
  const ready=()=>new Promise(resolve=>buffer.addEventListener('updateend',resolve,{once:true}))
  status('Phone connected · Waiting for a video keyframe…')
  const pump=async()=>{
   while(!signal.aborted){
    const {done,value}=await reader.read()
    if(done){lost();return}
    if(video.currentTime>16&&buffer.buffered.length&&buffer.buffered.start(0)<video.currentTime-14){
     buffer.remove(0,video.currentTime-8)
     await ready()
    }
    buffer.appendBuffer(value)
    await ready()
    if(signal.aborted)return
    if(buffer.buffered.length){
     if(!hasFrames){hasFrames=true;if(!candidate)status('Receiving '+codec+' · Starting playback…')}
     const edge=buffer.buffered.end(buffer.buffered.length-1)
     if(video.currentTime<buffer.buffered.start(0))video.currentTime=buffer.buffered.start(0)
     if(edge-video.currentTime>2)video.currentTime=Math.max(0,edge-.65)
    }
   }
  }
  pump().catch(()=>lost())
  await video.play()
  if(signal.aborted)return
  // Route the phone's decoded AAC to the meter and recorder only. No speakers.
  let audio=null
  if(!silent){
   context=new AudioContext()
   const node=context.createMediaElementSource(video)
   const analyser=context.createAnalyser()
   const destination=context.createMediaStreamDestination()
   node.connect(analyser)
   analyser.connect(destination)
   audio={direct:true,stream:destination.stream,node,context,analyser,samples:new Float32Array(analyser.fftSize)}
  }
  candidate=staged={video,blackmagic:'Direct',silent,direct:audio||true,dispose}
  waiting=null
  $('bmZoom').value=1
  $('bmPan').value=$('bmTilt').value=.5
  status(codec+' · '+video.videoWidth+'×'+video.videoHeight+(silent?' · No AAC audio. Enable audio in Blackmagic Camera and restart streaming.':' · AAC audio · Check the meter after applying.'))
  controls()
  paint()
  // The operator explicitly chose Preview. Leave any intervening source
  // change for manual review and never send this feed to Program here.
  if(toPreview&&canPreview()&&dialog.open)await use()
 }catch{
  if(!signal.aborted)lost(problem)
 }
}
