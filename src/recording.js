// An explicit, short Program capture. Only the canvas track belongs to us.
// Audio is borrowed from the selected input and never sent to a speaker.
function createRecorder(){
 const start=$('recordStart'), stop=$('recordStop'), status=$('recordStatus')
 const downloads=$('recordings'), latest=$('recordDownload'), badge=$('recordBadge')
 const limit=300, MiB=1024*1024, clips=[]
 const supported=!!($('prog').captureStream && window.MediaRecorder)
 let session=null, db=null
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
  badge.hidden=!session
  if(!session)badge.textContent=''
 }
 function update(){
  if(!session||session.stopping)return
  const seconds=Math.floor((performance.now()-session.started)/1000)
  if(seconds>=limit)return finish('Five-minute limit reached')
  if(seconds===session.seconds)return
  session.seconds=seconds
  badge.textContent='● REC '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
  tell('Recording Program · '+(session.audio?'with selected audio':'video only')+' · '+(limit-seconds)+'s left')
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
   }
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
 function begin(){
  if(start.disabled||session)return
  let video
  try{
   const stream=$('prog').captureStream(24)
   video=stream.getVideoTracks()[0]
   const audio=getAudioStream()?.getAudioTracks().find(t=>t.readyState==='live')
   if(audio)stream.addTrack(audio)
   const formats=[audio?'video/webm;codecs=vp8,opus':'video/webm;codecs=vp8','video/webm','video/mp4']
   const mimeType=formats.find(type=>MediaRecorder.isTypeSupported(type))
   const recorder=new MediaRecorder(stream,{...(mimeType?{mimeType}:{}),videoBitsPerSecond:2500000})
   const s={recorder,audio,started:performance.now(),date:new Date(),chunks:[],size:0}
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
     const label=s.date.toLocaleTimeString()+' · '+(audio?'with audio':'video only')
     const name='180-Program-'+s.date.toISOString().replace(/[:.]/g,'-')+(/mp4/i.test(type)?'.mp4':'.webm')
     add({name,label,blob:new Blob(s.chunks,{type})})
     const info=bytes()>=192*MiB?'Tab full. Download and discard a clip or keep it in this browser.':'Clip ready to download.'
     tell([reason,info].filter(Boolean).join(' '))
     log('Local recording finished · '+label)
    }else{
     tell('No picture was recorded. Check Program and try again.')
     log('Local recording failed · empty clip')
    }
    renderClips()
   }
   recorder.start(1000)
   session=s
   s.timer=setTimeout(()=>{if(session===s)finish('Five-minute limit reached')},limit*1000)
   controls()
   update()
   log('Local recording started · '+(audio?'with selected audio':'video only'))
  }catch{
   video?.stop()
   tell('Recording could not start. Check the input or try another browser.')
   log('Local recording unavailable')
  }
 }
 start.onclick=begin
 stop.onclick=()=>finish()
 window.addEventListener('beforeunload',event=>{
  if(session||clips.some(c=>!c.saved||c.busy)){
   event.preventDefault()
   event.returnValue=true
  }
 })
 window.addEventListener('pagehide',()=>finish('Page closed'))
 renderClips()
 tell(supported?'Local Program · up to 5 minutes per clip. Select audio before starting.':'Program recording unavailable in this browser.')
 return {update,stop:finish,get active(){return !!session}}
}
