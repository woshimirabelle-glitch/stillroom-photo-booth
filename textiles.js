// Cloth is woven at twice the print resolution. At a crossing the top yarn
// changes with both row and column; the mixed checks show two separate dyes.
const weaveTiles=new Map();
const yarnLabels=new Map();
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const TAU=Math.PI*2;
function random(seed){
  let state=seed;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}
function canvas(w,h){
  const image=document.createElement('canvas');
  image.width=Math.max(1,Math.ceil(w));image.height=Math.max(1,Math.ceil(h));return image;
}
function weaveTile(kind){
  if(weaveTiles.has(kind))return weaveTiles.get(kind);
  const linen=kind==='linen',pitch=7,count=32,period=pitch*count;
  const tile=canvas(period,period),c=tile.getContext('2d');
  const pixels=c.createImageData(period,period),data=pixels.data;
  const rand=random(linen?51101:27611);
  const red=[143,50,64],cream=[225,190,161];
  const natural=linen?[222,209,178]:cream,undyed=linen?[231,220,193]:cream;
  const yarnColor=(i,horizontal)=>{
    if(linen)return horizontal?undyed:natural;
    return (i&31)<16?red:cream;
  };
  const warpShade=Array.from({length:count},()=>rand()*10-5);
  const weftShade=Array.from({length:count},()=>rand()*10-5);
  for(let y=0,offset=0;y<period;y++){
    const warpBend=.12*Math.sin(y/period*TAU*3)+.05*Math.sin(y/period*TAU*8);
    for(let x=0;x<period;x++,offset+=4){
      const ux=x/pitch+warpBend+.035*Math.sin(x/period*TAU*2);
      const uy=y/pitch+.105*Math.sin(x/period*TAU*2)+.055*Math.cos(x/period*TAU*5);
      const col=Math.floor(ux),row=Math.floor(uy);
      const across=(ux-col-.5)*2,along=(uy-row-.5)*2;
      const warpOver=((row+col)&1)===0;
      const topPos=warpOver?across:along,otherPos=warpOver?along:across;
      const top=Math.abs(topPos)<.86,warp=top?warpOver:!warpOver;
      const pos=top?topPos:otherPos;
      const base=yarnColor(warp?col:row,!warp),beneath=yarnColor(warp?row:col,warp);
      const threadHeight=Math.sqrt(Math.max(0,1-Math.min(1,pos*pos/.95)));
      const dip=Math.min(1,Math.abs(otherPos));
      // Light rolls across a roughly cylindrical yarn, with a slight twist
      // around its axis. The tucked-under yarn darkens into the crossing.
      const twist=Math.sin(TAU*((warp?y:x)/(pitch*2.1)+pos*.47));
      const slant=Math.max(0,1-Math.abs(pos+.28)*4);
      const worn=(warp?warpShade[col&31]:weftShade[row&31])+(rand()-.5)*10;
      const light=(top?4:-11)+threadHeight*14+slant*(4+twist*4)-dip*5-pos*5+worn;
      const contrast=linen?.38:.70;
      for(let ch=0;ch<3;ch++)data[offset+ch]=base[ch]*.89+beneath[ch]*.11+light*contrast;
      data[offset+3]=255;
    }
  }
  c.putImageData(pixels,0,0);
  // Dyed slubs are doubled short pieces of thread on the surface of the weave.
  c.lineCap='round';
  for(let i=0;i<(linen?39:54);i++){
    const x=rand()*period,y=rand()*period,len=2+rand()*6,vertical=rand()>.54;
    const dx=vertical?1:len,dy=vertical?len:1;
    c.strokeStyle=linen?'rgba(128,105,76,.18)':'rgba(80,30,40,.23)';c.lineWidth=1.6;
    c.beginPath();c.moveTo(x,y+.65);c.quadraticCurveTo(x+dx*.55+1.4,y+dy*.45-1,x+dx,y+dy);c.stroke();
    c.strokeStyle=linen?'rgba(253,242,215,.55)':'rgba(246,194,176,.46)';c.lineWidth=.9;
    c.beginPath();c.moveTo(x,y-.4);c.quadraticCurveTo(x+dx*.55+1.4,y+dy*.45-2,x+dx,y+dy-.6);c.stroke();
  }
  weaveTiles.set(kind,tile);return tile;
}
function clothFill(c,kind,x,y,w,h,scale){
  c.save();c.translate(x,y);c.scale(scale,scale);
  c.fillStyle=c.createPattern(weaveTile(kind),'repeat');c.fillRect(0,0,w/scale,h/scale);c.restore();
}
export function drawGingham(c,w,h){
  if(!(w>0&&h>0))return;
  c.save();
  const scale=clamp(w/640,.48,2.25);
  clothFill(c,'gingham',0,0,w,h,.5*scale);
  // The broad soft folds cross several checks rather than darkening each
  // square separately, keeping the fabric plausible even on a very tall strip.
  const wash=c.createLinearGradient(0,0,w*.94,w*.43);
  for(const [t,a] of [[0,'rgba(60,20,33,.13)'],[.18,'rgba(253,213,169,.055)'],[.35,'rgba(69,28,37,.10)'],[.43,'rgba(76,25,36,.16)'],[.51,'rgba(255,222,192,.095)'],[.72,'rgba(255,224,195,.03)'],[.88,'rgba(62,19,30,.095)'],[1,'rgba(82,34,41,.14)']])wash.addColorStop(t,a);
  c.fillStyle=wash;c.fillRect(0,0,w,h);
  const depth=c.createLinearGradient(0,0,0,h);depth.addColorStop(0,'rgba(250,214,181,.05)');
  depth.addColorStop(.6,'rgba(139,92,92,0)');depth.addColorStop(1,'rgba(46,23,28,.11)');
  c.fillStyle=depth;c.fillRect(0,0,w,h);c.restore();
}
function hemShape(x,y,w,h,r){
  const p=new Path2D();
  p.moveTo(x+r,y);p.bezierCurveTo(x+w*.25,y-.55,x+w*.68,y+.45,x+w-r,y);
  p.quadraticCurveTo(x+w,y,x+w,y+r);
  p.bezierCurveTo(x+w-.42,y+h*.35,x+w+.5,y+h*.6,x+w,y+h-r);p.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  p.bezierCurveTo(x+w*.65,y+h+.55,x+w*.35,y+h-.6,x+r,y+h);
  p.quadraticCurveTo(x,y+h,x,y+h-r);p.lineTo(x,y+r);p.quadraticCurveTo(x,y,x+r,y);p.closePath();return p;
}
export function drawClothLabel(c,x,y,w,h){
  if(!(w>0&&h>0))return;
  c.save();
  const s=clamp(Math.min(w/475,h/88),.45,1.75);
  const outline=hemShape(x,y,w,h,3*s),inset=5.5*s;
  c.save();c.shadowColor='rgba(62,26,29,.32)';c.shadowOffsetY=2.8*s;c.shadowBlur=4.8*s;
  c.fillStyle='#d7c8a7';c.fill(outline);c.restore();
  c.save();c.clip(outline);clothFill(c,'linen',x,y,w,h,.37*s);
  const curve=c.createLinearGradient(x,y,x,y+h);
  curve.addColorStop(0,'rgba(107,78,59,.11)');curve.addColorStop(.12,'rgba(255,249,222,.15)');
  curve.addColorStop(.69,'rgba(254,239,201,.04)');curve.addColorStop(1,'rgba(116,91,61,.12)');
  c.fillStyle=curve;c.fillRect(x,y,w,h);c.restore();
  c.strokeStyle='rgba(104,69,49,.35)';c.lineWidth=.85*s;c.stroke(outline);
  const seam=hemShape(x+inset,y+inset,w-2*inset,h-2*inset,2*s);
  c.lineCap='round';
  // Dark needle holes remain uncovered at the ends of each raised stitch.
  c.setLineDash([5.6*s,4.4*s]);c.strokeStyle='rgba(89,47,49,.63)';c.lineWidth=2*s;c.stroke(seam);
  c.setLineDash([3.8*s,6.2*s]);c.lineDashOffset=-.55*s;c.strokeStyle='#aa6d66';c.lineWidth=1.45*s;c.stroke(seam);
  c.translate(0,-.32*s);c.strokeStyle='#d79a83';c.lineWidth=.65*s;c.stroke(seam);
  c.setLineDash([]);
  for(const [kx,ky] of [[x+inset+1.4*s,y+inset],[x+w-inset-1.4*s,y+h-inset]]){
    // A pair of tied-off ends, with the light catching the upper twist.
    c.fillStyle='#8b5750';c.beginPath();c.ellipse(kx,ky+.6*s,2.2*s,1.25*s,-.38,0,TAU);c.fill();
    c.strokeStyle='#d59d83';c.lineWidth=.75*s;c.beginPath();c.moveTo(kx-1.3*s,ky+.2*s);
    c.quadraticCurveTo(kx-.4*s,ky-1.5*s,kx+.8*s,ky-.12*s);c.stroke();
  }
  c.restore();
}

function embroideredLabel(words,font){
  const key=font+'\n'+words;
  if(yarnLabels.has(key))return yarnLabels.get(key);
  const measure=canvas(1,1).getContext('2d');measure.font=font;measure.textAlign='center';measure.textBaseline='alphabetic';
  const m=measure.measureText(words),cap=Math.max(8,measure.measureText('M').actualBoundingBoxAscent||14);
  const pad=Math.ceil(cap*.08+3);
  const left=Math.ceil(m.actualBoundingBoxLeft??m.width/2)+pad,right=Math.ceil(m.actualBoundingBoxRight??m.width/2)+pad;
  const ascent=Math.ceil(m.actualBoundingBoxAscent??cap)+pad,descent=Math.ceil(m.actualBoundingBoxDescent??cap*.3)+pad;
  const scale=Math.min(2,2400/(left+right),680/(ascent+descent));
  const image=canvas((left+right)*scale,(ascent+descent)*scale),ctx=image.getContext('2d',{willReadFrequently:true});
  ctx.scale(scale,scale);ctx.font=font;ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.lineJoin='round';
  ctx.lineWidth=clamp(cap*.044,.60,2.4);ctx.fillStyle=ctx.strokeStyle='#fff';
  ctx.strokeText(words,left,ascent);ctx.fillText(words,left,ascent);
  const w=image.width,h=image.height,pixels=ctx.getImageData(0,0,w,h),p=pixels.data;
  // Distance inside each glyph provides a little padding under satin stitches.
  // It preserves the counters of a serif and the internal gaps in CJK glyphs.
  const d=new Float32Array(w*h);
  for(let y=1;y<h-1;y++)for(let x=1,i=y*w+1;x<w-1;x++,i++){
    if(p[i*4+3]>=95)d[i]=Math.min(d[i-1]+1,d[i-w]+1,d[i-w+1]+1.414,d[i-w-1]+1.414);
  }
  for(let y=h-2;y>0;y--)for(let x=w-2,i=y*w+x;x>0;x--,i--){
    if(d[i])d[i]=Math.min(d[i],d[i+1]+1,d[i+w]+1,d[i+w-1]+1.414,d[i+w+1]+1.414);
  }
  const pitch=clamp(cap*.105,3.1,7.2),rand=random(192229);
  for(let y=1;y<h-1;y++)for(let x=1,i=y*w+1;x<w-1;x++,i++){
    const j=i*4;if(!p[j+3])continue;
    const X=x/scale,Y=y/scale,radius=d[i]/scale;
    const cross=(X*.77+Y*.62+radius*.42+Math.sin(X*.045)*1.1)/pitch;
    const phase=(cross-Math.floor(cross))*2-1;
    const hump=Math.sqrt(Math.max(0,1-phase*phase));
    const twist=(1+Math.cos(TAU*(Y/(pitch*1.58)-X/(pitch*2.5)+phase*.48)))*.5;
    const gloss=Math.max(0,1-Math.abs(phase+.36)*3.8)*(.3+.7*twist);
    const groove=clamp((Math.abs(phase)-.66)*3,0,1);
    const sideLight=clamp((d[i+1]-d[i-1]+d[i+w]-d[i-w])*.23,-.75,.75);
    const ridge=clamp(radius/(pitch*.7),0,1);
    const sheen=hump*.43+gloss*.46+sideLight*.23+ridge*.11-groove*.18+(rand()-.5)*.095;
    p[j]=90+sheen*129;p[j+1]=16+sheen*77;p[j+2]=38+sheen*61;
  }
  ctx.putImageData(pixels,0,0);
  const result={image,left,ascent,scale};
  if(yarnLabels.size>=9)yarnLabels.delete(yarnLabels.keys().next().value);
  yarnLabels.set(key,result);return result;
}
export function drawYarnTitle(c,words,x,y,font){
  const label=String(words??'');if(!label.trim())return;
  const {image,left,ascent,scale}=embroideredLabel(label,font);
  c.save();const transform=c.getTransform(),pixelScale=Math.hypot(transform.a,transform.b);
  c.shadowColor='rgba(70,25,36,.45)';c.shadowOffsetX=.7*pixelScale;c.shadowOffsetY=1.5*pixelScale;c.shadowBlur=1.5*pixelScale;
  c.drawImage(image,x-left,y-ascent,image.width/scale,image.height/scale);c.restore();
}
