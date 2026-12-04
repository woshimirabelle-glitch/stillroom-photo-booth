import {t} from './locale.js?v=8';
import {startFeed,unlockAudio} from './sound.js';

class ReelError extends Error {}
const SECONDS=7.2;
// Fractions locate the roller opening in each original photograph.
const burgundy={file:'printer-oxblood.webp',center:765/1536,y:203/1024,width:702/1536};
const brassPortrait={file:'brass-rollers.jpg',center:447/900,y:261/1536,width:.825};
const brassLandscape={file:'brass-wide.jpg',center:.5,y:207/900,width:.86};
function housing(finish,wide){
  return finish==='brass'?(wide?brassLandscape:brassPortrait):burgundy;
}
const plates=new Map();
function machineImage(finish,wide){
  const {file}=housing(finish,wide);
  if(!plates.has(file)){
    const image=new Image();image.src=new URL('./assets/'+file,import.meta.url).href;
    plates.set(file,image);
  }
  return plates.get(file);
}
async function loadMachine(finish,canvas){
  const wide=canvas.width>canvas.height;
  const image=machineImage(finish,wide);
  try{await image.decode();}
  catch(error){plates.delete(housing(finish,wide).file);throw error;}
}
const clamp01=n=>Math.min(1,Math.max(0,n));
function ease(value){const n=clamp01(value);return n*n*(3-2*n);}
function feedFraction(sec){
  return .38+.21*ease(sec/1.28)+.21*ease((sec-1.44)/1.27)+.20*ease((sec-2.90)/1.38);
}

// The machine photograph is registered at the lower edge of its rubber roller.
// Both camera angles use the same paint, light source and physical opening.
const scenes=new Map();
function machineScene(wide,finish){
  const key=finish+'/'+wide;
  if(scenes.has(key))return scenes.get(key);
  const mouth=housing(finish,wide),machine=machineImage(finish,wide);
  const w=wide?1600:900,h=wide?900:1600;
  const slotWidth=wide?640:744,axisX=w/2;
  const nipY=finish==='brass'?(wide?168:205):(wide?121:166);
  const scene=document.createElement('canvas');
  scene.width=wide?1920:1080;scene.height=wide?1080:1920;
  const c=scene.getContext('2d',{alpha:false});
  const unit=scene.width/w,iw=machine.naturalWidth,ih=machine.naturalHeight;
  const scale=Math.max(w/(2*iw*Math.min(mouth.center,1-mouth.center)),
    nipY/(ih*mouth.y),slotWidth/(iw*mouth.width));
  const drawnWidth=iw*scale,dx=axisX-iw*mouth.center*scale;
  const dy=nipY-ih*mouth.y*scale;
  c.scale(unit,unit);c.imageSmoothingQuality='high';
  const edge=ih*mouth.y+ih*.052;
  const join=dy+edge*scale;
  // Preserve the geometry of the roller housing. Below the opening there is only enamel.
  c.drawImage(machine,0,0,iw,edge,dx,dy,drawnWidth,join-dy);
  c.drawImage(machine,0,edge,iw,ih-edge,dx,join,drawnWidth,h-join);
  const result={plate:scene,w,h,axisX,nipY,slotWidth};scenes.set(key,result);return result;
}

// Sample the full print once. Resizing each narrow row independently can leave
// hairlines across faces when a high-resolution strip moves through the rollers.
const scaledPrints=new WeakMap();
function printForReel(sheet,width){
  if(width>=sheet.width)return sheet;
  let sizes=scaledPrints.get(sheet);
  if(!sizes){sizes=new Map();scaledPrints.set(sheet,sizes);}
  if(!sizes.has(width)){
    const print=document.createElement('canvas');print.width=width;
    print.height=Math.max(1,Math.round(width*sheet.height/sheet.width));
    const g=print.getContext('2d');g.imageSmoothingQuality='high';
    g.drawImage(sheet,0,0,print.width,print.height);sizes.set(width,print);
  }
  return sizes.get(width);
}
export function drawFeed(canvas,sheet,sec,finish='burgundy'){
  const ctx=canvas.getContext('2d',{alpha:false}),wide=canvas.width>canvas.height;
  const {plate,w,h,axisX,nipY,slotWidth}=machineScene(wide,finish);
  const ratio=sheet.width/sheet.height;
  const paperH=Math.min(wide?708:1330,(slotWidth*.87)/ratio),paperW=paperH*ratio;
  const fraction=feedFraction(sec),length=paperH*fraction;
  const zoom=1.24-.24*ease((sec-.42)/4.24);
  ctx.save();ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
  ctx.translate(axisX,nipY);ctx.scale(zoom,zoom);ctx.translate(-axisX,-nipY);
  ctx.imageSmoothingQuality='high';ctx.drawImage(plate,0,0,w,h);
  const release=Math.max(0,sec-4.28),running=Math.sin(Math.PI*clamp01(sec/4.28));
  const flutter=running*Math.sin(sec*5.1)+Math.sin(release*6.5)*Math.exp(-release*1.65);
  const lean=3.5*fraction+running*2.8*Math.sin(sec*7)+flutter*2.8;
  const bow=Math.min(4,paperW*.009);
  const leftAt=t=>axisX-paperW/2-bow*(1+flutter*.5)*Math.sin(t*Math.PI)+lean*t*t;
  const widthAt=t=>paperW*(.993+.007*t);
  const yAt=t=>nipY+length*t-(3+flutter*1.8)*t*t*t;
  const tiltAt=t=>(.003+flutter*.004)*t*t;
  function outline(freeOffsetX,freeOffsetY){
    const path=new Path2D();
    for(let i=0;i<=12;i++){
      const t=i/12,k=t*t,x=leftAt(t)+k*freeOffsetX,y=yAt(t)+k*freeOffsetY;
      if(i===0)path.moveTo(x,y);else path.lineTo(x,y);
    }
    for(let i=12;i>=0;i--){
      const t=i/12,k=t*t;
      path.lineTo(leftAt(t)+widthAt(t)+k*freeOffsetX,yAt(t)+widthAt(t)*tiltAt(t)+k*freeOffsetY);
    }
    path.closePath();return path;
  }
  const skin=outline(0,0),unit=ctx.getTransform().a;
  ctx.save();
  ctx.beginPath();ctx.rect(0,nipY,w,h-nipY);ctx.clip();
  // The strip touches the slot at the top and stands farther off the paint at the free end.
  const lift=(wide?9:12)*(1+flutter*.13);
  ctx.save();
  // Project just the blurred shadow back onto the housing. An opaque shifted
  // copy here would give the free end a hard, sticker-like second outline.
  const outside=w*2;
  ctx.translate(-outside,0);
  ctx.fillStyle='#24141a';ctx.shadowColor='rgba(22,9,16,.52)';
  ctx.shadowBlur=unit*(wide?9:12);ctx.shadowOffsetX=unit*outside;
  ctx.fill(outline(lift,lift*.9));ctx.restore();
  ctx.save();
  ctx.shadowColor='rgba(18,8,12,.35)';ctx.shadowBlur=unit*2.8;
  ctx.shadowOffsetX=unit*1.3;ctx.shadowOffsetY=unit*1.4;
  ctx.fillStyle='#a69a8a';ctx.fill(skin);ctx.restore();
  ctx.fillStyle='#8c7970';ctx.fill(outline(1.1,1.4));
  ctx.save();ctx.clip(skin);
  const print=printForReel(sheet,Math.ceil(paperW*(canvas.width/w)*1.24));
  const sourceY=print.height*(1-fraction),rows=Math.ceil(length/16);
  for(let row=0;row<rows;row++){
    const t=row/rows,dY=yAt((row+1)/rows)-yAt(t);
    const sh=(print.height-sourceY)/rows,sy=sourceY+row*sh;
    ctx.save();ctx.translate(leftAt(t),yAt(t));ctx.transform(1,tiltAt(t),0,1,0,0);
    ctx.drawImage(print,0,sy,print.width,sh,0,0,widthAt(t),dY+.8);
    ctx.restore();
  }
  const throat=ctx.createLinearGradient(0,nipY,0,nipY+(wide?22:30));
  throat.addColorStop(0,'rgba(20,12,16,.66)');throat.addColorStop(.18,'rgba(28,17,20,.32)');
  throat.addColorStop(.51,'rgba(41,25,30,.09)');throat.addColorStop(1,'rgba(41,25,30,0)');
  ctx.fillStyle=throat;ctx.fillRect(0,nipY,w,32);
  const toe=ctx.createLinearGradient(0,nipY+length*.84,0,yAt(1)+3);
  toe.addColorStop(0,'rgba(255,249,231,0)');toe.addColorStop(.63,'rgba(255,249,231,.028)');
  toe.addColorStop(1,'rgba(84,47,47,.085)');
  ctx.fillStyle=toe;ctx.fillRect(0,nipY+length*.84,w,length*.17+4);
  ctx.restore();ctx.restore();
  // The real lip occludes the leading edge. This uses the same pixels as the housing.
  const crop=plate.width/w;
  ctx.drawImage(plate,0,(nipY-2)*crop,plate.width,3*crop,0,nipY-2,w,3);
  ctx.restore();
}
function animate(canvas,sheet,finish,signal,progress){
  return new Promise((resolve,reject)=>{
    let handle=0,start=performance.now();
    const abort=()=>{cancelAnimationFrame(handle);reject(new DOMException('Stopped','AbortError'));};
    if(signal.aborted){abort();return;}
    signal.addEventListener('abort',abort,{once:true});
    function frame(now){
      const seconds=Math.min(SECONDS,(now-start)/1000);
      drawFeed(canvas,sheet,seconds,finish);progress?.(seconds/SECONDS);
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
export async function recordFeed(canvas,sheet,{signal,sound,progress,finish='burgundy'}){
  await loadMachine(finish,canvas);signal.throwIfAborted();
  drawFeed(canvas,sheet,0,finish);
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
    await Promise.race([animate(canvas,sheet,finish,signal,progress),stopped]);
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
  let original=null,sheet=null,layout='',finish='burgundy',task=null,feed=null,busy=false;
  const recordings=new Map();
  const variantKey=()=>layout+'/'+finish;
  const label=()=>layout==='landscape'?t('横版','landscape'):t('竖版','portrait');
  const finishLabel=()=>finish==='brass'?t('黄铜金','Brass'):t('酒红色','Burgundy');
  const filePrefix=()=>'Last Christmas Photo Booth-'+label()+'-'+finishLabel();
  const canRecord=!!canvas.captureStream&&mimeOptions(false).length>0;
  function stop(){
    task?.abort();task=null;feed?.stop();feed=null;busy=false;
  }
  function buttons(){
    const saved=recordings.get(variantKey()),link=$('movieFile');
    $('exportReel').hidden=!!saved;link.hidden=!saved;
    if(saved){
      link.href=saved.url;link.download=saved.name;
      link.textContent=t('下载 ','Download ')+saved.ext.toUpperCase()+' ↓';
    }else{link.removeAttribute('href');link.removeAttribute('download');}
    $('reelFormats').disabled=busy;$('reelFinishes').disabled=busy;
    $('exportReel').disabled=busy||!canRecord;$('playReel').disabled=busy;
  }
  async function play(){
    stop();const active=task=new AbortController();
    $('reelStatus').textContent=t('正在准备取片口…','Preparing the print slot…');
    await loadMachine(finish,canvas);if(active.signal.aborted)return;
    $('reelStatus').textContent=canRecord?t('相纸正从滚轴下方送出。','Your strip is coming through the rollers.'):t('此浏览器可观看出片与保存相纸。','You can watch the reel and save the print in this browser.');
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){
      drawFeed(canvas,sheet,SECONDS,finish);$('reelStatus').textContent=t('四格相纸已就绪。','Your four-frame strip is ready.');return;
    }
    if(soundOn()){await unlockAudio();if(active.signal.aborted)return;feed=startFeed(false,true);}
    try{await animate(canvas,sheet,finish,active.signal);}finally{if(task===active){feed?.stop();feed=null;}}
    if(task===active&&canRecord)$('reelStatus').textContent=t('四格相纸已送出，可以保存了。','Your strip is ready to save.');
  }
  function errorStatus(error){if(error.name!=='AbortError')$('reelStatus').textContent=error instanceof ReelError?error.message:t('出片暂时中断，请重试。','The reel stopped. Try again.');}
  function clear(){
    stop();for(const saved of recordings.values())URL.revokeObjectURL(saved.url);
    recordings.clear();sheet=null;original=null;buttons();
  }
  function selectVariant(nextLayout,nextFinish){
    stop();layout=nextLayout;finish=nextFinish;const wide=layout==='landscape';
    const width=wide?1920:1080,height=wide?1080:1920;
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    sheet=original;
    dialog.classList.toggle('wide',wide);
    for(const b of $('reelFormats').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.layout===layout));
    for(const b of $('reelFinishes').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.finish===finish));
    buttons();play().catch(errorStatus);
  }
  function open(next,title){
    $('reelSaveNote').textContent=t('下载后，可在浏览器的下载列表中找到文件。','Find saved files in your browser’s downloads list.');
    $('reelCaption').textContent=title;if(!dialog.open)dialog.showModal();
    if(next!==original){clear();original=next;selectVariant(defaultLayout(),'burgundy');}
    else{buttons();play().catch(errorStatus);}
  }
  $('reelFormats').onclick=e=>{const button=e.target.closest('[data-layout]');if(button&&button.dataset.layout!==layout)selectVariant(button.dataset.layout,finish);};
  $('reelFinishes').onclick=e=>{const button=e.target.closest('[data-finish]');if(button&&button.dataset.finish!==finish)selectVariant(layout,button.dataset.finish);};
  function downloaded(filename){
    $('reelSaveNote').textContent=filename+t(' · 在浏览器的下载列表中查看。',' · Open your browser’s downloads list to find the file.');onExport();
  }
  $('stillFromReel').onclick=async()=>{
    const still=document.createElement('canvas');still.width=canvas.width;still.height=canvas.height;
    const paper=sheet,chosen=finish,name=filePrefix()+t('-出片定格.png','-still.png');
    try{await loadMachine(chosen,still);drawFeed(still,paper,SECONDS,chosen);saveStrip(still,name);downloaded(name);}catch(e){errorStatus(e);}
  };
  $('playReel').onclick=()=>play().catch(errorStatus);
  $('exportReel').onclick=async()=>{
    stop();busy=true;buttons();const active=task=new AbortController();
    try{
      const blob=await recordFeed(canvas,sheet,{finish,signal:active.signal,sound:soundOn(),progress:n=>{
        $('reelStatus').textContent=t('正在生成短片 · ','Creating your reel · ')+Math.round(n*100)+'%';
      }});
      if(active.signal.aborted)return;
      const ext=blob.type.includes('mp4')?'mp4':'webm';
      const name=filePrefix()+t('-出片.','-reel.')+ext;
      recordings.set(variantKey(),{url:URL.createObjectURL(blob),name,ext});buttons();
      $('reelStatus').textContent=t('视频已生成，可再次下载。','Your video is ready. You can download it again.');
      $('movieFile').click();
    }catch(e){errorStatus(e);}finally{if(task===active){busy=false;buttons();}}
  };
  $('closeReel').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{stop();buttons();});
  $('stripFromReel').onclick=()=>{
    const name='Last Christmas Photo Booth-'+label()+t('四格相纸.png','-photo-strip.png');
    saveStrip(sheet,name);downloaded(name);
  };
  $('movieFile').addEventListener('click',event=>downloaded(event.currentTarget.download));
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&dialog.open){
    stop();buttons();$('reelStatus').textContent=t('已暂停。回到页面后可以重播或重新生成。','Paused. Return to this page to replay or create the video again.');
  }});
  return {open,clear,isExporting:()=>busy};
}
