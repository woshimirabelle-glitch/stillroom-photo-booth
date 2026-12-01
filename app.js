import {makeRenderer,makeTracker} from './portrait.js';
import {unlockAudio,tick,shutter} from './sound.js';
import {outputFrame} from './framing.js';
import {setupReel} from './reel.js';
import {setupPrintroom} from './printroom.js';
import {countSet} from './counts.js';

const $=id=>document.getElementById(id);
const poster=$('poster'),video=$('camera'),aperture=$('aperture');
let preview=$('preview'),draw,tracker,trackState='loading',points=null;
let source=poster,mode='sample',phase='idle',cameraStream=null,epoch=0;
let images=[],frameId=0,lastFrame=-1,lastDetect=-Infinity,lastVideoTime=-1;
let captureTimer=0,flashTimer=0,lastSecond=-1,deadline=0,flashStarted=false;
let framing='',manualPose=false;
const devicePortrait=matchMedia('(orientation: portrait) and (max-width: 900px)');
let formatChosen=false,comparing=false,finishedSheet=null;
const settings={tone:'warm',time:10,beauty:55,mirror:false,format:devicePortrait.matches?'portrait':'landscape'};
const pressed=(button,value)=>button.setAttribute('aria-pressed',String(value));
const message=text=>{$('notice').textContent=text;};
const primaryText=text=>{$('primary').querySelector('span').textContent=text;};
const toneStock={warm:'S · 01',silver:'S · 02',color:'S · 03'};
let partySize=1,sessionPeople=1,sessionId=null,capturedAt;
let fallback=false;
try{draw=makeRenderer(preview);}catch(error){console.warn('Portrait renderer',error);}
if(!draw){
  fallback=true;trackState='unavailable';
  const replacement=document.createElement('canvas');
  replacement.id='preview';replacement.hidden=true;preview.replaceWith(replacement);preview=replacement;
  const ctx=preview.getContext('2d');
  draw=(src,_points,opt)=>{
    const w=src.videoWidth||src.naturalWidth,h=src.videoHeight||src.naturalHeight;
    if(!w||!h)return;
    const {width,height,coverage}=outputFrame(w,h,opt.format);
    if(preview.width!==width||preview.height!==height){preview.width=width;preview.height=height;}
    ctx.fillStyle='#1b1614';ctx.fillRect(0,0,width,height);
    ctx.save();ctx.filter={warm:'sepia(.68) saturate(.75)',silver:'grayscale(1)',color:'none'}[opt.tone];
    if(opt.mirror){ctx.translate(preview.width,0);ctx.scale(-1,1);}
    const imageWidth=width/coverage;ctx.drawImage(src,(width-imageWidth)/2,0,imageWidth,height);ctx.restore();
  };
}
function beautyStatus(){
  let label='颧面柔光 · 鼻梁明暗 · 下颌层次';
  if(trackState==='unavailable')label='当前浏览器仅使用胶片色调';
  else if(!settings.beauty)label='已关闭骨相美';
  else if(trackState==='loading')label='正在准备本机骨相美…';
  else if(mode==='camera'&&cameraStream&&!points)label='等待面部进入画面';
  if(comparing)label='对比中 · 原脸，保持当前胶片色调';
  $('compare').disabled=trackState!=='ready'||!['idle','ready'].includes(phase);
  if($('beautyNote').textContent!==label)$('beautyNote').textContent=label;
  $('beauty').disabled=trackState==='unavailable'||phase==='done';
}
function detect(now,force=false){
  if(!tracker||(!force&&now-lastDetect<165))return;
  lastDetect=now;
  try{points=tracker(source);}catch(error){console.warn('Face tracking',error);points=null;tracker=null;trackState='unavailable';}
  if(mode==='camera'){
    const height=points?Math.abs(points[152].y-points[10].y):0;
    const close=height>(framing==='close'?.30:.33);
    const next=points?(close?'close':'wide'):'unknown';
    if(next!==framing){
      framing=next;
      if(phase==='ready')message(close?'脸离镜头有点近。按下开始后，往后挪到腰线入镜。':'头顶对齐上方参考线，下方看到腰线就可以拍了。');
    }
    if(phase==='aligning'&&next==='wide')beginPose();
  }
  beautyStatus();
}
function paint(redetect=false){
  if(source===video&&(!video.videoWidth||video.readyState<2))return false;
  if(source===poster&&!poster.naturalWidth)return false;
  if(redetect)detect(performance.now(),true);
  draw(source,points,comparing?{...settings,beauty:0}:settings);
  const ratio=preview.width/preview.height;
  aperture.style.aspectRatio=preview.width+'/'+preview.height;
  aperture.closest('.film').classList.toggle('portrait',ratio<1);
  preview.hidden=false;poster.hidden=true;return true;
}
function loop(now){
  if(!cameraStream)return;
  if(now-lastFrame>=32&&video.readyState>=2&&video.currentTime!==lastVideoTime){
    lastFrame=now;lastVideoTime=video.currentTime;
    detect(now);paint();
  }
  frameId=requestAnimationFrame(loop);
}
const sampleReady=poster.decode().catch(()=>{});
sampleReady.then(()=>{if(source===poster&&phase!=='done'){paint();}});
if(!fallback)makeTracker().then(ready=>{
  tracker=ready;trackState='ready';
  if(phase!=='done')paint(true);
  beautyStatus();
}).catch(error=>{console.warn('Local model unavailable',error);trackState='unavailable';beautyStatus();});
beautyStatus();
function update(){
  const shot=images.length+1,sample=mode==='sample';
  const words={
    idle:['样片预览','开启相机','用样片试拍'],
    opening:['正在连接相机…','正在开启…','取消'],
    ready:[sample?'样片试拍 · 已准备':'实时取景 · 确认头顶和腰线','开始拍四张',sample?'返回':'关闭相机'],
    aligning:['等待半身入镜','按当前构图拍','结束本组'],
    counting:[(sample?'样片试拍':'拍摄中')+' · 第 '+shot+' 张','暂停拍摄','结束本组'],
    paused:['已暂停 · 第 '+shot+' 张','继续拍摄','结束本组'],
    done:[sample?'样片试拍完成':'本组已拍好',sample?'开启我的相机':'再拍一组',sample?'再试一次样片':'返回取景台']
  }[phase];
  $('status').textContent=words[0];primaryText(words[1]);$('secondary').textContent=words[2];
  $('primary').disabled=phase==='opening';$('total').textContent=String(images.length);
  $('filmNo').textContent=String(Math.min(4,Math.max(1,phase==='done'?4:shot))).padStart(2,'0');
  $('tones').disabled=phase==='done';$('timers').disabled=['aligning','counting','paused','done'].includes(phase);
  $('formats').disabled=['aligning','counting','paused','done'].includes(phase);
  $('openReel').disabled=['aligning','counting','paused','opening'].includes(phase);
  $('people').disabled=$('countMe').disabled=['counting','aligning','paused','done'].includes(phase);
  $('reelLabel').textContent=finishedSheet?'查看本组相纸和取片视频':paperRoom.hasSession()?'继续选纸':'预览四款相纸';
  $('countdown').hidden=phase!=='counting'&&phase!=='paused';
  $('mobileControl').hidden=!['idle','ready','aligning','counting','paused'].includes(phase);
  $('mobileControl').textContent=phase==='idle'?'开启相机':phase==='ready'?'开始拍四张':phase==='aligning'?'按当前构图拍':phase==='paused'?'继续':'暂停';
  $('bodyGuide').hidden=mode!=='camera'||!['ready','aligning','counting','paused'].includes(phase);
  beautyStatus();
}
function clearTiming(){
  clearTimeout(captureTimer);clearTimeout(flashTimer);$('flashLight').classList.remove('on');
}
function releaseCamera(){
  cancelAnimationFrame(frameId);
  if(cameraStream){const closing=cameraStream;cameraStream=null;for(const track of closing.getTracks())track.stop();}
  video.pause();video.srcObject=null;lastVideoTime=-1;
}
function sampleView(){
  source=poster;settings.mirror=false;points=null;
  aperture.style.aspectRatio='1.5';paint(true);
}
function showIdle(note=''){
  epoch++;clearTiming();releaseCamera();
  mode='sample';phase='idle';sampleView();message(note);update();
}
async function openCamera(){
  clearTiming();releaseCamera();const id=++epoch;
  phase='opening';message('在浏览器提示中允许使用摄像头。');update();
  let acquired;
  try{
    if(!navigator.mediaDevices?.getUserMedia)throw Error('secure');
    acquired=await navigator.mediaDevices.getUserMedia({audio:false,video:{
      facingMode:{ideal:'user'},width:{ideal:1920},resizeMode:{ideal:'none'}
    }});
    if(id!==epoch){acquired.getTracks().forEach(t=>t.stop());return;}
    const track=acquired.getVideoTracks()[0];
    const zoom=track.getCapabilities?.().zoom;
    if(Number.isFinite(zoom?.min)&&track.getSettings().zoom!==zoom.min){
      try{await track.applyConstraints({advanced:[{zoom:zoom.min}]});}catch{}
    }
    if(id!==epoch){acquired.getTracks().forEach(t=>t.stop());return;}
    cameraStream=acquired;video.srcObject=acquired;await video.play();
    if(id!==epoch)return;
    if(!video.videoWidth)throw Error('frame');
    mode='camera';source=video;settings.mirror=acquired.getVideoTracks()[0].getSettings().facingMode!=='environment';
    points=null;lastDetect=-Infinity;
    acquired.getVideoTracks()[0].addEventListener('ended',()=>{if(cameraStream===acquired)showIdle('相机连接已断开，可以重新开启。');},{once:true});
    phase='ready';framing='';message('先往后坐到腰线入镜。准备好后，点「开始拍四张」。');
    paint(true);frameId=requestAnimationFrame(loop);update();
    if(matchMedia('(max-width:740px)').matches)aperture.scrollIntoView({block:'center'});
  }catch(error){
    if(id!==epoch)return;
    const notes={NotAllowedError:'摄像头权限未开启。请在浏览器地址栏允许摄像头后重试，或先用样片试拍。',NotFoundError:'没有找到摄像头。接好设备后重试，或先用样片试拍。',NotReadableError:'摄像头暂时无法读取。请关闭占用相机的应用后重试。',secure:'请用本地启动器打开自拍亭，或在 HTTPS 地址使用相机。'};
    showIdle(notes[error.name]||notes[error.message]||'相机暂时无法开启，可以重试或用样片试拍。');
  }
}
function startDemo(){
  epoch++;releaseCamera();clearTiming();mode='sample';phase='ready';sampleView();
  message('正在使用示范照片。可先试听快门、试调色，再保存样张。');update();
}
function startSet(){
  if(!paint(true))return;
  comparing=false;finishedSheet=null;reel.clear();paperRoom.reset();images=[];$('results').hidden=true;
  sessionPeople=partySize;sessionId=mode==='camera'&&$('countMe').checked&&crypto.randomUUID?crypto.randomUUID():null;capturedAt=new Date();
  requestPose();
  if(matchMedia('(max-width:740px)').matches)aperture.scrollIntoView({block:'center'});
}
function requestPose(){
  manualPose=false;
  if(mode==='camera'&&tracker&&framing==='close'){
    clearTiming();phase='aligning';
    message('往后挪，直到肩膀、手和腰线入镜。距离合适后自动开始倒计时。');update();return;
  }
  beginPose();
}
function beginPose(){
  message('');
  clearTiming();phase='counting';lastSecond=-1;flashStarted=false;
  deadline=performance.now()+settings.time*1000;
  $('poseLabel').textContent='第 '+(images.length+1)+' 张 / 共 4 张';update();step();
}
function step(){
  if(phase!=='counting')return;
  const remaining=deadline-performance.now(),second=Math.max(1,Math.ceil(remaining/1000));
  if(remaining<=0){
    if(!paint(true)){showIdle('画面中断，请重新开启相机。');return;}
    if(mode==='camera'&&tracker&&framing==='close'&&!manualPose){requestPose();return;}
    const image=takeFrame();images.push({image});
    if($('sound').checked)shutter();
    flashTimer=setTimeout(()=>$('flashLight').classList.remove('on'),120);
    $('seconds').textContent='✓';$('total').textContent=String(images.length);
    if(images.length===4){
      phase='done';releaseCamera();$('results').hidden=false;
      countSet(sessionId,sessionPeople);paperRoom.start(images,capturedAt);
      message('四张已拍好。选好相纸，就可以出片。');update();
      return;
    }
    $('poseLabel').textContent='换个姿势';captureTimer=setTimeout(requestPose,1050);return;
  }
  if(second!==lastSecond){$('seconds').textContent=String(second);lastSecond=second;if(second<=3&&$('sound').checked)tick();}
  if(!flashStarted&&remaining<=190){flashStarted=true;if($('flash').checked)$('flashLight').classList.add('on');}
  captureTimer=setTimeout(step,Math.min(55,Math.max(1,remaining)));
}
function pause(){
  clearTiming();phase='paused';$('seconds').textContent='Ⅱ';$('poseLabel').textContent='准备好再继续';update();
}
function runPrimary(){
  if($('sound').checked)unlockAudio();
  if(phase==='idle'||phase==='done')openCamera();
  else if(phase==='ready')startSet();
  else if(phase==='counting')pause();
  else if(phase==='aligning'){manualPose=true;beginPose();}
  else if(phase==='paused')requestPose();
}
function runSecondary(){
  if($('sound').checked)unlockAudio();
  if(phase==='idle'||(phase==='done'&&mode==='sample'))startDemo();
  else showIdle(paperRoom.hasSession()?'本组相纸仍可查看。':'');
}
function takeFrame(){
  const result=document.createElement('canvas'),ctx=result.getContext('2d');
  // The frame is inset so exported singles retain the chosen aspect ratio exactly.
  result.width=preview.width;result.height=preview.height;
  ctx.drawImage(preview,0,0);return result;
}
function saveSheet(sheet,filename='Stillroom-triptych.png'){
  if(!sheet)return;
  const link=document.createElement('a');link.href=sheet.toDataURL('image/png');link.download=filename;link.click();
}
const reel=setupReel({saveStrip:saveSheet,defaultLayout:()=>preview.width>preview.height?'landscape':'portrait',soundOn:()=>$('sound').checked});
const paperRoom=setupPrintroom({
  onSeal:(sheet,style)=>{
    finishedSheet=sheet;images=[];if(phase==='done')countSet(sessionId,sessionPeople,style);
    message('本组已定稿。可以保存或分享。');update();
  },
  onReel:sheet=>reel.open(sheet,'四格相纸 · 取片口')
});
$('retakePaper').onclick=()=>{$('paperDialog').close();openCamera();};
$('people').onclick=e=>{
  const button=e.target.closest('[data-people]');if(!button)return;
  partySize=Number(button.dataset.people);for(const b of $('people').querySelectorAll('button'))pressed(b,b===button);
  if(!formatChosen)setFormat(partySize===2?'native':devicePortrait.matches?'portrait':'landscape');
  if(partySize===2)message('两人并肩站好，确认两侧肩膀和手势都在取景框内。');
};
$('openReel').onclick=async()=>{
  if(paperRoom.hasSession()){paperRoom.open();return;}
  const id=epoch;
  try{
    const photos=await Promise.all([poster,...['pose-two','pose-three'].map(name=>{
      const image=new Image();image.src='./assets/'+name+'.jpg';return image;
    })].map(async image=>{await image.decode();return image;}));
    if(id!==epoch||!['idle','ready','done'].includes(phase))return;
    const last=document.createElement('canvas');last.width=photos[0].width||photos[0].naturalWidth;last.height=Math.round(last.width*photos[0].naturalHeight/photos[0].naturalWidth);
    const c=last.getContext('2d');c.translate(last.width,0);c.scale(-1,1);c.drawImage(photos[0],0,0,last.width,last.height);
    paperRoom.start([...photos,last],new Date());
  }catch{message('样片没有载入，可以重新打开。');}
};
function setFormat(value){
  settings.format=value;
  for(const btn of $('formats').querySelectorAll('button'))pressed(btn,btn.dataset.format===value);
  if(phase!=='done')paint();
}
$('formats').onclick=event=>{const opt=event.target.closest('[data-format]');if(opt){formatChosen=true;setFormat(opt.dataset.format);}};
devicePortrait.addEventListener('change',()=>{if(!formatChosen&&['idle','ready'].includes(phase))setFormat(partySize===2?'native':devicePortrait.matches?'portrait':'landscape');});
setFormat(settings.format);
function compare(active){
  comparing=active;$('compare').classList.toggle('held',active);beautyStatus();if(phase!=='done')paint();
}
$('compare').onpointerdown=e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);compare(true);};
for(const event of ['pointerup','pointercancel','lostpointercapture','blur'])$('compare').addEventListener(event,()=>{if(comparing)compare(false);});
$('compare').onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();compare(true);}};
$('compare').onkeyup=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();compare(false);}};
let localTrack='';
function showPlayer(){
  if($('musicSlot').firstChild||localTrack)return;
  const player=document.createElement('iframe');player.title='Spotify · Wham! · Last Christmas';
  player.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';
  player.src='https://open.spotify.com/embed/track/6wn2nmFn3wDuiMldRiuRuL?theme=0';$('musicSlot').append(player);
}
function openMusic(){showPlayer();if(!$('music').open)$('music').showModal();}
$('musicOpen').onclick=openMusic;$('reelMusic').onclick=openMusic;
$('musicClose').onclick=$('musicBack').onclick=()=>$('music').close();
$('musicFile').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  if(localTrack)URL.revokeObjectURL(localTrack);localTrack=URL.createObjectURL(file);
  $('musicSlot').replaceChildren();const player=$('localMusic');player.src=localTrack;player.hidden=false;
  try{await player.play();}catch{player.focus();}
  $('musicOpen').querySelector('span').textContent='♫　'+file.name;
  $('musicOpen').querySelector('small').textContent='本机音乐';
  $('restoreMusic').hidden=false;
};
$('restoreMusic').onclick=()=>{
  const player=$('localMusic');player.pause();player.removeAttribute('src');player.load();player.hidden=true;
  if(localTrack)URL.revokeObjectURL(localTrack);localTrack='';$('musicFile').value='';
  $('musicOpen').querySelector('span').textContent='♫　Last Christmas';
  $('musicOpen').querySelector('small').textContent='Wham!　▸';$('restoreMusic').hidden=true;showPlayer();
};
$('tones').onclick=event=>{
  const choice=event.target.closest('[data-tone]');if(!choice)return;
  settings.tone=choice.dataset.tone;$('stock').textContent=toneStock[settings.tone];
  for(const btn of $('tones').querySelectorAll('button'))pressed(btn,btn===choice);
  paint();
};
$('timers').onclick=event=>{
  const choice=event.target.closest('[data-time]');if(!choice)return;
  settings.time=Number(choice.dataset.time);for(const btn of $('timers').querySelectorAll('button'))pressed(btn,btn===choice);
};
$('beauty').oninput=()=>{settings.beauty=Number($('beauty').value);$('amount').textContent=settings.beauty+'%';paint(true);beautyStatus();};
$('audition').onclick=async()=>{await unlockAudio();shutter();};
$('sound').onchange=()=>{if($('sound').checked)unlockAudio();};
$('primary').onclick=runPrimary;$('secondary').onclick=runSecondary;
const mobileControl=document.createElement('button');mobileControl.id='mobileControl';mobileControl.onclick=runPrimary;mobileControl.hidden=true;aperture.append(mobileControl);
$('guideOpen').onclick=()=>{if(phase==='counting'||phase==='aligning')pause();$('guide').showModal();};
for(const btn of $('guide').querySelectorAll('button'))btn.onclick=()=>$('guide').close();
$('guide').onclick=event=>{if(event.target===$('guide'))$('guide').close();};
document.addEventListener('visibilitychange',()=>{if(document.hidden){
  if(phase==='counting'||phase==='aligning')pause();
  if(phase==='opening')showIdle();
}});
window.addEventListener('pagehide',()=>{epoch++;clearTiming();releaseCamera();});
window.addEventListener('pageshow',e=>{if(e.persisted)showIdle();});

function setupScreenWakeLock(){
  const toggle=$('keepAwake'),status=$('awakeStatus');
  if(!navigator.wakeLock?.request){
    toggle.checked=false;toggle.disabled=true;status.textContent='浏览器未支持';return;
  }
  let held=null,requesting=false,leaving=false;
  const wanted=()=>toggle.checked&&!document.hidden&&!leaving;
  async function sync(){
    if(!wanted()){
      status.textContent=toggle.checked?'已暂停':'';
      const previous=held;held=null;
      if(previous&&!previous.released)await previous.release().catch(()=>{});
      return;
    }
    if(requesting||(held&&!held.released))return;
    requesting=true;status.textContent='正在开启';
    try{
      const lock=await navigator.wakeLock.request('screen');
      if(!wanted()){void lock.release().catch(()=>{});return;}
      held=lock;
      const onRelease=()=>{
        if(held!==lock)return;
        held=null;if(wanted())status.textContent='已暂停，点按页面重试';
      };
      lock.addEventListener('release',onRelease,{once:true});
      if(lock.released)onRelease();else status.textContent='已生效';
    }catch{
      if(wanted())status.textContent='暂未生效，点按页面重试';
    }finally{requesting=false;}
  }
  toggle.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  document.addEventListener('click',event=>{if(event.target!==toggle&&wanted()&&!held)void sync();});
  window.addEventListener('pagehide',()=>{leaving=true;void sync();});
  window.addEventListener('pageshow',()=>{leaving=false;void sync();});
  void sync();
}
setupScreenWakeLock();
update();
