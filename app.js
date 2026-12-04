import {t} from './locale.js?v=8';
import {makeRenderer,makeTracker,make2DRenderer} from './portrait.js?v=8';
import {unlockAudio,tick,shutter} from './sound.js';
import {setupReel} from './reel.js?v=14';
import {setupPrintroom} from './printroom.js?v=14';
import {countSet} from './counts.js';

const $=id=>document.getElementById(id);
const poster=$('poster'),video=$('camera'),aperture=$('aperture');
let preview=$('preview'),draw,tracker,trackState='loading',points=null;
let source=poster,mode='sample',phase='idle',cameraStream=null,epoch=0;
let images=[],frameId=0,lastFrame=-1,lastDetect=-Infinity,lastVideoTime=-1;
let captureTimer=0,flashTimer=0,lastSecond=-1,deadline=0,flashStarted=false;
let framing='';
let currentLens='user',currentDevice='',lensHint='',switching=false;
const devicePortrait=matchMedia('(orientation: portrait) and (max-width: 900px)');
let formatChosen=false,comparing=false,finishedSheet=null;
const settings={tone:'warm',time:5,beauty:55,mirror:false,format:devicePortrait.matches?'portrait':'landscape'};
const pressed=(button,value)=>button.setAttribute('aria-pressed',String(value));
const message=text=>{$('notice').textContent=text;};
const primaryText=text=>{$('primary').querySelector('span').textContent=text;};
const toneStock={warm:'01',silver:'02',color:'03',daylight:'04',tungsten:'05',fade:'06',chrome:'07'};
let partySize=1,sessionPeople=1,sessionId=null,capturedAt;
let fallback=false;
try{draw=makeRenderer(preview);}catch(error){console.warn('Portrait renderer',error);}
if(!draw){
  fallback=true;trackState='unavailable';
  const replacement=document.createElement('canvas');
  replacement.id='preview';replacement.hidden=true;preview.replaceWith(replacement);preview=replacement;
  draw=make2DRenderer(preview);
}
function beautyStatus(){
  let label=t('颧面柔光 · 鼻梁明暗 · 下颌层次','Soft cheek highlights · Nose and jaw definition');
  if(trackState==='unavailable')label=t('当前浏览器仅使用胶片色调','Film colour only in this browser');
  else if(!settings.beauty)label=t('已关闭骨相美','Contour lighting is off');
  else if(trackState==='loading')label=t('正在准备本机骨相美…','Preparing contour lighting on your device…');
  else if(mode==='camera'&&cameraStream&&!points)label=t('等待面部进入画面','Move your face into the frame');
  if(comparing)label=t('对比中 · 原脸，保持当前胶片色调','Original features · Same film colour');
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
      if(phase==='ready')message(close?t('想拍半身，可以再坐远一点，让腰线入镜。','For a waist-up portrait, sit a little further back until your waist is in the frame.'):t('头顶对齐上方参考线，下方看到腰线就可以拍了。','Line up the top of your head with the upper guide and keep your waist in view.'));
    }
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
sampleReady.then(()=>{
  if(!poster.naturalWidth)return;
  const tile=document.createElement('canvas');
  tile.width=192;tile.height=108;
  const cropHeight=Math.min(poster.naturalHeight,poster.naturalWidth*tile.height/tile.width);
  tile.getContext('2d').drawImage(poster,0,(poster.naturalHeight-cropHeight)*.37,poster.naturalWidth,cropHeight,0,0,tile.width,tile.height);
  for(const button of $('tones').querySelectorAll('[data-tone]')){
    make2DRenderer(button.querySelector('canvas'))(tile,null,{tone:button.dataset.tone,format:'native',mirror:false});
  }
});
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
    idle:[t('样片预览','Sample preview'),t('开启相机','Open camera'),t('用样片试拍','Try sample photos')],
    opening:[t('正在连接相机…','Connecting to the camera…'),t('正在开启…','Opening…'),t('取消','Cancel')],
    ready:[sample?t('样片试拍 · 已准备','Sample session · Ready'):t('实时取景 · 确认头顶和腰线','Live camera · Check your headroom and waistline'),t('开始自动连拍','Take four photos'),sample?t('返回','Back'):t('关闭相机','Close camera')],
    counting:[(sample?t('样片试拍','Sample session'):t('拍摄中','Taking photos'))+t(' · 第 '+shot+' 张',' · Shot '+shot+' of 4'),t('暂停拍摄','Pause session'),t('结束本组','End session')],
    paused:[t('已暂停 · 第 '+shot+' 张','Paused · Shot '+shot+' of 4'),t('继续拍摄','Resume session'),t('结束本组','End session')],
    done:[sample?t('样片试拍完成','Sample session complete'):t('本组已拍好','Four photos taken'),sample?t('开启我的相机','Open my camera'):t('再拍一组','Take another set'),sample?t('再试一次样片','Try the samples again'):t('返回取景台','Back to the booth')]
  }[phase];
  $('status').textContent=words[0];primaryText(words[1]);$('secondary').textContent=words[2];
  const tools=$('cameraTools'),flip=$('flipCamera');
  tools.hidden=!(switching||(mode==='camera'&&['ready','paused','counting'].includes(phase)));
  flip.disabled=phase!=='ready';
  $('lensLabel').textContent=switching?t('切换镜头中…','Switching camera…'):lensHint||(currentLens==='environment'?t('后置镜头','Rear camera'):t('自拍镜头','Selfie camera'));
  flip.textContent=currentLens==='environment'?t('切换到自拍','Switch to selfie'):t('切换到后置','Switch to rear');
  $('primary').disabled=phase==='opening';$('total').textContent=String(images.length);
  $('filmNo').textContent=String(Math.min(4,Math.max(1,phase==='done'?4:shot))).padStart(2,'0');
  $('tones').disabled=phase==='done';$('timers').disabled=['counting','paused','done'].includes(phase);
  $('formats').disabled=['counting','paused','done'].includes(phase);
  $('openReel').disabled=['counting','paused','opening'].includes(phase);
  $('people').disabled=$('countMe').disabled=['counting','paused','done'].includes(phase);
  $('reelLabel').textContent=finishedSheet?t('查看本组相纸和取片视频','View your print and reel'):paperRoom.hasSession()?t('继续选纸','Continue choosing paper'):t('预览五款相纸','Preview the five paper styles');
  $('countdown').hidden=phase!=='counting'&&phase!=='paused';
  $('mobileControl').hidden=!['idle','ready','counting','paused'].includes(phase);
  $('mobileControl').textContent=phase==='idle'?t('开启相机','Open camera'):phase==='ready'?t('开始自动连拍','Take four photos'):phase==='paused'?t('继续','Resume'):t('暂停','Pause');
  $('bodyGuide').hidden=mode!=='camera'||!['ready','counting','paused'].includes(phase);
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
  epoch++;switching=false;clearTiming();releaseCamera();
  mode='sample';phase='idle';sampleView();message(note);update();
}
function namedLens(label=''){
  if(/back|rear|environment|后置|後置/i.test(label))return 'environment';
  if(/front|user facing|selfie|前置/i.test(label))return 'user';
  return '';
}
async function requestLens(lens,previous,id){
  const media=navigator.mediaDevices;
  if(!media?.getUserMedia)throw Error('secure');
  const request=selector=>media.getUserMedia({audio:false,video:{
    ...selector,width:{ideal:1920},resizeMode:{ideal:'none'}
  }});
  if(!previous)return request({facingMode:{ideal:lens}});
  // Release the active stream before acquiring a different lens on mobile Safari.
  let candidate;
  try{
    candidate=await request({facingMode:{exact:lens}});
    const track=candidate.getVideoTracks()[0],info=track.getSettings();
    const reported=info.facingMode||namedLens(track.label);
    if((reported&&reported!==lens)||(!reported&&previous.device&&info.deviceId===previous.device)){
      candidate.getTracks().forEach(track=>track.stop());
    }else if(reported===lens||(info.deviceId&&info.deviceId!==previous.device)||media.getSupportedConstraints?.().facingMode){
      return candidate;
    }else candidate.getTracks().forEach(track=>track.stop());
  }catch(error){
    if(!['NotFoundError','OverconstrainedError','ConstraintNotSatisfiedError'].includes(error.name))throw error;
  }
  if(id!==epoch)throw Error('cancelled');
  const cameras=(await media.enumerateDevices?.()||[]).filter(d=>d.kind==='videoinput'&&d.deviceId);
  const other=cameras.filter(d=>d.deviceId!==previous.device);
  const device=other.find(d=>namedLens(d.label)===lens)||
    (previous.device&&cameras.length===2&&other.length===1&&!namedLens(other[0].label)?other[0]:null);
  if(id!==epoch||!device)throw Error('lens');
  const alternate=await request({deviceId:{exact:device.deviceId}});
  const track=alternate.getVideoTracks()[0],info=track.getSettings();
  const side=info.facingMode||namedLens(track.label);
  if((info.deviceId&&info.deviceId!==device.deviceId)||(side&&side!==lens)){
    alternate.getTracks().forEach(track=>track.stop());throw Error('lens');
  }
  return alternate;
}
async function openCamera(lens=currentLens,previous=null,recovery=null){
  clearTiming();releaseCamera();const id=++epoch;
  switching=!!(previous||recovery);lensHint='';
  phase='opening';message(switching?'':t('在浏览器提示中允许使用摄像头。','Allow camera access when your browser asks.'));update();
  let acquired;
  try{
    acquired=recovery?.device
      ?await navigator.mediaDevices.getUserMedia({audio:false,video:{deviceId:{exact:recovery.device},width:{ideal:1920},resizeMode:{ideal:'none'}}})
      :await requestLens(lens,previous,id);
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
    const info=track.getSettings();
    currentLens=info.facingMode||namedLens(track.label)||lens;currentDevice=info.deviceId||'';
    mode='camera';source=video;settings.mirror=currentLens!=='environment';switching=false;
    if(recovery)lensHint=recovery.note;
    points=null;lastDetect=-Infinity;
    acquired.getVideoTracks()[0].addEventListener('ended',()=>{if(cameraStream===acquired)showIdle(t('相机连接已断开，可以重新开启。','The camera disconnected. Open it again to continue.'));},{once:true});
    phase='ready';framing='';message(t('先往后坐到腰线入镜。准备好后，点「开始自动连拍」。','Sit back until your waist is in view. When you are ready, tap “Take four photos”.'));
    paint(true);frameId=requestAnimationFrame(loop);update();
    if(matchMedia('(max-width:740px)').matches)aperture.scrollIntoView({block:'center'});
  }catch(error){
    if(id!==epoch)return;
    if(acquired&&acquired!==cameraStream)acquired.getTracks().forEach(track=>track.stop());
    if(previous&&error.name!=='NotAllowedError'){
      const unavailable=lens==='environment'?t('后置镜头不可用','Rear camera unavailable'):t('自拍镜头不可用','Selfie camera unavailable');
      const active=previous.lens==='environment'?t('正在使用后置镜头','Using rear camera'):t('正在使用原镜头','Using original camera');
      return openCamera(previous.lens,null,{...previous,note:unavailable+' · '+active});
    }
    const notes={NotAllowedError:t('摄像头权限未开启。请在浏览器地址栏允许摄像头后重试，或先用样片试拍。','Allow camera access in your browser’s site settings and try again, or try the sample photos.'),NotFoundError:t('没有找到摄像头。接好设备后重试，或先用样片试拍。','Connect a camera and try again, or try the sample photos.'),NotReadableError:t('摄像头暂时无法读取。请关闭占用相机的应用后重试。','Another app may be using the camera. Close it and try again.'),secure:t('请用本地启动器打开自拍亭，或在 HTTPS 地址使用相机。','Open the booth with its local launcher or use its HTTPS address to access the camera.')};
    let note=notes[error.name]||notes[error.message]||t('相机暂时无法开启，可以重试或用样片试拍。','The camera could not open. Try again or use the sample photos.');
    if(/Instagram/i.test(navigator.userAgent)){
      note+=t('请从 Instagram 菜单选择用 Safari 或 Chrome 打开同一链接。',' From the Instagram menu, open this link in Safari or Chrome.');
    }
    showIdle(note);
  }
}
$('flipCamera').onclick=()=>{
  if(phase!=='ready'||mode!=='camera'||!cameraStream)return;
  openCamera(currentLens==='environment'?'user':'environment',{lens:currentLens,device:currentDevice});
};
function startDemo(){
  epoch++;releaseCamera();clearTiming();mode='sample';phase='ready';sampleView();
  message(t('正在使用示范照片。可先试听快门、试调色，再保存样张。','Try the shutter sound and film colours, then save a sample print.'));update();
}
function startSet(){
  if(!paint(true))return;
  comparing=false;finishedSheet=null;reel.clear();paperRoom.reset();images=[];$('results').hidden=true;
  $('reopenPaper').textContent=t('查看本组相纸','Open this print');
  sessionPeople=partySize;sessionId=mode==='camera'&&$('countMe').checked&&crypto.randomUUID?crypto.randomUUID():null;capturedAt=new Date();
  beginPose();
  if(matchMedia('(max-width:740px)').matches)aperture.scrollIntoView({block:'center'});
}
function beginPose(started=performance.now()){
  message('');
  phase='counting';lastSecond=-1;flashStarted=false;
  deadline=started+settings.time*1000;
  $('poseLabel').textContent=t('第 '+(images.length+1)+' 张 / 共 4 张','Shot '+(images.length+1)+' of 4');update();step();
}
function step(){
  if(phase!=='counting')return;
  const remaining=deadline-performance.now(),second=Math.max(1,Math.ceil(remaining/1000));
  if(remaining<=0){
    const shotTime=performance.now();
    if(!paint(true)){showIdle(t('画面中断，请重新开启相机。','The camera feed stopped. Open the camera again.'));return;}
    const image=takeFrame();images.push({image});
    if($('sound').checked)shutter();
    flashTimer=setTimeout(()=>$('flashLight').classList.remove('on'),120);
    $('seconds').textContent='✓';$('total').textContent=String(images.length);
    if(images.length===4){
      phase='done';releaseCamera();$('results').hidden=false;
      countSet(sessionId,sessionPeople);paperRoom.start(images,capturedAt);
      message(t('四张已拍好。选好相纸，就可以出片。','Your four photos are ready. Choose the paper for your print.'));update();
      return;
    }
    beginPose(shotTime);return;
  }
  if(second!==lastSecond){$('seconds').textContent=String(second);lastSecond=second;if(second<=3&&$('sound').checked)tick();}
  if(!flashStarted&&remaining<=190){flashStarted=true;if($('flash').checked)$('flashLight').classList.add('on');}
  captureTimer=setTimeout(step,Math.min(55,Math.max(1,remaining)));
}
function pause(){
  clearTiming();phase='paused';$('seconds').textContent='Ⅱ';$('poseLabel').textContent=t('准备好再继续','Resume when you’re ready');update();
}
function runPrimary(){
  if($('sound').checked)unlockAudio();
  if(phase==='idle'||phase==='done')openCamera();
  else if(phase==='ready')startSet();
  else if(phase==='counting')pause();
  else if(phase==='paused')beginPose();
}
function runSecondary(){
  if($('sound').checked)unlockAudio();
  if(phase==='idle'||(phase==='done'&&mode==='sample'))startDemo();
  else showIdle(paperRoom.hasSession()?t('本组相纸仍可查看。','Your print is still available here.'):'');
}
function takeFrame(){
  const result=document.createElement('canvas'),ctx=result.getContext('2d');
  // The frame is inset so exported singles retain the chosen aspect ratio exactly.
  result.width=preview.width;result.height=preview.height;
  ctx.drawImage(preview,0,0);return result;
}
function saveSheet(sheet,filename='Last Christmas Photo Booth.png'){
  if(!sheet)return;
  const link=document.createElement('a');link.href=sheet.toDataURL('image/png');link.download=filename;link.click();
}
const reel=setupReel({saveStrip:saveSheet,defaultLayout:()=>preview.width>preview.height?'landscape':'portrait',soundOn:()=>$('sound').checked,onExport:()=>paperRoom.markExported()});
const paperRoom=setupPrintroom({
  onSeal:(sheet,style)=>{
    finishedSheet=sheet;images=[];$('results').hidden=false;$('reopenPaper').textContent=t('保存本组照片','Save these photos');if(phase==='done')countSet(sessionId,sessionPeople,style);
    message(t('本组已定稿。可以保存或分享。','Your print is ready to save or share.'));update();
  },
  onReel:sheet=>reel.open(sheet,t('四格相纸 · 取片口','Four-frame strip · Print slot'))
});
// Language links navigate to a fresh document, so in-memory photos would be lost.
window.stillroomHasUnsavedSession=()=>phase==='counting'||phase==='paused'||paperRoom.hasUnsaved()||reel.isExporting();
$('languageLink')?.addEventListener('click',event=>{
  const link=event.currentTarget;
  if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||
     (link.target&&link.target!=='_self')||!window.stillroomHasUnsavedSession())return;
  const question=t('切换语言会离开本页，这组尚未保存的照片将丢失。要继续吗？','Switching languages will leave this page and discard your unsaved photos. Continue?');
  if(!window.confirm(question))event.preventDefault();
});
$('retakePaper').onclick=()=>{$('paperDialog').close();openCamera();};
$('people').onclick=e=>{
  const button=e.target.closest('[data-people]');if(!button)return;
  partySize=Number(button.dataset.people);for(const b of $('people').querySelectorAll('button'))pressed(b,b===button);
  if(!formatChosen)setFormat(partySize===2?'native':devicePortrait.matches?'portrait':'landscape');
  if(partySize===2)message(t('两人并肩站好，确认两侧肩膀和手势都在取景框内。','Stand side by side and check that both of your shoulders and hands fit in the frame.'));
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
  }catch{message(t('样片没有载入，可以重新打开。','The sample photos did not load. Open the preview again to retry.'));}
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
  $('musicOpen').querySelector('small').textContent=t('本机音乐','Local audio');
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
  settings.tone=choice.dataset.tone;$('stock').textContent='S · '+toneStock[settings.tone];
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
const mobileControl=document.createElement('button');mobileControl.id='mobileControl';mobileControl.className='primary';mobileControl.onclick=runPrimary;mobileControl.hidden=true;document.querySelector('.actions').prepend(mobileControl);
$('guideOpen').onclick=()=>{if(phase==='counting')pause();$('guide').showModal();};
for(const btn of $('guide').querySelectorAll('button'))btn.onclick=()=>$('guide').close();
$('guide').onclick=event=>{if(event.target===$('guide'))$('guide').close();};
document.addEventListener('visibilitychange',()=>{if(document.hidden){
  if(phase==='counting')pause();
  if(phase==='opening')showIdle();
}});
window.addEventListener('pagehide',()=>{epoch++;clearTiming();releaseCamera();});
window.addEventListener('pageshow',e=>{if(e.persisted)showIdle();});

function setupScreenWakeLock(){
  const toggle=$('keepAwake'),status=$('awakeStatus');
  if(!navigator.wakeLock?.request){
    toggle.checked=false;toggle.disabled=true;status.textContent=t('浏览器未支持','Unavailable in this browser');return;
  }
  let held=null,requesting=false,leaving=false;
  const wanted=()=>toggle.checked&&!document.hidden&&!leaving;
  async function sync(){
    if(!wanted()){
      status.textContent=toggle.checked?t('已暂停','Paused'):'';
      const previous=held;held=null;
      if(previous&&!previous.released)await previous.release().catch(()=>{});
      return;
    }
    if(requesting||(held&&!held.released))return;
    requesting=true;status.textContent=t('正在开启','Turning on');
    try{
      const lock=await navigator.wakeLock.request('screen');
      if(!wanted()){void lock.release().catch(()=>{});return;}
      held=lock;
      const onRelease=()=>{
        if(held!==lock)return;
        held=null;if(wanted())status.textContent=t('已暂停，点按页面重试','Paused · Tap to retry');
      };
      lock.addEventListener('release',onRelease,{once:true});
      if(lock.released)onRelease();else status.textContent=t('已生效','On');
    }catch{
      if(wanted())status.textContent=t('暂未生效，点按页面重试','Unavailable · Tap to retry');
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
