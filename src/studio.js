(()=>{
'use strict'
const $=id=>document.getElementById(id),txt=(id,s)=>{const el=$(id);if(el.textContent!==s)el.textContent=s},click=(id,fn)=>$(id).onclick=fn
const list=['Announcements','Countdown','Camera','Slides','Slides + Cam','Video','Worship','Standby']
const paths=['M3 9H8L20 4V20L8 15H3ZM6 16L8 21H11L10 16','M10 2H14M12 7V13L15 15M21 13A9 9 0 1 1 3 13A9 9 0 1 1 21 13','M2 6H15V18H2ZM15 10L22 6V18L15 14','M2 4H22V17H2ZM8 21H16M12 17V21','M3 5H21V19H3ZM13 12H19V17H13Z','M4 3H20V21H4ZM10 8L16 12L10 16Z','M9 17V5L20 3V15M9 17A3 3 0 1 1 3 17A3 3 0 1 1 9 17M20 15A3 3 0 1 1 14 15A3 3 0 1 1 20 15','M7 5V19M17 5V19']
const sample=new Image();sample.src='data:image/jpeg;base64,__PHOTO__'
let camera,camVersion=0,page='live',preview='Camera',program='Camera',room='Standby',pShot=1,shot=0,transition=false,fadeStart=-1e4,stored=document.createElement('canvas'),name='ONE80 Saturday Night'
stored.width=960;stored.height=540
const orig=[[1,.5,.5],[1.86,.46,.15],[1.9,0,.43],[1.92,1,.43],[1.5,.51,.35]],frames=orig.map(a=>a.slice()),labels=['Wide','Center','Left','Right','Custom']
const rules={},presetBtns=[],sceneBtns=[]
let pending='We lift our voices\nin this place',lyric=pending,roomText=pending,liveText=pending
let time=0,phase='idle',paused=false,elapsed=0,recover=false,failed=new Set(),last=performance.now(),fromPresent=false,history=[],toastId
const media={},loading={},invalid={}
const clipKey=scene=>scene==='Countdown'?'intro':scene==='Video'?'video':null
let playing=null,playbackWarning=null,scheduledAt=null,lockedClock=false
const isCam=s=>['Worship','Camera','Slides + Cam'].includes(s)
// Keep physical availability independent of the Help simulator.
let source='sample'
const cameraDrill=()=>failed.has('camera')
const unavailable=()=>cameraDrill()||source==='waiting'||source==='lost'
function cameraNotice(){
 if(browserLost&&lastIPhone)return 'iPhone disconnected · reconnect in iPhone Camera and check Preview before TAKE'
 if(browserLost&&lastBlackmagic)return 'Blackmagic input lost · reconnect in Blackmagic Camera and verify Preview before TAKE'
 if(browserLost)return 'Camera unavailable · reconnect in Inputs or select the stage photo'
 if(source==='lost')return 'Camera lost · reconnect and select it in the Mac Camera menu, or choose Use Sample'
 if(source==='waiting')return nativeSelected?'Waiting for a picture from the Mac camera':'Waiting for a picture from the camera'
 if(failed.has('camera'))return 'Camera loss simulated · restore in Help'
 if(!recover)return ''
 if(source==='sample'&&isCam(preview))return 'Preview uses the stage photo. Choose iPhone Camera to connect your phone.'
 return isCam(preview)?'Check the picture in Studio Preview before TAKE':'Camera ready · select Camera in Studio and verify before TAKE'
}
function blockCamera(){
 recover=false
 fadeStart=-10000
 if(isCam(program))program='Standby'
 refresh()
}
function previewCamera(){
 if(unavailable())return
 recover=true
 pShot=0
 pick('Camera')
 log('Camera source ready · waiting for TAKE')
}
function log(s){history.unshift(new Date().toLocaleTimeString()+'  '+s);let li=document.createElement('li');li.textContent=s;$('log').prepend(li);if($('log').children.length>6)$('log').lastChild.remove()}
function toast(s){txt('toast',s);$('toast').hidden=false;clearTimeout(toastId);toastId=setTimeout(()=>$('toast').hidden=true,3000)}
function go(id){page=id;document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p.id===id));document.querySelectorAll('#bar button').forEach(b=>b.classList.toggle('chosen',b.dataset.go===id));window.scrollTo(0,0);if(id==='live')render()}
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go))
// Frame presets operate inside the approved monitor crop, never outside it.
function drawImage(ctx,img,z=1,a=.5,b=.5){
 const w=img.videoWidth||img.naturalWidth,h=img.videoHeight||img.naturalHeight
 if(!w||!h||img.readyState<2)return
 const crop=monitorCrops.get(img)
 const width=Math.min(w,h*16/9)/(crop?.zoom||1),height=width*9/16
 const sw=width/z,sh=height/z
 const x=crop?(w-width)*crop.pan+(width-sw)*a:(w-sw)*a
 const y=crop?(h-height)*crop.tilt+(height-sh)*b:(h-sh)*b
 ctx.drawImage(img,x,y,sw,sh,0,0,960,540)
}
function draw(canvas,mode,idx){
 let scene=mode==='room'?room:mode==='program'?program:mode==='preview'?preview:'Camera',n=idx??(mode==='preview'?pShot:shot)
 let ctx=canvas.getContext('2d');ctx.setTransform(canvas.width/960,0,0,canvas.height/540,0,0)
 const rect=(x,y,w,h,col)=>{ctx.fillStyle=col;ctx.fillRect(x,y,w,h)}
 const words=(s,y,size=52,col='white',x=480,style='bold',max=850)=>{ctx.fillStyle=col;ctx.font=style+' '+size+'px Arial';ctx.textAlign=x===480?'center':'left';ctx.fillText(s,x,y,max)}
 let grad=ctx.createLinearGradient(0,0,960,540);grad.addColorStop(0,'#061327');grad.addColorStop(.6,'#0c4079');grad.addColorStop(1,'#081124');rect(0,0,960,540,grad)
 const photo=()=>{if(unavailable()){words('CAMERA OFFLINE',290);return}drawImage(ctx,camera||media.photo||sample,...frames[n])}
 let text=mode==='room'?roomText:mode==='preview'?pending:liveText
 if(scene==='Camera'||scene==='Worship'){
  photo()
  if(scene==='Worship'&&text){let g=ctx.createLinearGradient(0,265,0,540);g.addColorStop(0,'transparent');g.addColorStop(1,'#000e');rect(0,265,960,275,g);let lines=text.split('\n');lines.forEach((l,i)=>words(l,478-(lines.length-1-i)*56,50,'#fff',46))}
 }else if(scene==='Slides'||scene==='Slides + Cam'){
  let lines=text.split('\n'),pip=scene==='Slides + Cam'
  lines.forEach((l,i)=>words(l,286+(i-(lines.length-1)*.5)*75,61,'white',pip?40:480,'bold',pip?570:870))
  if(pip){rect(617,327,306,174,'white');ctx.save();ctx.translate(620,330);ctx.scale(.3125,.3125);photo();ctx.restore()}
 }else if(scene==='Standby'&&media.logo)drawImage(ctx,media.logo)
 else if(scene==='Offering'&&media.offer)drawImage(ctx,media.offer)
 else if(scene==='Offering'){words('Offering',280,95);words('SAMPLE  /  Load your giving slide in Settings',360,30)}
 else if(scene==='Countdown'||scene==='Video'){
  const key=clipKey(scene),vid=media[key]
  if(loading[key]||invalid[key])words(loading[key]?'LOADING CLIP':'CHECK CLIP IN SETTINGS',290)
  else if(vid&&vid.readyState>=2)drawImage(ctx,vid)
  else if(vid)words('WAITING FOR VIDEO',290)
  else if(scene==='Countdown'){let e=mode==='preview'?0:elapsed;words('ONE80   /   SATURDAY NIGHT',162,30,'#89ccff');words(e>=300?'BAND INTRO':duration(300-e),345,e>=300?88:162);words('ONE80',440,22)}
  else{words('Video break',277,78);words('Load a local video in Settings',344,32)}
 }else{
  if(scene==='Announcements'){drawImage(ctx,sample);rect(0,0,960,540,'#001536a8')}
  words('ONE80',275,138,'white',480,'italic 1000');rect(337,303,286,7,'#00a8ff')
  words(scene==='Announcements'?(Math.floor((performance.now()/1000)/7)%2?'THE DOOR  •  HOBBS, NM':'SATURDAYS   /   7 PM'):scene==='Welcome'?'WELCOME':'',380,36)
 }
 if(mode==='program'&&performance.now()-fadeStart<500){ctx.globalAlpha=1-Math.max(0,performance.now()-fadeStart)/500;ctx.drawImage(stored,0,0);ctx.globalAlpha=1}
}
function duration(n){n=Math.max(0,Math.ceil(n));return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')}
function pick(s,manual=true){if(!s)return;preview=s;fromPresent=!manual;if(manual)pending=lyric;$('presets').hidden=s!=='Camera';refresh()}
function roomCue(s,text=pending){if(s==='Camera'||s==='Standby')return;room=s==='Worship'||s==='Slides + Cam'?'Slides':s;roomText=text}
function stopClip(){
 if(playing)playing.video.pause()
 playing=null
}
function playbackNotice(){
 if(!playbackWarning)return ''
 const {scene,reason}=playbackWarning,key=clipKey(scene)
 if(invalid[key])return scene+' unavailable. Choose a new clip in Settings.'
 if(loading[key])return scene+' is loading. Wait for Preview before TAKE.'
 return scene+' '+reason+'. Select '+scene+' and verify Preview before TAKE.'
}
function warnPlayback(scene,reason){
 playbackWarning={scene,reason}
 log(playbackNotice())
 toast(playbackNotice())
 refresh()
}
function clipFailed(run,reason){
 // A play() rejection can arrive after a new TAKE, even for the same file.
 if(playing!==run)return
 stopClip()
 phase='manual'
 paused=false
 fadeStart=-10000
 if(room===program)room='Standby'
 program='Standby'
 pick(run.scene)
 warnPlayback(run.scene,reason)
}
function playClip(video){
 const run=playing={video,scene:program,progressAt:performance.now(),position:0}
 video.muted=true
 try{
  video.currentTime=0
  video.play().catch(()=>clipFailed(run,'could not start'))
 }catch{clipFailed(run,'could not start')}
}
function checkClip(now){
 const run=playing,{video}=run
 if(video.error){mediaError(clipKey(run.scene));return}
 elapsed=video.currentTime
 if(video.ended){
  stopClip()
  if(phase==='intro')onEnd()
 }else if(elapsed>run.position){
  run.position=elapsed
  run.progressAt=now
 }else if(now-run.progressAt>=5000)clipFailed(run,'stalled')
}
function take(force=false){
 if(isCam(preview)&&(unavailable()||(force&&recover))){toast(cameraNotice());return}
 const key=clipKey(preview)
 if(key&&(loading[key]||invalid[key])){
  if(force){phase='manual';scheduledAt=null;paused=false}
  warnPlayback(preview,'was not started')
  return
 }
 if(!force&&['armed','ads','intro'].includes(phase)){if(!confirm('Override the automatic opening and take Preview now?'))return;phase='manual';scheduledAt=null;paused=false}
 if(transition){draw(stored,'program');fadeStart=performance.now()}else fadeStart=-10000
 let old=program,oldText=liveText;[program,preview]=[preview,program]
 if(isCam(program)){[shot,pShot]=[pShot,shot];recover=false}else if(isCam(old)){pShot=shot}
 liveText=pending
 if(!fromPresent&&rules[program]?.[0]){roomCue(program);window.presentCue?.(program)}
 if(force&&program==='Camera'&&old==='Countdown')room='Standby'
 pending=oldText;fromPresent=false;elapsed=0
 stopClip()
 playbackWarning=null
 if(program==='Countdown'){phase='intro';paused=false;preview='Camera';pShot=0}
 $('presets').hidden=preview!=='Camera'&&program!=='Camera'
 log('TAKE · '+label(program,shot))
 if(key&&media[key])playClip(media[key])
 refresh()
}
function label(s,n){return s==='Camera'?s+' · '+labels[n]:s}
function refresh(){
 $('preSource').hidden=!isCam(preview)||unavailable()
 txt('preSource',source==='sample'?'Stage photo':inputs.video?.iphone?inputs.video.previewLabel:inputs.video?.blackmagic?'Blackmagic Camera':nativeSelected?'Mac camera':'Camera input')
 txt('preName',label(preview,pShot));txt('proName',label(program,shot));txt('roomLabel',room==='Standby'?'ONE80 logo':room)
 sceneBtns.forEach((b,i)=>{b.className=program===list[i]?'on':preview===list[i]?'pr':''})
 presetBtns.forEach((b,i)=>b.className=program==='Camera'&&i===shot?'on':preview==='Camera'&&i===pShot?'pr':'')
 $('recButton').hidden=!(recover&&isCam(preview)&&!unavailable())
 txt('recButton',preview==='Camera'?(source==='sample'?'Take stage photo':'Take camera live'):'Take '+preview)
 for(const key of ['intro','video'])$(key+'File').disabled=clipKey(program)===key
 $('defaultMedia').disabled=!!clipKey(program)
 const warnings=[playbackNotice(),cameraNotice(),failed.has('audio')&&'No soundboard signal',failed.has('internet')&&'Network down · retrying in simulation',window.acknowledged?.()].filter(Boolean)
 $('banner').hidden=!warnings.length
 txt('banner',warnings.join('   /   '))
 render()
}
function render(){
 if(page!=='live'){
  if(recording.active||youtube?.active)draw($('prog'),'program')
  return
 }
 draw($('prev'),'preview');draw($('prog'),'program');draw($('smallRoom'),'room')
 if(!$('presets').hidden)presetBtns.forEach((b,i)=>draw(b.firstChild,'preset',i))
}
list.forEach((s,i)=>{
 let b=document.createElement('button');b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="'+paths[i]+'"/></svg>'+s
 b.onclick=()=>{pick(s)}
 $('scenes').append(b);sceneBtns.push(b)
})
for(let s of [...list,'Offering','Welcome']){
 let tr=$('links').insertRow();tr.insertCell().textContent=s;rules[s]=[true,true];[0,1].forEach(i=>{let a=document.createElement('input');a.type='checkbox';a.checked=true;a.setAttribute('aria-label',s+(i?' from Present':' to Present'));a.onchange=()=>rules[s][i]=a.checked;tr.insertCell().append(a)})
}
labels.forEach((s,i)=>{let b=document.createElement('button');b.innerHTML='<canvas width="320" height="180"></canvas>'+s;b.onclick=()=>{pShot=i;pick('Camera')};$('presets').append(b);presetBtns.push(b);$('framing').add(new Option(s,i))})
function sliders(){['zoom','pan','tilt'].forEach((id,i)=>{$(id).value=frames[+$('framing').value][i];$(id).oninput=()=>frames[+$('framing').value][i]=+$(id).value})}
$('framing').onchange=sliders;sliders();click('original',()=>{let i=+$('framing').value;frames[i]=orig[i].slice();sliders()})
function fault(k){
 if(k==='restore'){
  const simulatedLoss=failed.has('camera')
  failed.clear()
  if(simulatedLoss)previewCamera()
  log('Simulated inputs restored')
  refresh()
  return
 }
 if(failed.has(k))return
 failed.add(k);if(k==='camera')blockCamera()
 log('Simulated loss · '+k);window.notifyTeam?.({camera:'Camera disconnected',internet:'Internet disconnected',audio:'No livestream audio'}[k]);refresh()
}
function reset(){
 if(youtube?.active)youtube.stop()
 scheduledAt=null;lockedClock=false;$('rate').disabled=false
 phase='idle';paused=false;time=0;elapsed=0
 failed.delete('internet');failed.delete('audio')
 preview='Camera';program=unavailable()||recover?'Standby':'Camera';room='Standby';shot=0;pShot=1;fromPresent=false;fadeStart=-10000;pending=lyric;txt('eventName',name);$('presets').hidden=false
 stopClip()
 playbackWarning=null
 for(const v of [media.intro,media.video])if(v&&!v.error)v.currentTime=0
 document.querySelector('[data-hp=clear]')?.click();refresh()
}
const hobbsClock=new Intl.DateTimeFormat('en-US',{timeZone:'America/Denver',hour:'numeric',minute:'2-digit',second:'2-digit'})
// Hobbs observes Mountain Time. Resolve the actual offset on the show date.
function openingTime(date){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return NaN
 const day=Date.parse(date+'T00:00:00Z')
 if(!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==date)return NaN
 for(const offset of [6,7]){
  const start=day+((18+offset)*60+50)*60000
  if(hobbsClock.formatToParts(start).some(p=>p.type==='hour'&&p.value==='6'))return start
 }
 return NaN
}
function arm(opts){
 if(youtube?.active){toast('Stop the YouTube test before running an opening.');return false}
 const start=opts.scheduled?openingTime(opts.showDate):null
 if(opts.scheduled&&!(start>Date.now())){toast('Choose a future show date or start announcements now.');return false}
 if(phase!=='idle'&&!confirm('Replace the active opening?'))return false
 reset()
 lockedClock=!opts.training&&!opts.quick
 $('rate').disabled=lockedClock
 if(lockedClock)$('rate').value='1'
 if(opts.training)$('rate').value='60'
 scheduledAt=start
 txt('eventName',opts.title)
 phase='armed'
 program='Standby'
 pick('Announcements')
 time=start?(start-Date.now())/-1000:lockedClock?0:-60
 log('Opening armed · '+opts.name+(start?' · '+opts.showDate+' 6:50 PM Hobbs':''))
 go('live')
 last=performance.now()
 tick()
 return true
}
function startIntro(){pick('Countdown');take(true)}
function onEnd(){
 phase='manual'
 // A signal returning during the intro must still wait for an operator TAKE.
 if(unavailable()||recover){
  program='Standby';room='Standby';fadeStart=-10000
  pShot=0;pick('Camera')
  log(recover?'Camera ready · waiting for approval':'Camera unavailable · Standby')
 }
 else{pShot=0;pick('Camera');take(true)}
}
function tick(){
 let now=performance.now(),dt=Math.min((now-last)/1000,1);last=now;let delta=dt*+$('rate').value
 if(phase==='armed'&&scheduledAt)time=(Date.now()-scheduledAt)/1000
 else if(phase!=='idle'&&!paused)time+=delta
 if(!paused&&phase==='armed'&&time>=0){time=0;scheduledAt=null;phase='ads';pick('Announcements');take(true);pick('Countdown')}
 if(!paused&&phase==='ads'&&time>=300)startIntro()
 if(playing)checkClip(now)
 else if(phase==='intro'&&!media.intro){elapsed+=delta;if(elapsed>=330)onEnd()}
 const speed=+$('rate').value
 txt('lclock',hobbsClock.format(new Date())+' · Hobbs')
 txt('lstatus',youtube?.active?'YouTube test':scheduledAt?'Scheduled · 6:50 PM Hobbs':phase==='idle'?'Local production':speed>1?'Practice · '+speed+'×':'Local · real time')
 $('hold').disabled=!['armed','ads'].includes(phase);txt('hold',paused?'▶ Resume':'Ⅱ Hold')
 txt('phase',paused?'Opening held':({idle:'Opening',armed:'Opening armed',ads:'Announcement loop',intro:'Countdown + intro',manual:'Manual controls'})[phase])
 txt('phaseInfo',paused?'Press Resume when ready.':({idle:'6:50 announcements · 6:55 countdown + intro',armed:scheduledAt?'Announcements · '+new Date(scheduledAt).toLocaleDateString('en-US',{timeZone:'America/Denver'})+' · 6:50 PM Hobbs':'Announcements in '+duration(-time),ads:'Countdown in '+duration(300-time),intro:(unavailable()||recover?'Standby in ':'Camera in ')+duration((media.intro?.duration||330)-elapsed)+(media.intro?' · media plays at 1×':''),manual:'Select a scene and press TAKE.'})[phase])
 txt('quick',phase==='idle'?'Run opening':'End opening')
 meter()
 recording.update()
 drawOutputs()
 if(page==='settings')draw($('cropView'),'preset',+$('framing').value)
 render()
 youtube?.frame()
}
click('hold',()=>{paused=!paused;log(paused?'Hold':'Resume');if(!paused&&phase==='ads')startIntro();if(!paused&&phase==='armed')time=Math.min(0,time)})
click('quick',()=>{if(phase==='idle')arm({title:name,quick:true,name:'Studio'});else{log('Ended opening');reset()}})
click('reset',()=>{reset();log('Studio reset')});click('take',()=>take());click('recButton',()=>take())
for(let s of ['cut','fade'])click(s,()=>{transition=s==='fade';$('cut').classList.toggle('sel',!transition);$('fade').classList.toggle('sel',transition)})
click('begin',()=>go('setup'))
window.addEventListener('teamack',e=>{if(e.detail)log(e.detail);refresh()})
window.addEventListener('teamalert',e=>log('Practice alert · '+e.detail))
click('export',()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([history.slice().reverse().join('\n')],{type:'text/plain'}));a.download='180-Rehearsal.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)})
const mediaKeys=['photo','offer','logo','video','intro']
function release(slot,key){
 const item=slot[key]
 if(!item)return
 delete slot[key]
 item.onload=item.onloadeddata=item.onerror=null
 URL.revokeObjectURL(item.src)
 item.removeAttribute('src')
 if(item instanceof HTMLVideoElement)item.load()
}
function mediaError(key){
 invalid[key]=true
 $(key+'File').value=''
 txt(key+'State','Clip unavailable. Choose a different file.')
 if(playing&&playing.video===media[key])clipFailed(playing,'failed')
 release(media,key)
 refresh()
}
for(const key of mediaKeys)$(key+'File').onchange=e=>{
 const input=e.target,file=input.files[0]
 if(!file||input.disabled)return
 const clip=key==='video'||key==='intro'
 release(loading,key)
 if(clip){
  // Retire the old decoder before a late error can invalidate its replacement.
  release(media,key)
  txt(key+'State','Checking clip…')
  delete invalid[key]
 }
 const item=loading[key]=clip?document.createElement('video'):new Image()
 function reject(){
  if(loading[key]!==item)return
  release(loading,key)
  if(clip)mediaError(key)
  else input.value=''
  toast('Unsupported file. Choose a different format.')
 }
 function ready(){
  if(loading[key]!==item)return
  if(clip&&(!item.videoWidth||!Number.isFinite(item.duration)||item.duration<=0)){reject();return}
  release(media,key)
  delete loading[key]
  media[key]=item
  item.onload=item.onloadeddata=null
  item.onerror=()=>{if(clip&&media[key]===item)mediaError(key)}
  if(clip){
   txt(key+'State','Ready · '+duration(item.duration)+' · muted')
   if(playbackWarning&&clipKey(playbackWarning.scene)===key)playbackWarning.reason='ready'
   refresh()
  }
  toast(file.name+' ready')
  log(key+' file loaded')
 }
 if(clip){item.muted=true;item.playsInline=true;item.preload='auto';item.onloadeddata=ready;refresh()}
 else item.onload=ready
 item.onerror=reject
 item.src=URL.createObjectURL(file)
}
click('defaultMedia',()=>{
 reset()
 for(const key of mediaKeys){
  release(loading,key)
  release(media,key)
  delete invalid[key]
  $(key+'File').value=''
 }
 txt('introState','')
 txt('videoState','')
 toast('Sample media restored')
})
window.receiveCamera=(data,state='sample')=>{
 if(!data){
  releaseInput('video')
  nativeSelected=state!=='sample'
  browserLost=false
  txt('cameraStatus',nativeSelected?'Mac camera':'Stage photo')
 }
 const token=++camVersion
 if(!data){
  const previous=source
  source=state
  camera=null
  if(source==='sample'&&previous==='sample')return
  blockCamera()
  if(source==='sample')previewCamera()
  if(source==='lost'){
   log('Mac camera lost')
   window.notifyTeam?.('Camera disconnected')
  }
  return
 }
 // Ignore late frames after an explicit stop or disconnect.
 if(source!=='waiting'&&source!=='connected')return
 const image=new Image()
 image.onload=()=>{
  if(token!==camVersion)return
  camera=image
  if(source==='waiting'){
   source='connected'
   previewCamera()
   refresh()
  }
 }
 image.onerror=()=>{
  if(token===camVersion&&source==='connected'){
   source='waiting'
   camera=null
   blockCamera()
  }
 }
 image.src=data
}
/*__DEVICES__*/
/*__QR__*/
/*__BLACKMAGIC__*/
/*__IPHONE__*/
/*__RECORDING__*/
const recording=createRecorder()
let youtube=null
/*__YOUTUBE__*/
window.studio={go,draw,arm,fault,cameraNotice,openOutput,roomState:()=>({scene:room,text:roomText}),lyrics(s){
 lyric=s
 if(!s){roomText='';if(rules[preview]?.[1])pending='';if(rules[program]?.[1])liveText=''}
},cue(s){
 roomCue(s,lyric)
 let result='Room only · link off'
 if(rules[s]?.[1]){
  if(program===s&&['Worship','Slides','Slides + Cam'].includes(s)){
   liveText=lyric
   result='Program updated'
  }else{
   pending=lyric
   pick(s,false)
   result=s+' ready in Studio'
  }
 }
 refresh()
 toast(result)
 log('Present · '+s)
 return result
}}
function showHeading(){
 name=window.setupDraft?.().title||'ONE80 Saturday Night'
 if(phase==='idle')txt('eventName',name)
}
window.addEventListener('draftchange',showHeading)
showHeading()
const preferences='180.live.switcher.v1'
function saveSettings(){
 try{localStorage.setItem(preferences,JSON.stringify({rules,frames,transition}))}
 catch{toast('Settings apply to this tab only. Browser storage unavailable.')}
}
try{
 const saved=JSON.parse(localStorage.getItem(preferences))
 if(saved){
  saved.frames?.forEach((f,i)=>{
   if(frames[i]&&Array.isArray(f)&&f.length===3&&f.every((v,j)=>Number.isFinite(v)&&v>=(j?0:1)&&v<=(j?1:2)))frames[i]=f
  })
  sliders()
  for(const row of [...$('links').rows].slice(1)){
   const scene=row.cells[0].textContent
   row.querySelectorAll('input').forEach((input,i)=>{
    const value=saved.rules?.[scene]?.[i]
    if(typeof value==='boolean')input.checked=rules[scene][i]=value
   })
  }
  if(saved.transition===true)$('fade').click()
 }
}catch{toast('Could not load switcher settings. Check framing and scene links.')}
for(const id of ['links','zoom','pan','tilt'])$(id).addEventListener('change',saveSettings)
for(const id of ['original','cut','fade'])$(id).addEventListener('click',saveSettings)
log('Local production ready · off air');go('live');refresh();tick();setInterval(tick,40)
})()
