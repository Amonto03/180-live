// The receiver is loopback-only. Only an explicit Connect starts this request.
// Cloudflare serves the UI but never handles the key, stream or recordings.
async function connectDirect(){
 const seq=++revision
 const controller=waiting=new AbortController()
 const {signal}=controller
 const get=path=>fetch('http://127.0.0.1:18180/'+path,{signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'})
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
 let candidate,mediaURL,watchdog,context
 const video=document.createElement('video')
 video.muted=true
 video.playsInline=true
 function dispose(){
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
 start.disabled=true
 status('Looking for 180 Live Receiver on this computer…')
 let problem='Start the receiver on this Mac and allow local network access in Chrome, then try again.'
 try{
  if(!window.MediaSource||!window.AudioContext){failed('Use desktop Chrome for direct streaming.');return}
  let lastPair=''
  async function refreshPair(){
   const response=await get('pair')
   if(response.status===503){
    lastPair=''
    $('bmPhone').hidden=true
    $('bmQR').width=1
    status('Receiver connected · Waiting for private Wi-Fi or Ethernet…')
    return
   }
   if(!response.ok)throw Error()
   const {pair}=await response.json()
   if(signal.aborted)return
   if(!/^http:\/\/(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)[\d.]+:18181\/[a-f0-9]{32}$/.test(pair))throw Error()
   if(pair!==lastPair){drawPairQR($('bmQR'),pair);lastPair=pair}
   $('bmPhone').hidden=false
   $('bmGuide').hidden=true
   status('Receiver ready · Waiting for Blackmagic Camera video and audio…')
  }
  await refreshPair()
  if(signal.aborted)return
  let feed,polls=0
  while(!signal.aborted){
   if(++polls%4===0)await refreshPair()
   feed=await get('stream')
   if(feed.status===503)await refreshPair()
   else if(feed.status!==204)break
   await delay(1000)
  }
  if(signal.aborted)return
  if(feed.status===409)problem='Another tab is using the receiver. Disconnect that tab first.'
  if(feed.status===415)problem='Choose H.264 video and enable AAC audio in Blackmagic Camera.'
  if(!feed.ok)throw Error()
  const mime=feed.headers.get('Content-Type')
  problem='Could not decode this stream. Use Chrome with H.264 and AAC, 1080p or 720p at 30 fps.'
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
  let last=performance.now(),clock=-1
  watchdog=setInterval(()=>{
   const now=performance.now()
   if(video.currentTime!==clock){last=now;clock=video.currentTime}
   if(now-last>6500)lost('Stream stalled. Check the phone and reconnect.')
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
    if(buffer.buffered.length){
     const edge=buffer.buffered.end(buffer.buffered.length-1)
     if(edge-video.currentTime>2)video.currentTime=Math.max(0,edge-.65)
    }
   }
  }
  pump().catch(()=>lost())
  await video.play()
  if(signal.aborted)return
  // Route the phone's decoded AAC to the meter and recorder only. No speakers.
  context=new AudioContext()
  const node=context.createMediaElementSource(video)
  const analyser=context.createAnalyser()
  const destination=context.createMediaStreamDestination()
  node.connect(analyser)
  analyser.connect(destination)
  const audio={direct:true,stream:destination.stream,node,context,analyser,samples:new Float32Array(analyser.fftSize)}
  candidate=staged={video,blackmagic:'Direct',direct:audio,dispose}
  waiting=null
  $('bmZoom').value=1
  $('bmPan').value=$('bmTilt').value=.5
  status('Direct · '+video.videoWidth+'×'+video.videoHeight+' · AAC audio · Check the meter after applying.')
  controls()
  paint()
 }catch{
  if(!signal.aborted)lost(problem)
 }
}
