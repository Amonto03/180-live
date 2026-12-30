// An explicit, short Program capture. Only the canvas track belongs to us.
// Audio is borrowed from the selected input and never sent to a speaker.
function createRecorder(){
 const start=$('recordStart'), stop=$('recordStop'), status=$('recordStatus')
 const downloads=$('recordings'), latest=$('recordDownload'), badge=$('recordBadge')
 const limit=300, MiB=1024*1024, clips=[]
 const supported=!!($('prog').captureStream && window.MediaRecorder)
 let session=null, db=null
 const sample=document.createElement('button')
 sample.id='recordSample'
 sample.hidden=true
 start.before(sample)
 const direct=()=>inputs.video?.blackmagic==='Direct'
 const phoneAudio=()=>inputs.video?.iphone?inputs.video.phoneAudio&&inputs.audio===inputs.video.phoneAudio:direct()&&inputs.audio?.direct
 const approved=()=>phoneAudio()&&isCam(program)&&!recover&&!unavailable()
 const audioTrack=()=>getAudioStream()?.getAudioTracks().find(t=>t.readyState==='live')
 const review=document.createElement('dialog')
 review.id='recordReview'
 review.setAttribute('aria-labelledby','reviewTitle')
 review.style.cssText='margin:auto;width:min(760px,94vw);max-height:94vh;background:#111923;color:white;border:1px solid #3b4c65;border-radius:14px;padding:16px'
 review.innerHTML='<div class="lrow apart"><b id="reviewTitle"></b><button id="closeReview">Close</button></div>'+
   '<video controls muted playsinline style="display:block;width:100%;max-height:60vh;background:black;margin:12px 0"></video>'+
   '<p class="dim" role="status">Starts muted. Check your speaker routing before unmuting this clip.</p>'
 downloads.after(review)
 const player=review.querySelector('video')
 player.disablePictureInPicture=true
 function closeReview(){
  player.muted=true
  player.pause()
  player.removeAttribute('src')
  player.load()
  if(review.open)review.close()
 }
 $('closeReview').onclick=closeReview
 review.oncancel=closeReview
 review.onclose=()=>{if(!review.open&&player.hasAttribute('src'))closeReview()}
 function playClip(clip){
  if(session)return
  $('reviewTitle').textContent='Review · '+clip.label
  player.muted=true
  player.src=clip.url
  review.showModal()
  player.play().catch(()=>{if(review.open&&player.src===clip.url)toast('Press play to review or download the clip.')})
 }
 const note=document.createElement('p')
 note.textContent='Clips last until this page closes. Download to keep a file. Copies saved in this browser are visible to others using the same profile and may be cleared by the browser.'
 downloads.append(note)
 const list=document.createElement('div')
 downloads.append(list)
 const tell=text=>{status.textContent=text}
 const bytes=()=>clips.reduce((n,c)=>n+(c.saved?0:c.blob.size),0)
 function controls(){
  start.hidden=!!session
  stop.hidden=!session
  start.disabled=!supported||!!session||bytes()>=192*MiB
  stop.disabled=!session||session.stopping
  for(const button of list.querySelectorAll('.reviewClip'))button.disabled=!!session
  badge.hidden=!session
  if(!session)badge.textContent=''
 }
 function update(){
  const hidden=!!session||(!direct()&&!inputs.video?.iphone)
  if(sample.hidden!==hidden)sample.hidden=hidden
  if(!hidden){
   const label=!phoneAudio()||!audioTrack()?'Sample needs audio':approved()?'Record 10s sample':'TAKE before sample'
   if(label!==sample.textContent)sample.textContent=label
   sample.disabled=start.disabled||!approved()||!audioTrack()
  }
  if(!session||session.stopping)return
  if(session.sample&&(!approved()||session.source!==inputs.video||session.audio!==audioTrack())){
   return finish('Sample stopped early. Check camera and audio, then TAKE again.')
  }
  const seconds=Math.floor((performance.now()-session.started)/1000)
  if(seconds>=session.limit)return finish(session.done)
  if(seconds===session.seconds)return
  session.seconds=seconds
  badge.textContent='● REC '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
  tell((session.sample?(session.source?.iphone?'iPhone sample':'Blackmagic sample'):'Recording Program')+' · '+(session.audio?'with selected audio':'video only')+' · '+(session.limit-seconds)+'s left')
 }
 function renderClips(){
  latest.hidden=!clips.length
  latest.removeAttribute('href')
  list.replaceChildren()
  for(const [i,clip] of clips.entries()){
   const row=document.createElement('div')
   const link=i?document.createElement('a'):latest
   link.href=clip.url
   link.download=clip.name
   link.textContent='Download '+clip.label
   if(i)row.append(link)
   const detail=document.createElement('p')
   detail.textContent=clip.label+' · '+(clip.blob.size/MiB).toFixed(1)+' MB · '+(clip.saved?'Saved in this browser':'This tab only')
   row.append(detail)
   const button=(label,fn)=>{
    const b=document.createElement('button')
    b.type='button'
    b.textContent=label
    b.disabled=!!clip.busy
    b.onclick=fn
    row.append(b)
    return b
   }
   button('Review',()=>playClip(clip)).className='reviewClip'
   if(!clip.saved&&db)button('Keep in browser',()=>change(clip,true))
   button(clip.saved?'Delete browser copy':'Discard from tab',()=>change(clip,false))
   if(clip.warning)row.append(document.createTextNode(clip.warning))
   list.append(row)
  }
  controls()
 }
 function add({name,label,blob},saved=false){
  if(!(blob instanceof Blob)||!blob.size||typeof name!=='string'||typeof label!=='string')return
  const clip={name,label,blob,saved,url:URL.createObjectURL(blob)}
  if(saved)clips.push(clip)
  else clips.unshift(clip)
 }
 function change(clip,keep){
  if(clip.busy)return
  const action=keep?'Keep this clip in this browser? Anyone with this profile can open it.':clip.saved?
    'Delete this browser copy? Downloaded files will stay on disk.':'Discard this clip from the tab? Download a copy first if you need it.'
  if(!confirm(action))return
  function done(){
   if(keep)clip.saved=true
   else{
    clips.splice(clips.indexOf(clip),1)
    URL.revokeObjectURL(clip.url)
   }
   clip.busy=false
   clip.warning=''
   renderClips()
  }
  function failed(){
   clip.busy=false
   clip.warning=' Browser storage failed. Download a copy before closing.'
   renderClips()
  }
  if(!keep&&!clip.saved)return done()
  clip.busy=true
  renderClips()
  try{
   const tx=db.transaction('clips','readwrite')
   tx.oncomplete=done
   tx.onabort=failed
   const store=tx.objectStore('clips')
   if(keep)store.add({name:clip.name,label:clip.label,blob:clip.blob})
   else store.delete(clip.name)
  }catch{failed()}
 }
 // Saving a copy requires an explicit choice for each finished clip.
 try{
  const open=indexedDB.open('180.live.recordings',1)
  open.onupgradeneeded=()=>open.result.createObjectStore('clips',{keyPath:'name'})
  open.onsuccess=()=>{
   db=open.result
   db.onversionchange=()=>{db.close();db=null;renderClips()}
   const read=db.transaction('clips').objectStore('clips').getAll()
   read.onsuccess=()=>{
    for(const clip of read.result.reverse())add(clip,true)
    renderClips()
   }
   read.onerror=()=>{note.textContent='Saved clips could not be read. Download new clips before closing.'}
  }
  open.onerror=()=>{note.textContent='Browser storage unavailable. Download clips before closing.'}
 }catch{note.textContent='Download clips before closing this tab.'}
 function finish(reason=''){
  if(!session||session.stopping)return
  const s=session
  s.stopping=true
  s.reason=reason
  controls()
  tell('Finishing local recording…')
  if(s.recorder.state!=='inactive')s.recorder.stop()
 }
 function begin(isSample=false){
  if(start.disabled||session)return
  if(isSample&&(!approved()||!audioTrack()))return toast('Check camera audio and TAKE the camera before recording a sample.')
  if(review.open)closeReview()
  let video
  try{
   const stream=$('prog').captureStream(24)
   video=stream.getVideoTracks()[0]
   const audio=audioTrack()
   if(audio)stream.addTrack(audio)
   const formats=[audio?'video/webm;codecs=vp8,opus':'video/webm;codecs=vp8','video/webm','video/mp4']
   const mimeType=formats.find(type=>MediaRecorder.isTypeSupported(type))
   const recorder=new MediaRecorder(stream,{...(mimeType?{mimeType}:{}),videoBitsPerSecond:2500000})
   const s={recorder,audio,started:performance.now(),date:new Date(),chunks:[],size:0,
    sample:isSample,source:inputs.video,limit:isSample?10:limit,
    done:isSample?'Sample complete.':'Five-minute limit reached'}
   recorder.ondataavailable=event=>{
    if(!event.data.size)return
    s.chunks.push(event.data)
    s.size+=event.data.size
    if(s.size>=80*MiB&&session===s)finish('Clip size limit reached')
   }
   recorder.onerror=()=>{s.failed=true;if(session===s)finish()}
   recorder.onstop=()=>{
    clearTimeout(s.timer)
    video.stop()
    if(session!==s)return
    session=null
    const reason=s.failed||!s.stopping?'Recording interrupted. Check the partial file.':s.reason
    if(s.size){
     const type=s.chunks[0].type||recorder.mimeType
     const label=(isSample?'Sample · ':'')+s.date.toLocaleTimeString()+' · '+(audio?'with audio':'video only')
     const name='180-Program-'+s.date.toISOString().replace(/[:.]/g,'-')+(/mp4/i.test(type)?'.mp4':'.webm')
     add({name,label,blob:new Blob(s.chunks,{type})})
     const info=bytes()>=192*MiB?'Tab full. Download and discard a clip or keep it in this browser.':'Clip ready to download.'
     tell([reason,info].filter(Boolean).join(' '))
     log('Local recording finished · '+label)
    }else{
     tell([reason,'No picture was recorded. Check Program and try again.'].filter(Boolean).join(' '))
     log('Local recording failed · empty clip')
    }
    renderClips()
   }
   recorder.start(1000)
   session=s
   s.timer=setTimeout(()=>{if(session===s){update();finish(s.done)}},s.limit*1000)
   controls()
   update()
   log('Local recording started · '+(audio?'with selected audio':'video only'))
  }catch{
   video?.stop()
   tell('Recording could not start. Check the input or try another browser.')
   log('Local recording unavailable')
  }
 }
 start.onclick=()=>begin()
 sample.onclick=()=>begin(true)
 stop.onclick=()=>finish()
 window.addEventListener('beforeunload',event=>{
  if(session||clips.some(c=>!c.saved||c.busy)){
   event.preventDefault()
   event.returnValue=true
  }
 })
 window.addEventListener('pagehide',()=>{if(review.open)closeReview();finish('Page closed')})
 renderClips()
 tell(supported?'Local Program · up to 5 minutes per clip. Select audio before starting.':'Program recording unavailable in this browser.')
 return {update,stop:finish,get active(){return !!session}}
}
