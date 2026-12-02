import {t} from './locale.js?v=8';
import {startFeed,unlockAudio} from './sound.js';

class ReelError extends Error {}
const SECONDS=7.2;
const backdrop=new Image();
backdrop.src=new URL('./assets/brass-rollers.jpg',import.meta.url).href;
const landscapePlate=new Image();
landscapePlate.src=new URL('./assets/brass-wide.jpg',import.meta.url).href;
function plateFor(canvas){return canvas.width>canvas.height?landscapePlate:backdrop;}
function ease(value){const n=Math.max(0,Math.min(1,value));return n*n*(3-2*n);}
const clamp01=n=>Math.min(1,Math.max(0,n));
function feedFraction(sec){
  // A short leader and the lower exposure are already visible when the shot opens.
  // Smooth motor runs are separated by two brief mechanical hesitations.
  return .38+.21*ease(sec/1.28)+.21*ease((sec-1.44)/1.27)+.20*ease((sec-2.90)/1.38);
}
export function drawFeed(canvas,sheet,sec){
  const ctx=canvas.getContext('2d',{alpha:false});
  const wide=canvas.width>canvas.height;
  const w=wide?1600:900,h=wide?900:1600,nipY=wide?207:229,axisX=wide?800:447;
  const ratio=sheet.width/sheet.height;
  const paperW=Math.min(w*(wide?.80:.70),(wide?590:1164)*ratio),paperH=paperW/ratio;
  const fraction=feedFraction(sec),length=paperH*fraction;
  const zoom=1.38-.38*ease((sec-.42)/4.24);
  // Film starts close to the first face and eases back to a held three-frame portrait.
  ctx.save();ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
  ctx.translate(w/2,255);ctx.scale(zoom,zoom);ctx.translate(-w/2,-255);
  const seam=445,topHeight=seam*w/1024;
  if(wide){ctx.drawImage(landscapePlate,0,0,w,h);}else{
    ctx.drawImage(backdrop,0,0,1024,seam,0,0,w,topHeight);
    ctx.drawImage(backdrop,0,seam,1024,1536-seam,0,topHeight,w,h-topHeight);
  }
  ctx.beginPath();ctx.rect(0,nipY,w,h-nipY);ctx.clip();
  const release=Math.max(0,sec-4.28);
  const sway=2.8*Math.sin(sec*7)*Math.sin(Math.PI*clamp01(sec/4.28))+
             2.5*Math.sin(release*8)*Math.exp(-release*3);
  const flutter=Math.sin(sec*5.1)*Math.sin(Math.PI*clamp01(sec/4.28))+
                Math.sin(release*6.5)*Math.exp(-release*1.65);
  const lean=6*fraction+sway+flutter*3;
  const sourceY=sheet.height*(1-fraction);
  const rows=Math.ceil(length/12);
  const leftAt=t=>axisX-paperW/2-(3+flutter*3)*Math.sin(t*Math.PI)+lean*t*t;
  const widthAt=t=>paperW*(.984+.016*Math.sin(t*Math.PI*.58));
  const yAt=t=>nipY+length*t-(3.8+flutter*3)*t*t*t;
  ctx.save();
  // Cast increasingly soft offset shadows from the free end of the paper.
  ctx.beginPath();ctx.moveTo(leftAt(0),nipY);
  ctx.quadraticCurveTo(leftAt(.57),yAt(.54),leftAt(1),yAt(1));
  ctx.lineTo(leftAt(1)+widthAt(1),yAt(1)+1.7);
  ctx.quadraticCurveTo(leftAt(.56)+widthAt(.56),yAt(.54),leftAt(0)+widthAt(0),nipY);
  ctx.closePath();ctx.shadowColor='rgba(42,22,9,.56)';ctx.shadowBlur=13*canvas.width/w;
  ctx.shadowOffsetX=9*canvas.width/w;ctx.shadowOffsetY=15*canvas.height/h;
  ctx.fillStyle='#ddcbb0';ctx.fill();ctx.restore();
  // Scanlines follow a very slight bow, leaving the exposed faces undistorted.
  for(let row=0;row<rows;row++){
    const t=row/rows,dY=yAt((row+1)/rows)-yAt(t);
    const sy=sourceY+t*(sheet.height-sourceY),sh=(sheet.height-sourceY)/rows;
    const tilt=(.005+flutter*.008)*t*t;
    ctx.save();ctx.translate(leftAt(t),yAt(t));
    ctx.transform(1,tilt,0,1,0,0);
    ctx.drawImage(sheet,0,sy,sheet.width,sh,0,0,widthAt(t),dY+.6);
    ctx.restore();
  }
  ctx.save();ctx.clip();
  const rollerShadow=ctx.createLinearGradient(0,nipY,0,nipY+40);
  rollerShadow.addColorStop(0,'rgba(32,19,7,.53)');rollerShadow.addColorStop(.33,'rgba(48,30,12,.13)');rollerShadow.addColorStop(1,'rgba(48,30,12,0)');
  ctx.fillStyle=rollerShadow;ctx.fillRect(axisX-paperW*.55,nipY,paperW*1.1,40);
  const bend=ctx.createLinearGradient(0,nipY,0,nipY+length);
  bend.addColorStop(0,'rgba(255,249,230,0)');bend.addColorStop(.64,'rgba(255,249,230,.013)');
  bend.addColorStop(.89,'rgba(255,249,230,.045)');bend.addColorStop(1,'rgba(83,55,24,.072)');
  ctx.fillStyle=bend;ctx.fillRect(axisX-paperW*.55,nipY,paperW*1.1,length);
  ctx.restore();ctx.restore();
}
function animate(canvas,sheet,signal,progress){
  return new Promise((resolve,reject)=>{
    let handle=0,start=performance.now();
    const abort=()=>{cancelAnimationFrame(handle);reject(new DOMException('Stopped','AbortError'));};
    if(signal.aborted){abort();return;}
    signal.addEventListener('abort',abort,{once:true});
    function frame(now){
      const seconds=Math.min(SECONDS,(now-start)/1000);
      drawFeed(canvas,sheet,seconds);progress?.(seconds/SECONDS);
      if(seconds<SECONDS)handle=requestAnimationFrame(frame);
      else{signal.removeEventListener('abort',abort);resolve();}
    }
    frame(start);
  });
}
function mimeOptions(sound){
  if(!window.MediaRecorder)return [];
  const types=sound?['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm']:['video/mp4;codecs=avc1.42E01E','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'];
  return types.filter(t=>MediaRecorder.isTypeSupported(t));
}
export async function recordFeed(canvas,sheet,{signal,sound,progress}){
  await plateFor(canvas).decode();signal.throwIfAborted();
  drawFeed(canvas,sheet,0);
  const stream=canvas.captureStream(24);
  let feed,rec,stopped;
  try{
    if(sound){await unlockAudio();signal.throwIfAborted();feed=startFeed(true,true);if(feed?.track)stream.addTrack(feed.track);}
    for(const type of mimeOptions(!!feed?.track)){
      try{
        rec=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:8000000});break;
      }catch{}
    }
    if(!rec)throw new ReelError(t('该浏览器无法录制出片视频，可用 Safari 或 Chrome 重试。','This browser could not record the reel. Try Safari or Chrome.'));
    const chunks=[];
    stopped=new Promise((resolve,reject)=>{
      rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      rec.onstop=()=>resolve(new Blob(chunks,{type:rec.mimeType}));
      rec.onerror=()=>reject(new ReelError(t('视频编码中断，请重试。','Video encoding stopped. Try again.')));
    });
    // Propagate encoder failures without waiting for the animation to finish.
    rec.start(250);
    await Promise.race([animate(canvas,sheet,signal,progress),stopped]);
    if(rec.state!=='inactive')rec.stop();
    const blob=await stopped;
    if(!blob.size)throw new ReelError(t('没有生成视频，请重试。','The video could not be created. Try again.'));
    return blob;
  }finally{
    if(rec&&rec.state!=='inactive')rec.stop();
    stream.getTracks().forEach(t=>t.stop());feed?.stop();
  }
}
export function setupReel({saveStrip,soundOn,defaultLayout,onExport=()=>{}}){
  const $=id=>document.getElementById(id),dialog=$('reelDialog'),canvas=$('reelCanvas');
  let original=null,sheet=null,layout='',task=null,feed=null,objectUrl='',busy=false;
  const canRecord=!!canvas.captureStream&&mimeOptions(false).length>0;
  function stop(){
    task?.abort();task=null;feed?.stop();feed=null;busy=false;
  }
  function buttons(){
    $('exportReel').hidden=!!objectUrl;$('movieFile').hidden=!objectUrl;
    $('reelFormats').disabled=busy;
    $('exportReel').disabled=busy||!canRecord;$('playReel').disabled=busy;
  }
  async function play(){
    stop();const active=task=new AbortController();
    await plateFor(canvas).decode();if(active.signal.aborted)return;
    $('reelStatus').textContent=canRecord?t('相纸正从滚轴下方送出。','Your strip is coming through the rollers.'):t('此浏览器可观看出片与保存相纸。','You can watch the reel and save the print in this browser.');
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){
      drawFeed(canvas,sheet,SECONDS);$('reelStatus').textContent=t('四格相纸已就绪。','Your four-frame strip is ready.');return;
    }
    if(soundOn()){await unlockAudio();if(active.signal.aborted)return;feed=startFeed(false,true);}
    try{await animate(canvas,sheet,active.signal);}finally{if(task===active){feed?.stop();feed=null;}}
    if(task===active&&canRecord)$('reelStatus').textContent=t('四格相纸已送出，可以保存了。','Your strip is ready to save.');
  }
  function errorStatus(error){if(error.name!=='AbortError')$('reelStatus').textContent=error instanceof ReelError?error.message:t('出片暂时中断，请重试。','The reel stopped. Try again.');}
  function clear(){
    stop();if(objectUrl)URL.revokeObjectURL(objectUrl);
    objectUrl='';$('movieFile').removeAttribute('href');sheet=null;original=null;buttons();
  }
  function selectLayout(next){
    stop();if(objectUrl)URL.revokeObjectURL(objectUrl);
    objectUrl='';$('movieFile').removeAttribute('href');
    layout=next;const wide=layout==='landscape';
    canvas.width=wide?1920:1080;canvas.height=wide?1080:1920;
    sheet=original;
    dialog.classList.toggle('wide',wide);
    for(const b of $('reelFormats').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.layout===layout));
    buttons();play().catch(errorStatus);
  }
  function open(next,title){
    $('reelCaption').textContent=title;if(!dialog.open)dialog.showModal();
    if(next!==original){clear();original=next;selectLayout(defaultLayout());}
    else{buttons();play().catch(errorStatus);}
  }
  $('reelFormats').onclick=e=>{const button=e.target.closest('[data-layout]');if(button&&button.dataset.layout!==layout)selectLayout(button.dataset.layout);};
  const label=()=>layout==='landscape'?t('横版','landscape'):t('竖版','portrait');
  $('stillFromReel').onclick=async()=>{
    const still=document.createElement('canvas');still.width=canvas.width;still.height=canvas.height;
    const paper=sheet,name='Last Christmas Photo Booth-'+label()+t('出片定格.png','-still.png');
    try{await plateFor(still).decode();drawFeed(still,paper,SECONDS);saveStrip(still,name);onExport();}catch(e){errorStatus(e);}
  };
  $('playReel').onclick=()=>play().catch(errorStatus);
  $('exportReel').onclick=async()=>{
    stop();busy=true;buttons();const active=task=new AbortController();
    try{
      const blob=await recordFeed(canvas,sheet,{signal:active.signal,sound:soundOn(),progress:n=>{
        $('reelStatus').textContent=t('正在生成短片 · ','Creating your reel · ')+Math.round(n*100)+'%';
      }});
      if(active.signal.aborted)return;
      objectUrl=URL.createObjectURL(blob);
      const ext=blob.type.includes('mp4')?'mp4':'webm',file=$('movieFile');
      file.href=objectUrl;file.download='Last Christmas Photo Booth-'+label()+t('出片.','-reel.')+ext;file.textContent=t('下载 ','Download ')+ext.toUpperCase()+' ↓';
      $('reelStatus').textContent=t('视频已生成，可再次下载。','Your video is ready. You can download it again.');file.hidden=false;file.click();
    }catch(e){errorStatus(e);}finally{if(task===active){busy=false;buttons();}}
  };
  $('closeReel').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{stop();buttons();});
  $('stripFromReel').onclick=()=>{saveStrip(sheet,'Last Christmas Photo Booth-'+label()+t('四格相纸.png','-photo-strip.png'));onExport();};
  $('movieFile').addEventListener('click',onExport);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&dialog.open){
    stop();buttons();$('reelStatus').textContent=t('已暂停。回到页面后可以重播或重新生成。','Paused. Return to this page to replay or create the video again.');
  }});
  return {open,clear,isExporting:()=>busy};
}
