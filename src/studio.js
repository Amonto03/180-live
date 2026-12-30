(()=>{
'use strict'
const $=id=>document.getElementById(id),txt=(id,s)=>$(id).textContent=s,click=(id,fn)=>$(id).onclick=fn
const list=['Announcements','Countdown','Camera','Slides','Slides + Cam','Video','Worship','Standby']
const paths=['M3 9H8L20 4V20L8 15H3ZM6 16L8 21H11L10 16','M10 2H14M12 7V13L15 15M21 13A9 9 0 1 1 3 13A9 9 0 1 1 21 13','M2 6H15V18H2ZM15 10L22 6V18L15 14','M2 4H22V17H2ZM8 21H16M12 17V21','M3 5H21V19H3ZM13 12H19V17H13Z','M4 3H20V21H4ZM10 8L16 12L10 16Z','M9 17V5L20 3V15M9 17A3 3 0 1 1 3 17A3 3 0 1 1 9 17M20 15A3 3 0 1 1 14 15A3 3 0 1 1 20 15','M7 5V19M17 5V19']
const sample=new Image();sample.src='data:image/jpeg;base64,__PHOTO__'
let camera,camVersion=0,media={},urls={},page='live',preview='Camera',program='Camera',room='Standby',pShot=1,shot=0,transition=false,fadeStart=-1e4,stored=document.createElement('canvas'),name='ONE80 Saturday Night'
stored.width=960;stored.height=540
const orig=[[1,.5,.5],[1.86,.46,.15],[1.9,0,.43],[1.92,1,.43],[1.5,.51,.35]],frames=orig.map(a=>a.slice()),labels=['Wide','Center','Left','Right','Custom']
const rules={},presetBtns=[],sceneBtns=[]
let pending='We lift our voices\nin this place',lyric=pending,roomText=pending,liveText=pending
let time=0,phase='idle',paused=false,elapsed=0,record=true,sim=false,recover=false,failed=new Set(),last=performance.now(),fromPresent=false,history=[],toastId
const isCam=s=>['Worship','Camera','Slides + Cam'].includes(s)
// Keep physical availability independent of the Help simulator.
let source='sample'
const unavailable=()=>failed.has('camera')||source==='waiting'||source==='lost'
function cameraNotice(){
 if(source==='lost')return 'Camera lost · reconnect and select it in the Mac Camera menu, or choose Use Sample'
 if(source==='waiting')return 'Waiting for a picture from the Mac camera'
 if(failed.has('camera'))return 'Camera loss simulated · restore in Help'
 if(!recover)return ''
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
function drawImage(ctx,img,z=1,a=.5,b=.5){let w=img.videoWidth||img.naturalWidth,h=img.videoHeight||img.naturalHeight;if(!w||!h)return;let sw=Math.min(w,h*16/9)/z,sh=sw*9/16;ctx.drawImage(img,(w-sw)*a,(h-sh)*b,sw,sh,0,0,960,540)}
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
  let vid=scene==='Countdown'?media.intro:media.video
  if(vid&&vid.readyState>=2)drawImage(ctx,vid)
  else if(scene==='Countdown'){let e=mode==='preview'?0:elapsed;words('ONE80   /   SATURDAY NIGHT',162,30,'#89ccff');words(e>=300?'BAND INTRO':duration(300-e),345,e>=300?88:162);words('REHEARSAL',440,22)}
  else{words('Video break',277,78);words('Load a local video in Settings',344,32)}
 }else{
  if(scene==='Announcements'){drawImage(ctx,sample);rect(0,0,960,540,'#001536a8')}
  words('ONE80',275,138,'white',480,'italic 1000');rect(337,303,286,7,'#00a8ff')
  words(scene==='Announcements'?(Math.floor((sim?time:performance.now()/1000)/7)%2?'THE DOOR  •  HOBBS, NM':'SATURDAYS   /   7 PM'):scene==='Welcome'?'WELCOME':'',380,36)
 }
 if(mode==='program'&&performance.now()-fadeStart<500){ctx.globalAlpha=1-Math.max(0,performance.now()-fadeStart)/500;ctx.drawImage(stored,0,0);ctx.globalAlpha=1}
}
function duration(n){n=Math.max(0,Math.ceil(n));return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')}
function pick(s,manual=true){if(!s)return;preview=s;fromPresent=!manual;if(manual)pending=lyric;$('presets').hidden=s!=='Camera';refresh()}
function roomCue(s,text=pending){if(s==='Camera'||s==='Standby')return;room=s==='Worship'||s==='Slides + Cam'?'Slides':s;roomText=text}
function take(force=false){
 if(isCam(preview)&&(unavailable()||(force&&recover))){toast(cameraNotice());return}
 if(!force&&['armed','ads','intro'].includes(phase)){if(!confirm('Override the automatic opening and take Preview now?'))return;phase='manual';paused=false}
 if(transition){render();stored.getContext('2d').drawImage($('prog'),0,0);fadeStart=performance.now()}else fadeStart=-10000
 let old=program,oldText=liveText;[program,preview]=[preview,program]
 if(isCam(program)){[shot,pShot]=[pShot,shot];recover=false}else if(isCam(old)){pShot=shot}
 liveText=pending
 if(!fromPresent&&rules[program]?.[0]){roomCue(program);window.presentCue?.(program)}
 if(force&&program==='Camera'&&old==='Countdown')room='Standby'
 pending=oldText;fromPresent=false;elapsed=0
 for(let v of [media.intro,media.video])if(v)v.pause()
 let v=program==='Video'?media.video:program==='Countdown'?media.intro:null
 if(v){v.currentTime=0;v.play().catch(()=>toast('Playback blocked. Re-cue the clip manually.'))}
 if(program==='Countdown'){phase='intro';paused=false;preview='Camera';pShot=0}
 $('presets').hidden=preview!=='Camera'&&program!=='Camera'
 log('TAKE · '+label(program,shot));refresh()
}
function label(s,n){return s==='Camera'?s+' · '+labels[n]:s}
function refresh(){
 txt('preName',label(preview,pShot));txt('proName',label(program,shot));txt('roomLabel',room==='Standby'?'ONE80 logo':room)
 sceneBtns.forEach((b,i)=>{b.className=program===list[i]?'on':preview===list[i]?'pr':''})
 presetBtns.forEach((b,i)=>b.className=program==='Camera'&&i===shot?'on':preview==='Camera'&&i===pShot?'pr':'')
 $('recButton').hidden=!(recover&&isCam(preview)&&!unavailable())
 txt('recButton',preview==='Camera'?'Take camera live':'Take '+preview)
 const warnings=[cameraNotice(),failed.has('audio')&&'No soundboard signal',failed.has('internet')&&'Network down · retrying in simulation',window.acknowledged?.()].filter(Boolean)
 $('banner').hidden=!warnings.length
 txt('banner',warnings.join('   /   '))
 txt('audioStatus',failed.has('audio')?'No signal':'Simulated');render()
}
function render(){
 if(page!=='live')return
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
 phase='idle';paused=false;sim=false;time=0;elapsed=0
 failed.delete('internet');failed.delete('audio')
 preview='Camera';program=unavailable()||recover?'Standby':'Camera';room='Standby';shot=0;pShot=1;fromPresent=false;fadeStart=-10000;pending=lyric;txt('eventName',name);$('presets').hidden=false
 for(let v of [media.intro,media.video])if(v){v.pause();v.currentTime=0}
 document.querySelector('[data-hp=clear]')?.click();refresh()
}
function arm(opts){reset();go('live');record=opts.record;txt('eventName',opts.title);phase='armed';time=-60;log('Opening armed · '+opts.name);last=performance.now();tick()}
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
 if(phase!=='idle')time+=delta
 if(!paused&&phase==='armed'&&time>=0){sim=true;phase='ads';pick('Announcements');take(true);pick('Countdown')}
 if(!paused&&phase==='ads'&&time>=300)startIntro()
 if(phase==='intro'){
  if(media.intro){elapsed=media.intro.currentTime;if(media.intro.ended)onEnd()}
  else {elapsed+=delta;if(elapsed>=330)onEnd()}
 }
 let mins=410+Math.floor(time/60)
 txt('lclock',phase==='idle'?'Local practice':Math.floor(mins/60)%12+':'+String(mins%60).padStart(2,'0')+':'+String(Math.floor(time+3600)%60).padStart(2,'0')+' PM  ·  SIM')
 txt('lstatus',sim?(failed.has('internet')?'Retrying · ':'Stream simulated · ')+(record?'REC simulated':'REC disabled'):'No public output')
 $('hold').disabled=!['armed','ads'].includes(phase);txt('hold',paused?'▶ Resume':'Ⅱ Hold')
 txt('phase',paused?'Opening held':({idle:'Saturday opening',armed:'Opening armed',ads:'Announcement loop',intro:'Countdown + intro',manual:'Manual controls'})[phase])
 txt('phaseInfo',paused?'Press Resume when ready.':({idle:'6:50 announcements · 6:55 countdown + intro',armed:'Announcements in '+duration(-time),ads:'Countdown in '+duration(300-time),intro:(unavailable()||recover?'Standby in ':'Camera in ')+duration((media.intro?.duration||330)-elapsed)+(media.intro?' · media plays at 1×':''),manual:'Select a scene and press TAKE.'})[phase])
 txt('quick',phase==='idle'?'Try opening':'End practice')
 $('level').style.width=(failed.has('audio')?100:28+Math.sin(now/170)*7+Math.random()*8)+'%'
 if(page==='settings')draw($('cropView'),'preset',+$('framing').value)
 render()
}
click('hold',()=>{paused=!paused;log(paused?'Hold':'Resume');if(!paused&&phase==='ads')startIntro();if(!paused&&phase==='armed')time=Math.min(0,time)})
click('quick',()=>{if(phase==='idle')arm({title:name,record:true,name:'Quick practice'});else{log('Ended practice');reset()}})
click('reset',()=>{reset();log('Studio reset')});click('take',()=>take());click('recButton',()=>take())
for(let s of ['cut','fade'])click(s,()=>{transition=s==='fade';$('cut').classList.toggle('sel',!transition);$('fade').classList.toggle('sel',transition)})
click('test',()=>go('help'));click('begin',()=>go('setup'));click('notify',()=>{go('help');window.notifyTeam('Operator needs assistance')})
window.addEventListener('teamack',e=>{if(e.detail)log(e.detail);refresh()})
window.addEventListener('teamalert',e=>log('Practice alert · '+e.detail))
click('export',()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([history.slice().reverse().join('\n')],{type:'text/plain'}));a.download='180-Rehearsal.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)})
for(let k of ['photo','offer','logo','video','intro'])$(k+'File').onchange=e=>{
 let f=e.target.files[0];if(!f)return
 let u=URL.createObjectURL(f),v=k==='video'||k==='intro',a=v?document.createElement('video'):new Image()
 function ready(){if(urls[k])URL.revokeObjectURL(urls[k]);media[k]=a;urls[k]=u;toast(f.name+' ready');log(k+' file loaded')}
 if(v){a.muted=true;a.playsInline=true;a.preload='auto';a.onloadeddata=ready}else a.onload=ready
 a.onerror=()=>{URL.revokeObjectURL(u);toast('Unsupported file. Choose a different format.')};a.src=u
}
click('defaultMedia',()=>{reset();Object.values(urls).forEach(u=>URL.revokeObjectURL(u));media={};urls={};document.querySelectorAll('#settings input[type=file]').forEach(e=>e.value='');toast('Sample media restored')})
window.receiveCamera=(data,state='sample')=>{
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
window.studio={go,draw,arm,fault,cameraNotice,lyrics(s){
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
log('Rehearsal started · no external outputs');go('live');refresh();setInterval(tick,65)
})()
