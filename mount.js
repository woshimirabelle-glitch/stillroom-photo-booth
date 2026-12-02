// The only photograph drawn onto these surfaces is the developed strip.
const W=1080,H=1350;
const serif='Georgia, "Songti SC", serif', mono='"Courier New", monospace';
const sans='"Helvetica Neue", Arial, sans-serif';
function box(c,color,x,y,w,h){c.fillStyle=color;c.fillRect(x,y,w,h);}
function stroke(c,color,x1,y1,x2,y2,w=1){
  c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();
}
function words(c,str,x,y,font,ink,align='left'){
  c.font=font;c.fillStyle=ink;c.textAlign=align;c.textBaseline='alphabetic';c.fillText(str,x,y);
}
function circle(c,x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
function ring(c,x,y,r,color,w=1){
  c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke();
}
function polygon(c,points,fill){
  c.fillStyle=fill;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();
}
function linear(c,x1,y1,x2,y2,stops){
  const g=c.createLinearGradient(x1,y1,x2,y2);
  stops.forEach(([n,color])=>g.addColorStop(n,color));return g;
}
function onAngle(c,x,y,angle,draw){
  c.save();c.translate(x,y);c.rotate(angle);draw();c.restore();
}
function shade(c,blur,dx,dy,color,draw){
  c.save();c.shadowColor=color;c.shadowBlur=blur;c.shadowOffsetX=dx;c.shadowOffsetY=dy;draw();c.restore();
}
let grainTile;
function grain(c,x,y,w,h,opacity=1){
  if(!grainTile){
    grainTile=document.createElement('canvas');grainTile.width=193;grainTile.height=191;
    const g=grainTile.getContext('2d'),im=g.createImageData(193,191);
    let state=18701;
    for(let i=0;i<im.data.length;i+=4){
      state=(Math.imul(1664525,state)+1013904223)|0;const n=state>>>24;
      const tone=n<128?9:255;im.data[i]=tone;im.data[i+1]=tone;im.data[i+2]=tone;
      im.data[i+3]=Math.round(Math.abs(n-128)*.39);
    }
    g.putImageData(im,0,0);g.lineWidth=.8;
    for(let i=0;i<85;i++){
      const x=im.data[(i*397+3)%im.data.length]*.75,y=(i*37)%191;
      stroke(g,'rgba(193,171,144,.14)',x,y,x+2+(i%4),y+.7);
    }
  }
  c.save();c.globalAlpha=opacity;c.fillStyle=c.createPattern(grainTile,'repeat');c.fillRect(x,y,w,h);c.restore();
}
function vignette(c){
  const g=c.createRadialGradient(482,550,220,510,695,970);
  g.addColorStop(0,'rgba(32,17,11,0)');g.addColorStop(.72,'rgba(32,17,11,.04)');
  g.addColorStop(1,'rgba(26,14,10,.27)');box(c,g,0,0,W,H);
}

function ticketStub(c,x,y,rot,paper,ink,section){
  onAngle(c,x,y,rot,()=>{
    const cut=new Path2D();cut.rect(0,0,335,153);
    for(let v=8;v<153;v+=15){cut.moveTo(0,v-3);cut.arc(0,v,3,-Math.PI/2,Math.PI/2);cut.closePath();}
    cut.moveTo(0,64);cut.arc(0,77,13,-Math.PI/2,Math.PI/2);cut.closePath();
    cut.moveTo(335,90);cut.arc(335,77,13,Math.PI/2,Math.PI*1.5);cut.closePath();
    shade(c,13,2,7,'rgba(13,2,1,.55)',()=>{c.fillStyle=paper;c.fill(cut,'evenodd');});
    c.save();c.clip(cut,'evenodd');box(c,paper,0,0,335,153);grain(c,0,0,335,153,.5);
    c.strokeStyle=ink;c.lineWidth=1.4;c.strokeRect(12,10,311,133);
    stroke(c,ink,15,41,321,41,1);stroke(c,ink,15,112,322,112,1);
    words(c,'S T I L L R O O M    C I N E M A',26,32,'bold 11px '+sans,ink);
    words(c,section,24,88,'bold 41px '+serif,ink);words(c,'ADMISSION',26,104,'bold 9px '+mono,ink);
    words(c,'RESERVED SEATING',25,133,'bold 11px '+mono,ink);
    c.setLineDash([4,5]);stroke(c,ink,250,12,250,142,1);c.setLineDash([]);
    words(c,'ROW',284,63,'bold 10px '+mono,ink,'center');
    words(c,'G',284,98,'30px '+serif,ink,'center');
    c.restore();
  });
}
function cinema(c){
  box(c,'#4f202b',0,0,W,H);
  for(let i=0;i<W;i+=3){
    const fold=Math.sin(i/47+.5*Math.sin(i/109))*.5+.5,shine=fold**2.6;
    box(c,'rgba(213,125,123,'+(.145*shine)+')',i,0,3,H);
    box(c,'rgba(22,3,17,'+(.46*(1-fold)**1.8)+')',i,0,3,H);
  }
  for(let x=1;x<W;x+=3)stroke(c,'rgba(249,190,162,.033)',x,0,x+6,H,.8);
  grain(c,0,0,W,H,.65);
  ticketStub(c,-120,150,-.24,'#ba917a','#754638','BALCONY');
  ticketStub(c,905,985,.18,'#a5665c','#602f36','MATINÉE');
  // A soft line of gilt braid recedes across the bottom of the curtain.
  c.save();c.strokeStyle='#8e6751';c.globalAlpha=.65;c.lineWidth=3;c.beginPath();
  c.moveTo(-40,H-150);c.bezierCurveTo(150,H-38,260,H-91,352,H+9);c.stroke();
  c.setLineDash([2,6]);c.strokeStyle='#e1b275';c.lineWidth=2;c.stroke();c.restore();
}
function cancellation(c,x,y,angle){
  onAngle(c,x,y,angle,()=>{
    const ink='#796557';ring(c,0,0,52,ink,1.7);ring(c,0,0,47,ink);
    words(c,'PAR AVION',0,-12,'bold 13px '+mono,ink,'center');stroke(c,ink,-39,-3,39,-3);
    words(c,'AIR POST',0,17,'italic 15px '+serif,ink,'center');
    for(let i=0;i<4;i++){
      const y=i*9-18;c.strokeStyle=ink;c.lineWidth=1.4;c.beginPath();c.moveTo(51,y);
      c.bezierCurveTo(73,y-12,89,y+12,111,y);c.bezierCurveTo(130,y-12,148,y+12,178,y);c.stroke();
    }
  });
}
function postage(c,x,y){
  onAngle(c,x,y,.06,()=>{
    const edge=new Path2D();edge.rect(0,0,119,151);
    for(let n=6;n<119;n+=10){
      edge.moveTo(n+2.8,0);edge.arc(n,0,2.8,0,Math.PI);edge.closePath();
      edge.moveTo(n-2.8,151);edge.arc(n,151,2.8,Math.PI,Math.PI*2);edge.closePath();
    }
    for(let n=6;n<151;n+=10){
      edge.moveTo(0,n-2.8);edge.arc(0,n,2.8,-Math.PI/2,Math.PI/2);edge.closePath();
      edge.moveTo(119,n+2.8);edge.arc(119,n,2.8,Math.PI/2,Math.PI*1.5);edge.closePath();
    }
    shade(c,3,1,2,'rgba(75,47,27,.40)',()=>{c.fillStyle='#f0dfbb';c.fill(edge,'evenodd');});
    box(c,'#92755b',10,10,99,131);c.strokeStyle='#ead5b0';c.lineWidth=.9;c.strokeRect(14,14,91,123);
    words(c,'PHOTO BOOTH',60,34,'bold 11px '+mono,'#eddbb7','center');
    // A setting sun and flight path, engraved in parallel lines.
    for(let i=0;i<17;i++){
      const py=51+i*2.5,span=Math.sqrt(Math.max(0,22**2-(py-72)**2));
      stroke(c,'#e4c9a2',60-span,py,60+span,py,1);
    }
    polygon(c,[[23,98],[58,74],[91,57],[73,73],[79,76],[70,81],[67,95],[64,94],[63,82]],'#f5e2bb');
    words(c,'POSTE  •  04',60,121,'bold 11px '+mono,'#eddcbc','center');
  });
}
function airMail(c){
  box(c,'#88836a',0,0,W,H);grain(c,0,0,W,H,1.15);
  onAngle(c,39,176,-.10,()=>{
    shade(c,30,13,22,'rgba(54,42,26,.42)',()=>box(c,'#bd9e71',0,0,1155,879));
    box(c,linear(c,0,0,955,880,[[0,'#d3bc91'],[.65,'#b9a27a'],[1,'#c8af81']]),0,0,1155,879);
    polygon(c,[[0,879],[580,312],[1155,879]],'#c9b18a');
    stroke(c,'#a88f68',0,879,578,312,2);stroke(c,'#e3d0a7',580,315,1155,879,2);
    shade(c,5,1,3,'rgba(67,46,30,.23)',()=>polygon(c,[[0,0],[1155,0],[580,494]],'#d8c39b'));
    stroke(c,'#f2dfb9',0,1,580,492,2);grain(c,0,0,1155,879,.62);
    postage(c,904,46);cancellation(c,854,225,-.14);
  });
  onAngle(c,-54,1040,-.13,()=>{
    shade(c,8,2,4,'rgba(54,44,29,.35)',()=>box(c,'#ded0ae',0,0,288,94));
    box(c,'#4d6467',6,6,276,82);c.strokeStyle='#d6c6a2';c.lineWidth=1;c.strokeRect(10,10,268,74);
    words(c,'PAR AVION',145,44,'bold 31px '+sans,'#f1e1b9','center');
    words(c,'BY AIR MAIL',143,68,'bold 14px '+mono,'#e6d6af','center');grain(c,0,0,288,94,.45);
  });
}
function silk(c,x,y,angle,scale){
  onAngle(c,x,y,angle,()=>{
    c.scale(scale,scale);
    const pieces=[
      'M -5 -6 C -76 -104 -169 -93 -159 -52 C -157 -11 -62 11 -2 8 L -4 -2 C -57 -21 -115 -33 -130 -52 C -103 -52 -49 -22 -5 5 Z',
      'M 0 -7 C 87 -108 163 -88 150 -45 C 143 -18 62 13 3 9 L 5 -1 C 55 -19 115 -41 120 -52 C 92 -50 39 -18 2 6 Z',
      'M -7 4 C -52 42 -94 63 -133 136 L -106 127 L -99 151 C -57 85 -23 54 1 9 Z',
      'M 2 4 C 17 66 74 100 123 106 L 114 87 L 137 79 C 83 77 33 36 11 2 Z'
    ];
    for(let i=0;i<pieces.length;i++){
      const p=new Path2D(pieces[i]);
      const g=linear(c,-20,-65,13,75,[[0,'#421824'],[.28,'#80343c'],[.45,'#ab6660'],[.52,'#702930'],[.82,'#481b27'],[1,'#9e514f']]);
      shade(c,6,3,5,'rgba(37,11,18,.5)',()=>{c.fillStyle=g;c.fill(p);});
      c.strokeStyle='#ba8276';c.lineWidth=.9;c.stroke(p);
    }
    box(c,linear(c,-8,-8,9,8,[[0,'#45212a'],[.45,'#a6635e'],[.68,'#70363b'],[1,'#421d28']]),-9,-7,18,18);
  });
}
function party(c){
  box(c,'#783640',0,0,W,H);
  for(let x=0;x<W;x+=112)box(c,'rgba(238,184,155,.31)',x,0,56,H);
  for(let y=0;y<H;y+=112)box(c,'rgba(237,189,158,.28)',0,y,W,56);
  for(let x=0;x<W;x+=5)stroke(c,x%10?'#a66a6270':'#4e202b4a',x,0,x,H,1);
  for(let y=0;y<H;y+=4)stroke(c,'#f1c6ad23',0,y,W,y,.8);
  grain(c,0,0,W,H,.5);
  onAngle(c,916,-60,.047,()=>{
    box(c,'#e4c7a673',0,0,19,1500);
    for(let n=0;n<1380;n+=20){
      ring(c,0,n,6,'#dabda2',1.5);ring(c,18,n+8,7,'#dec4a8',1.6);
      stroke(c,'#e4c6a8',1,n-3,17,n+9,1.2);stroke(c,'#e4c6a8',17,n+9,1,n+18,1.2);
    }
  });
  silk(c,83,123,-.31,1.22);
  onAngle(c,869,1087,.13,()=>{
    const tag=new Path2D('M 24 0 H 202 V 83 H 24 L 0 42 Z');
    shade(c,9,2,4,'rgba(40,14,18,.35)',()=>{c.fillStyle='#e8d5bd';c.fill(tag);});
    circle(c,18,41,4,'#99695f');words(c,'For you',55,54,'italic 32px '+serif,'#863e49');
    c.beginPath();c.moveTo(18,41);c.bezierCurveTo(-28,64,-59,36,-99,72);c.strokeStyle='#c5a686';c.lineWidth=2;c.stroke();
  });
}
function slideMount(c,x,y,angle){
  onAngle(c,x,y,angle,()=>{
    const card=new Path2D();card.roundRect(0,0,316,282,6);card.roundRect(47,47,222,169,10);
    shade(c,12,4,7,'rgba(0,0,0,.65)',()=>{c.fillStyle='#aa9b7f';c.fill(card,'evenodd');});
    c.save();c.clip(card,'evenodd');box(c,'#bdaf93',0,0,316,282);
    c.strokeStyle='#837760';c.lineWidth=1;c.strokeRect(5,5,306,272);
    c.lineWidth=3;c.beginPath();c.roundRect(46,46,224,171,10);c.stroke();
    typeSlide(c,'135 / 36',17,30,14);typeSlide(c,'35 MM',243,30,13);
    typeSlide(c,'HEAT SEAL',17,253,16);typeSlide(c,'04',264,253,15);grain(c,0,0,316,282,.8);
    c.restore();
  });
}
function typeSlide(c,s,x,y,n){words(c,s,x,y,'bold '+n+'px '+mono,'#49473b');}
function slide(c){
  box(c,linear(c,0,0,W,H,[[0,'#514e44'],[.4,'#35372f'],[1,'#202721']]),0,0,W,H);
  grain(c,0,0,W,H,.9);
  onAngle(c,-79,346,-.12,()=>{
    shade(c,20,10,17,'rgba(0,0,0,.44)',()=>box(c,'#373a33',0,0,1210,850));
    polygon(c,[[0,0],[1210,0],[1100,155],[93,155]],'#43453c');stroke(c,'#242b24',93,157,1100,157,2);
    stroke(c,'#797565',95,153,1099,153,1);grain(c,0,0,1210,850,.73);
    words(c,'FILM ARCHIVE',86,330,'bold 19px '+mono,'#928c78');
    stroke(c,'#797765',84,350,340,350);stroke(c,'#797765',84,390,340,390);
    words(c,'135',81,560,'bold 138px '+sans,'#30322b');words(c,'135',80,558,'bold 138px '+sans,'#55564a');
  });
  slideMount(c,-122,45,-.18);slideMount(c,946,1018,.32);
}
function classic(c){
  box(c,linear(c,0,0,W,H,[[0,'#c8bfb0'],[.48,'#b2a798'],[1,'#a5998b']]),0,0,W,H);
  // A neutral bookcloth album with a shallow binding groove and deckled endpaper.
  for(let x=12;x<W;x+=5)stroke(c,'rgba(255,246,225,.09)',x,0,x,H,.7);
  for(let y=6;y<H;y+=4)stroke(c,'rgba(74,55,43,.06)',0,y,W,y,.8);
  grain(c,0,0,W,H,.50);
  box(c,linear(c,24,0,47,0,[[0,'#b2a79a00'],[.47,'#64554739'],[.55,'#efe7d435'],[1,'#b2a79a00']]),24,0,23,H);
  onAngle(c,W-22,0,.007,()=>{
    box(c,'#ded4c1',0,-14,60,H+28);
    for(let x=4;x<30;x+=4)stroke(c,'#bcae99',x,-14,x,H+14,.8);
  });
}
const designs={classic,cinema,airmail:airMail,party,slide};
function festiveBackdrop(c,image){
  const scale=Math.max(W/image.naturalWidth,H/image.naturalHeight);
  const width=image.naturalWidth*scale,height=image.naturalHeight*scale;
  c.drawImage(image,(W-width)*.64,(H-height)*.5,width,height);
  const shade=c.createLinearGradient(0,H*.73,0,H);
  shade.addColorStop(0,'rgba(35,9,12,0)');shade.addColorStop(1,'rgba(35,9,12,.87)');
  box(c,shade,0,H*.73,W,H*.27);
  c.strokeStyle='rgba(236,208,151,.65)';c.lineWidth=1.5;c.strokeRect(24,24,W-48,H-48);
  c.save();c.fillStyle='#f3dfb9';c.textAlign='center';c.font='italic 42px Baskerville, Georgia, serif';
  c.fillText('Last Christmas Photo Booth',W/2,H-55);c.restore();
}
export function mountedPrint(strip,style,holidayImage){
  const id=typeof style==='string'?style:style?.id;
  const stock=Object.hasOwn(designs,id)?id:'classic',out=document.createElement('canvas');out.width=W;out.height=H;
  const c=out.getContext('2d',{alpha:false});
  if(holidayImage)festiveBackdrop(c,holidayImage);else designs[stock](c);
  vignette(c);
  const angles={classic:-.008,cinema:-.024,airmail:.027,party:-.017,slide:.020};
  const angle=holidayImage?-.024:angles[stock],sin=Math.abs(Math.sin(angle)),cos=Math.cos(angle);
  const sw=strip.naturalWidth||strip.width,sh=strip.naturalHeight||strip.height;
  const scale=Math.min((H-(holidayImage?176:48))/(sh*cos+sw*sin),(W-96)/(sw*cos+sh*sin)),pw=sw*scale,ph=sh*scale;
  onAngle(c,W/2,holidayImage?H/2-31:H/2,angle,()=>{
    shade(c,29,10,14,'rgba(26,19,16,.44)',()=>box(c,'#b8aa90',-pw/2,-ph/2,pw,ph));
    shade(c,5,1,3,'rgba(28,21,17,.46)',()=>box(c,'#c6baa2',-pw/2,-ph/2,pw,ph));
    c.imageSmoothingQuality='high';c.drawImage(strip,-pw/2,-ph/2,pw,ph);
    stroke(c,'rgba(255,246,214,.55)',-pw/2,-ph/2,-pw/2,ph/2,.8);
  });
  return out;
}
