// All dimensions below are in a 640-unit print coordinate system. The same
// layout is used by the style picker, the full-resolution print and the reel.
export const styles = [
  {id:'classic', label:'经典原版', title:'', defaultGrain:0, defaultOpacity:0},
  {id:'cinema', label:'电影票', title:'Matinée', defaultGrain:24},
  {id:'airmail', label:'航空信', title:'Par avion', defaultGrain:35},
  {id:'party', label:'生日格纹', title:'Make a Wish!', defaultGrain:16},
  {id:'slide', label:'黑白幻灯片', title:'Slide Club', defaultGrain:48}
];

const W=640;
const fonts={
  serif:'Georgia, "Songti SC", "Noto Serif CJK SC", serif',
  mono:'"Courier New", "PingFang SC", monospace',
  script:'"Snell Roundhand", "Apple Chancery", "URW Chancery L", "Kaiti SC", Georgia, cursive',
  sans:'"Arial Narrow", "Helvetica Neue", "PingFang SC", Arial, sans-serif'
};
// Saturation, contrast, black lift and ink cast for each emulsion. Paper and
// photo have independent finishes so removing grain restores a clean exposure.
const emulsions={
  classic:{saturation:.94,contrast:1.03,lift:1,tint:[2,0,-1]},
  cinema:{saturation:.86,contrast:1.12,lift:-1,tint:[5,1,-4]},
  airmail:{saturation:.70,contrast:.92,lift:7,tint:[8,1,-8]},
  party:{saturation:1.05,contrast:.96,lift:5,tint:[4,-1,1]},
  slide:{saturation:0,contrast:1.22,lift:-3,tint:[2,1,-1]}
};
const printSizes={
  classic:{header:28,footer:28,gap:23,margin:28},
  cinema:{header:225,footer:113,gap:15,margin:48},
  airmail:{header:195,footer:117,gap:23,margin:48},
  party:{header:207,footer:105,gap:40,margin:64},
  slide:{header:144,footer:83,gap:54,margin:66}
};
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const two=n=>String(n).padStart(2,'0');
function number(value,fallback,min,max){
  return value==null||value===''||!Number.isFinite(Number(value))?fallback:clamp(Number(value),min,max);
}
function dateParts(value){
  const d=value instanceof Date?value:new Date(value??Date.now());
  if(!Number.isFinite(d.getTime()))return dateParts(new Date());
  const day=two(d.getDate()),month=two(d.getMonth()+1),year=d.getFullYear();
  const shortMonth=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][d.getMonth()];
  return {day,month,year,long:day+' '+shortMonth+' '+year,short:day+'.'+month+'.'+String(year).slice(-2),
    time:two(d.getHours())+':'+two(d.getMinutes())};
}

function rect(c,color,x,y,w,h){ c.fillStyle=color;c.fillRect(x,y,w,h); }
function rule(c,color,x1,y1,x2,y2,weight=1){
  c.strokeStyle=color;c.lineWidth=weight;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();
}
function circle(c,color,x,y,r){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();}
function text(c,words,x,y,style,color,align='left'){
  c.fillStyle=color;c.font=style;c.textAlign=align;c.textBaseline='alphabetic';c.fillText(words,x,y);
}
function type(c,words,x,y,size,color,align='left'){
  text(c,words,x,y,'bold '+size+'px '+fonts.mono,color,align);
}
function tracked(c,words,x,y,space,size,color){
  c.font='bold '+size+'px '+fonts.sans;c.textAlign='left';c.fillStyle=color;c.textBaseline='alphabetic';
  for(const ch of words){c.fillText(ch,x,y);x+=c.measureText(ch).width+space;}
}
function title(c,opts,x,y,maxWidth,nominal,family,weight,color,align='left'){
  const chosen=fonts[opts.font]||fonts[family];
  let size=nominal*opts.size/100;
  const face=chosen===fonts.script?'italic':opts.font==='mono'?'bold':weight;
  c.font=face+' '+size+'px '+chosen;
  size*=Math.min(1,maxWidth/Math.max(1,c.measureText(opts.caption).width));
  text(c,opts.caption,x,y,face+' '+size+'px '+chosen,color,align);
}
function star(c,x,y,r,color){
  c.save();c.translate(x,y);c.fillStyle=color;c.beginPath();
  c.moveTo(0,-r);c.quadraticCurveTo(r*.12,-r*.12,r,0);c.quadraticCurveTo(r*.12,r*.12,0,r);
  c.quadraticCurveTo(-r*.12,r*.12,-r,0);c.quadraticCurveTo(-r*.12,-r*.12,0,-r);c.fill();c.restore();
}
const grainNoise=new Int8Array(128*128);
let seed=637841;
for(let i=0;i<grainNoise.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)|0;grainNoise[i]=(seed>>>24)-128;
}
let paperFiber;
function texture(c,x,y,w,h){
  if(!paperFiber){
    paperFiber=document.createElement('canvas');paperFiber.width=128;paperFiber.height=128;
    const g=paperFiber.getContext('2d'),pixels=g.createImageData(128,128);
    for(let i=0;i<grainNoise.length;i++){
      const noise=grainNoise[i],k=i*4,ch=noise<0?17:255;
      pixels.data[k]=ch;pixels.data[k+1]=ch;pixels.data[k+2]=ch;
      pixels.data[k+3]=Math.round(Math.abs(noise)*.16);
    }
    g.putImageData(pixels,0,0);
    for(let j=0;j<21;j++){
      const a=grainNoise[j*183]+128,b=grainNoise[j*519]+128;
      rule(g,'rgba(110,82,49,.11)',a/2,b/2,a/2+1+(j%4),b/2+.5,.55);
    }
  }
  c.fillStyle=c.createPattern(paperFiber,'repeat');c.fillRect(x,y,w,h);
}

const areas=new WeakMap();
function tintedImage(image,width,height,opts,index){
  const params=[width,height,opts.style,opts.opacity,opts.exposure,opts.grain,index].join('/');
  const cached=areas.get(image);
  if(cached?.key===params)return cached.canvas;
  const out=document.createElement('canvas');out.width=width;out.height=height;
  const c=out.getContext('2d',{willReadFrequently:true});
  c.imageSmoothingQuality='high';c.drawImage(image,0,0,width,height);
  const e=emulsions[opts.style],mix=opts.opacity/100,gain=2**(opts.exposure/48);
  const contrast=1+(e.contrast-1)*mix,sat=1+(e.saturation-1)*mix;
  const chroma=gain*contrast*sat,luma=gain*contrast*(1-sat);
  const ink=e.tint.map(v=>124*(1-contrast)+(e.lift+v)*mix);
  const pixels=c.getImageData(0,0,width,height),p=pixels.data;
  const grain=opts.grain/100*.21;
  for(let y=0,i=0;y<height;y++){
    const row=((y+27*index)&127)*128;
    for(let x=0;x<width;x++,i+=4){
      const r=p[i],g=p[i+1],b=p[i+2];
      const base=(r*.250+g*.625+b*.125)*luma+grainNoise[row+((x+19*index)&127)]*grain;
      p[i]=r*chroma+base+ink[0];p[i+1]=g*chroma+base+ink[1];p[i+2]=b*chroma+base+ink[2];
    }
  }
  c.putImageData(pixels,0,0);areas.set(image,{key:params,canvas:out});return out;
}
function ticket(c,h,o,date){
  const blue='#345877',red='#922f31',paper='#f5e9d0';
  rect(c,blue,0,0,W,h);rect(c,paper,14,10,612,h-20);
  for(let y=25;y<h-18;y+=30){circle(c,blue,12,y,7);circle(c,blue,628,y,7);}
  c.strokeStyle=red;c.lineWidth=1.5;c.strokeRect(32,26,576,h-52);
  tracked(c,'PHOTO BOOTH  CINEMA',53,55,2.7,12,red);type(c,'ADMISSION / '+date.year,586,55,13,red,'right');
  title(c,o,320,136,514,87,'serif','italic',red,'center');
  star(c,72,111,9,'#ad8655');star(c,568,111,9,'#ad8655');
  rule(c,red,44,154,596,154,1.6);rule(c,red,44,205,596,205,1.6);
  rule(c,red,302,154,302,205);rule(c,red,457,154,457,205);
  type(c,'DATE',55,173,12,red);text(c,date.long,55,195,'bold 21px '+fonts.serif,red);
  type(c,'SHOWTIME',316,173,12,red);text(c,date.time,316,195,'bold 21px '+fonts.serif,red);
  type(c,'REEL',470,173,12,red);text(c,'01 — 04',470,195,'bold 21px '+fonts.serif,red);
  const y=h-78;
  rule(c,red,44,y,596,y,1.6);
  type(c,'KEEP THIS STUB',54,y+30,15,red);
  tracked(c,'FOUR EXPOSURES',53,y+49,2,10,red);
  let bx=382;
  for(const bw of [3,1,2,4,2,1,3,2,2,4,1,1,2,3,2,4,2,1,3,2,1,1,4,2,3,1,2,4,2]){
    rect(c,red,bx,y+14,bw*1.6,32);bx+=bw*1.6+2;
  }
  texture(c,0,0,W,h);
}
function postalSeal(c,x,y,r,date){
  c.save();c.translate(x,y);c.rotate(-.14);const ink='#6f5240';
  c.strokeStyle=ink;c.lineWidth=1.5;
  for(const radius of [r,r-4]){c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.stroke();}
  type(c,'AIR MAIL',0,-10,11,ink,'center');type(c,date.short,0,6,12,ink,'center');
  rule(c,ink,-r*.71,12,r*.71,12);type(c,'S • R',0,25,9,ink,'center');
  c.restore();
}
function airmail(c,h,o,date){
  const paper='#e7d3a8',red='#9e493c',blue='#365461';
  rect(c,paper,0,0,W,h);c.save();c.beginPath();c.rect(0,0,W,h);c.rect(15,15,W-30,h-30);c.clip('evenodd');
  for(let y=-52,n=0;y<h+65;y+=43,n++){
    c.fillStyle=n%2?blue:red;c.beginPath();c.moveTo(0,y+12);c.lineTo(W,y+12-W);c.lineTo(W,y+33-W);c.lineTo(0,y+33);c.fill();
  }
  // Complete the upper and lower bands, independently of the sheet height.
  c.restore();
  for(const y of [0,h-15]){
    rect(c,paper,0,y,W,15);
    for(let x=-24,n=0;x<W;x+=46,n++){
      c.fillStyle=n%2?blue:red;c.beginPath();c.moveTo(x,y+15);c.lineTo(x+14,y);c.lineTo(x+38,y);c.lineTo(x+24,y+15);c.fill();
    }
  }
  // Print a separate right edge so the slant extends all the way to the foot.
  for(let y=22,n=0;y<h-32;y+=44,n++){
    c.fillStyle=n%2?red:blue;c.beginPath();c.moveTo(W-14,y+14);c.lineTo(W,y);c.lineTo(W,y+23);c.lineTo(W-14,y+37);c.fill();
  }
  tracked(c,'PHOTO BOOTH  POST',43,49,3,13,blue);
  title(c,o,40,124,465,79,'serif','italic',blue);
  tracked(c,'CORRESPONDANCE PAR AVION',44,158,1.9,11,red);
  const sx=524,sy=34;
  rect(c,'#fbebc6',sx,sy,72,101);c.strokeStyle=blue;c.lineWidth=1.4;c.strokeRect(sx+4,sy+4,64,93);
  for(let i=7;i<72;i+=9){circle(c,paper,sx+i,sy,2);circle(c,paper,sx+i,sy+101,2);}
  for(let i=5;i<100;i+=9){circle(c,paper,sx,sy+i,2);circle(c,paper,sx+72,sy+i,2);}
  text(c,'✦',sx+36,sy+63,'42px '+fonts.serif,red,'center');type(c,'POSTE 04',sx+36,sy+84,10,blue,'center');
  rule(c,blue,42,176,598,176);
  const y=h-98;
  rule(c,blue,42,y,598,y);
  type(c,'EXPÉDITEUR',43,y+28,11,blue);text(c,'Photo Booth',43,y+68,'italic 32px '+fonts.serif,blue);
  for(let line=0;line<3;line++){
    c.beginPath();c.moveTo(350,y+30+line*10);c.bezierCurveTo(380,y+16+line*10,400,y+44+line*10,429,y+29+line*10);
    c.bezierCurveTo(455,y+16+line*10,486,y+42+line*10,515,y+28+line*10);
    c.strokeStyle='#796c50';c.lineWidth=1.5;c.stroke();
  }
  postalSeal(c,551,y+43,40,date);texture(c,0,0,W,h);
}
function bow(c,x,y,s,color){
  c.save();c.translate(x,y);c.scale(s,s);c.strokeStyle=color;c.lineWidth=2.3;c.lineCap='round';
  c.beginPath();c.moveTo(-2,-1);c.bezierCurveTo(-71,-58,-77,-7,-34,-4);c.bezierCurveTo(-22,-5,-11,-2,-1,2);
  c.bezierCurveTo(59,-56,81,-11,40,-7);c.bezierCurveTo(25,-5,11,-2,1,2);
  c.moveTo(-1,2);c.bezierCurveTo(-14,9,-21,26,-42,27);c.bezierCurveTo(-30,18,-29,13,-28,12);
  c.moveTo(2,2);c.bezierCurveTo(14,19,27,33,51,30);c.lineTo(42,21);c.stroke();circle(c,color,0,0,3);c.restore();
}
function party(c,h,o,date){
  const berry='#752f38',paper='#f4e6cf';
  rect(c,berry,0,0,W,h);
  for(let x=0;x<W;x+=56)rect(c,'rgba(242,194,171,.20)',x,0,28,h);
  for(let y=0;y<h;y+=56)rect(c,'rgba(244,200,170,.19)',0,y,W,28);
  for(let x=0;x<W;x+=14)rule(c,'rgba(255,231,197,.16)',x,0,x,h,.7);
  for(let y=0;y<h;y+=14)rule(c,'rgba(61,18,28,.17)',0,y,W,y,.8);
  rect(c,paper,40,26,560,139);
  c.strokeStyle='#ad7770';c.lineWidth=1;c.strokeRect(48,34,544,123);
  tracked(c,'PHOTO BOOTH',60,57,2,11,berry);type(c,date.short,578,57,11,berry,'right');
  title(c,o,320,120,478,68,'script','italic',berry,'center');
  bow(c,320,156,.75,berry);star(c,76,101,9,'#bb9757');star(c,564,99,7,'#bb9757');
  const y=h-76;rect(c,paper,98,y,444,48);
  star(c,130,y+23,7,berry);star(c,510,y+23,7,berry);
  text(c,'A little celebration',320,y+32,'italic 28px '+fonts.serif,berry,'center');
  texture(c,0,0,W,h);
}
function slide(c,h,o,date){
  const dark='#252721',card='#d6c7a7',ink='#32352b';
  rect(c,dark,0,0,W,h);rect(c,card,11,10,618,108);
  rect(c,'#ad522f',11,10,13,108);type(c,'PHOTO BOOTH / MOUNTED FILM',43,37,12,ink);
  title(c,o,42,91,440,62,'sans','bold',ink);
  type(c,'INDEX',596,42,14,ink,'right');type(c,'01—04',596,78,25,ink,'right');
  const y=h-57;rect(c,card,11,y,618,43);
  type(c,'ARCHIVED '+date.long,34,y+28,16,ink);type(c,'SILVER PRINT',606,y+28,14,ink,'right');
  texture(c,0,0,W,h);
}

function classic(c,h,o){
  rect(c,'#f5efdf',0,0,W,h);
  if(o.caption)title(c,o,28,h-23,W-56,30,'serif','italic','#342c27');
}
const stocks={classic,cinema:ticket,airmail,party,slide};
function mount(c,style,x,y,w,h,idx){
  const num=two(idx+1);
  if(style==='classic'){
    rect(c,'#28221f',x-4,y-4,w+8,h+8);
    return;
  }else if(style==='slide'){
    const top=y-16,bottom=y+h+28;
    rect(c,'#b6a98c',11,top,618,bottom-top);rect(c,'#d7c9aa',12,top,616,bottom-top-3);
    texture(c,12,top,616,bottom-top-3);
    rect(c,'#555348',x-6,y-4,w+12,h+9);rect(c,'#161b18',x-3,y-2,w+6,h+6);
    type(c,'MOUNT '+num,33,bottom-9,12,'#34382d');type(c,'HEAT SEALED',604,bottom-9,10,'#494d40','right');
    circle(c,'#76553a',27,y+6,2.5);circle(c,'#76553a',612,y+6,2.5);
  }else if(style==='party'){
    const left=x-12,top=y-12,sw=w+24,sh=h+24;
    c.save();c.fillStyle='#f7ecd7';c.beginPath();c.rect(left,top,sw,sh);
    // Each notch is a semicircle entirely within the stamp rectangle.
    for(let px=left+11;px<left+sw-6;px+=17){
      c.moveTo(px+3,top);c.arc(px,top,3,0,Math.PI);
      c.moveTo(px-3,top+sh);c.arc(px,top+sh,3,Math.PI,Math.PI*2);
    }
    for(let py=top+10;py<top+sh-6;py+=17){
      c.moveTo(left,py-3);c.arc(left,py,3,-Math.PI/2,Math.PI/2);
      c.moveTo(left+sw,py+3);c.arc(left+sw,py,3,Math.PI/2,Math.PI*1.5);
    }
    c.fill('evenodd');c.restore();
    c.strokeStyle='#b78573';c.lineWidth=1;c.strokeRect(x-2,y-2,w+4,h+4);
  }else{
    const ink=style==='cinema'?'#9b453a':'#b09264';
    c.strokeStyle=ink;c.lineWidth=style==='cinema'?2:1;c.strokeRect(x-2,y-2,w+4,h+4);
    if(style==='airmail')type(c,'FIG. '+num,x+w,y+h+15,9,'#77523f','right');
  }
  // A tall camera exposure gets an illustrated paper margin, retaining the
  // original top and bottom edges and leaving artwork outside the picture.
  if(x>103){
    const words={cinema:'SCENE',airmail:'PAR AVION',party:'WISH',slide:'FILM'};
    const color={cinema:'#9b453a',airmail:'#865840',party:'#ffe6c5',slide:'#525245'}[style];
    for(const side of [1,-1]){
      c.save();c.translate(side===1?x*.55:W-x*.55,y+h*.5);c.rotate(-side*Math.PI/2);
      type(c,side===1?words[style]+'  /  '+num:'PHOTO BOOTH',0,0,13,color,'center');c.restore();
    }
  }
}

export function renderPaper(images,settings={},date=new Date(),width=720){
  if(images.length!==4)throw new RangeError('Four exposures are required.');
  const stock=styles.find(item=>item.id===settings.style)||styles[0];
  const opts={style:stock.id,caption:String(settings.caption||'').trim()||stock.title,font:settings.font,
    size:number(settings.size,100,70,130),opacity:number(settings.opacity,stock.defaultOpacity??85,0,100),
    exposure:number(settings.exposure,0,-30,30),grain:number(settings.grain,stock.defaultGrain,0,100)};
  const layout=printSizes[stock.id];
  let y=layout.header;
  const frames=images.map(photo=>{
    const image=photo.image||photo,iw=image.naturalWidth||image.videoWidth||image.width,ih=image.naturalHeight||image.videoHeight||image.height;
    if(!iw||!ih)throw new RangeError('Exposure has no image data.');
    const fullWidth=(W-2*layout.margin)/iw;
    const scale=stock.id==='classic'?fullWidth:Math.min(fullWidth,592/ih);
    const w=iw*scale,h=ih*scale,frame={image,x:(W-w)/2,y,w,h};
    y+=h+layout.gap;return frame;
  });
  const captionRoom=stock.id==='classic'&&opts.caption?Math.ceil(32*opts.size/100)+19:0;
  const height=y-layout.gap+layout.footer+captionRoom;
  const totalWidth=Math.round(number(width,720,48,1600)),ratio=totalWidth/W;
  const sheet=document.createElement('canvas');sheet.width=totalWidth;sheet.height=Math.round(height*ratio);
  const c=sheet.getContext('2d');c.scale(ratio,ratio);c.imageSmoothingQuality='high';
  stocks[stock.id](c,height,opts,dateParts(date));
  frames.forEach(({image,x,y,w,h},i)=>{
    mount(c,stock.id,x,y,w,h,i);
    const photo=opts.opacity||opts.grain||opts.exposure?
      tintedImage(image,Math.max(1,Math.round(w*ratio)),Math.max(1,Math.round(h*ratio)),opts,i):image;
    c.drawImage(photo,x,y,w,h);
  });
  return sheet;
}
