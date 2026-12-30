// Public Studio only. The offline build has no encoder or socket.
if(location.origin==='https://present.thedominicmontoya.com')youtube=(()=>{
 const dialog=$('ytDialog'),key=$('ytKey'),confirmTest=$('ytConfirm'),silent=$('ytSilent')
 const video={codec:'avc1.42E01F',avc:{format:'annexb'},width:1280,height:720,framerate:25,bitrate:4000000,latencyMode:'realtime'}
 const audio={codec:'mp4a.40.2',sampleRate:48000,numberOfChannels:2,bitrate:128000}
 // One encoded 1024-sample stereo AAC-LC silence frame at 48 kHz.
 const quiet=new Uint8Array([0x21,0x10,0x04,0x60,0x8c,0x1c])
 const mic=()=>getAudioStream()?.getAudioTracks()[0]
 const notice=s=>{txt('ytNotice',s);$('ytNotice').hidden=!s}
 let session=null,prepared=null,revision=0
 function clear(){
  key.value=''
  confirmTest.checked=silent.checked=false
  prepared=null
  revision++
 }
 const safe=()=>['idle','manual'].includes(phase)&&$('rate').value==='1'&&!failed.size
 function check(){
  const valid=/^[a-zA-Z0-9_-]{12,128}$/.test(key.value.trim())
  $('ytStart').disabled=!prepared||!!session||!valid||!confirmTest.checked||(prepared.fallback&&!silent.checked)
  if(prepared)txt('ytIssue',key.value&&!valid?'Paste only the stream key, without the server address.':'')
 }
 $('ytOpen').hidden=false
 click('ytOpen',async()=>{
  if(session||dialog.open)return
  clear()
  const id=revision,track=mic()
  notice('')
  $('ytFallback').hidden=true
  txt('ytSource','Program · '+label(program,shot)+' / '+(track?'Audio · '+(track.label||'Selected input'):'Silent · Connect a microphone in Inputs first for sound.'))
  txt('ytIssue','Checking encoders…')
  check()
  dialog.showModal()
  if(!safe()){txt('ytIssue','End any opening, clear drills and select 1× clock before testing.');return}
  let picture=false,sound=false
  try{picture=(await VideoEncoder.isConfigSupported(video)).supported}catch{}
  try{sound=!!window.MediaStreamTrackProcessor&&(await AudioEncoder.isConfigSupported(audio)).supported}catch{}
  if(revision!==id||!dialog.open)return
  if(!picture){txt('ytIssue','H.264 encoding unavailable. Use current desktop Chrome on your Mac.');return}
  const fallback=!!track&&!sound
  $('ytFallback').hidden=!fallback
  prepared={track,fallback,scene:program}
  check()
 })
 key.oninput=confirmTest.onchange=silent.onchange=check
 click('ytClose',()=>dialog.close())
 dialog.addEventListener('close',()=>{if(!dialog.open)clear()})
 function finish(s,reason){
  if(!s||session!==s)return
  session=null
  clearTimeout(s.timer)
  s.socket?.close()
  s.reader?.cancel().catch(()=>{})
  stopTracks(s.dest?.stream)
  s.context?.close().catch(()=>{})
  for(const enc of [s.v,s.a])if(enc&&enc.state!=='closed')enc.close()
  $('ytOpen').disabled=false
  $('ytStop').hidden=true
  $('rate').disabled=lockedClock
  txt('ytState','Test stopped · Check YouTube')
  notice(reason+' Check YouTube Studio and end any active stream there.')
  log('YouTube test stopped')
 }
 const stop=()=>finish(session,'Test stopped.')
 click('ytStop',stop)
 window.addEventListener('pagehide',()=>{clear();stop()})
 function packet(s,kind,pts,data){
  if(session!==s)return
  if(s.socket.readyState!==1||s.socket.bufferedAmount>2*1024*1024){
   finish(s,'Mac connection stalled.');return
  }
  const bytes=new Uint8Array(data.byteLength+5)
  bytes[0]=kind
  new DataView(bytes.buffer).setUint32(1,Math.max(0,Math.round(pts)))
  if(data.copyTo)data.copyTo(bytes.subarray(5))
  else bytes.set(data,5)
  s.socket.send(bytes)
 }
 async function sound(s){
  try{
   // Normalize even a mono device to stereo 48 kHz. There is no path to speakers.
   await s.context.resume()
   if(session!==s)return
   s.dest=s.context.createMediaStreamDestination()
   s.input=s.context.createMediaStreamSource(new MediaStream([s.track]))
   s.input.connect(s.dest)
   s.reader=new MediaStreamTrackProcessor({track:s.dest.stream.getAudioTracks()[0]}).readable.getReader()
   let base
   s.a=new AudioEncoder({
    output:chunk=>{
     base??=chunk.timestamp
     packet(s,2,chunk.timestamp-base+s.offset,chunk)
    },
    error:()=>finish(s,'AAC encoder stopped.')
   })
   s.a.configure(audio)
   while(session===s){
    const {done,value}=await s.reader.read()
    if(done)break
    try{
     if(session!==s)return
     s.offset??=Math.max(0,(performance.now()-s.begin)*1000-value.duration)
     if(s.a.encodeQueueSize>100)throw Error()
     s.a.encode(value)
    }finally{value.close()}
   }
  }catch{}
  finish(s,'Audio stopped. Check the selected input.')
 }
 function frame(){
  const s=session
  if(!s)return
  if(!safe()||(s.track&&(s.track!==mic()||s.track.readyState!=='live'||s.track.muted))){
   finish(s,'Audio or rehearsal state changed.');return
  }
  if(!s.v)return
  const us=Math.round((performance.now()-s.begin)*1000)
  if(us>=299000000){finish(s,'Five-minute test complete.');return}
  if(s.ready)txt('ytState','Sending · '+(s.track?'Audio':'Silent')+' · '+Math.ceil(299-us/1e6)+'s')
  try{
   if(us-s.last>3000000)throw Error()
   s.last=us
   if(!s.track){
    while(s.next<=us&&session===s){
     packet(s,2,s.next,quiet)
     s.next+=1024e6/48000
    }
   }
   if(s.v.encodeQueueSize>3||session!==s)return
   const picture=new VideoFrame($('prog'),{timestamp:us})
   const keyFrame=us>=s.keyAt
   if(keyFrame)s.keyAt=us+1900000
   try{s.v.encode(picture,{keyFrame})}finally{picture.close()}
  }catch{finish(s,'Program encoding stopped. Keep Studio visible.')}
 }
 click('ytStart',()=>{
  check()
  if($('ytStart').disabled)return
  if(!safe()||prepared.scene!==program||prepared.track!==mic()){
   dialog.close();notice('Program or inputs changed. Review them and open YouTube test again.');return
  }
  const s=session={track:prepared.fallback?null:prepared.track,next:0,keyAt:0,last:0}
  let credential=key.value.trim()
  clear()
  dialog.close()
  $('ytOpen').disabled=$('rate').disabled=true
  $('ytStop').hidden=false
  txt('ytState','Connecting to YouTube…')
  notice('Starting test. Check Private visibility in YouTube Studio. Keep Studio visible.')
  try{
   if(s.track)s.context=new AudioContext({sampleRate:48000})
   s.timer=setTimeout(()=>finish(s,'No response. Open the Mac helper, allow local network access and check your key.'),15000)
   const ws=s.socket=new WebSocket('ws://127.0.0.1:18182/test')
   ws.onclose=()=>finish(s,s.ready?'YouTube connection ended.':'Connection failed. Check the Mac helper, local network permission and stream key.')
   ws.onopen=()=>{
    if(session!==s)return
    try{
     ws.send(credential)
     credential=''
     s.v=new VideoEncoder({output:chunk=>packet(s,1,chunk.timestamp,chunk),error:()=>finish(s,'H.264 encoder stopped.')})
     s.v.configure(video)
     s.begin=performance.now()
     if(s.track)sound(s)
     frame()
    }catch{finish(s,'Cannot start the video encoder.')}
   }
   ws.onmessage=e=>{
    if(session!==s||e.data!=='sending'||s.ready)return
    clearTimeout(s.timer)
    s.ready=true
    notice('Sending Program to YouTube · '+(s.track?'Selected audio':'Silent')+'. Verify the feed in YouTube Studio. Only YouTube shows whether viewers are live.')
   }
  }catch{finish(s,'Cannot start the YouTube test in this browser.')}
 })
 return {get active(){return !!session},stop,frame}
})()
