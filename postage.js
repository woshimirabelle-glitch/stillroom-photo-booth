// Original paper and engraved airmail artwork, drawn in the print's coordinate system.
const TAU=Math.PI*2;
let kraftGrain;

function randomSource(seed){
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

// A periodic grid keeps the pulp variation continuous across the edge of the tile.
function pulpNoise(n,random){
  const grid=Float32Array.from({length:n*n},()=>random()*2-1);
  return (u,v)=>{
    let x=u*n,y=v*n;
    const i=Math.floor(x),j=Math.floor(y),right=(i+1)%n,below=(j+1)%n;
    x-=i;y-=j;x=x*x*(3-2*x);y=y*y*(3-2*y);
    const a=grid[j*n+i]*(1-x)+grid[j*n+right]*x;
    const b=grid[below*n+i]*(1-x)+grid[below*n+right]*x;
    return a*(1-y)+b*y;
  };
}

function makeKraftGrain(){
  const size=320,tile=document.createElement('canvas');
  tile.width=tile.height=size;
  const g=tile.getContext('2d'),pixels=g.createImageData(size,size);
  const random=randomSource(684933),coarse=pulpNoise(4,random),medium=pulpNoise(13,random),fine=pulpNoise(57,random);
  for(let y=0;y<size;y++){
    for(let x=0;x<size;x++){
      const u=x/size,v=y/size,k=(y*size+x)*4;
      const value=coarse(u,v)*5+medium(u,v)*3.8+fine(u,v)*2.8+(random()+random()-1)*21;
      pixels.data[k]=205+value;pixels.data[k+1]=164+value*.94;pixels.data[k+2]=109+value*.8;pixels.data[k+3]=255;
    }
  }
  g.putImageData(pixels,0,0);
  g.lineCap='round';
  for(let i=0;i<2100;i++){
    const x=random()*size,y=random()*size;
    const length=.45+Math.pow(random(),3)*7,angle=(random()-.5)*Math.PI;
    const dx=Math.cos(angle)*length,dy=Math.sin(angle)*length;
    const bend=(random()-.5)*length*.24;
    g.lineWidth=.24+random()*.52;
    g.strokeStyle=random()<.56?'rgba(84,48,24,.23)':'rgba(255,236,192,.40)';
    // Wrap fibres that cross the seam so their ends are visible in the adjoining tile.
    const wrapX=x+dx>size?-size:0,wrapY=y+dy>size?-size:y+dy<0?size:0;
    for(const ox of wrapX?[0,wrapX]:[0]){
      for(const oy of wrapY?[0,wrapY]:[0]){
        g.beginPath();g.moveTo(x+ox,y+oy);
        g.quadraticCurveTo(x+ox+dx*.55+bend,y+oy+dy*.5-bend,x+ox+dx,y+oy+dy);g.stroke();
      }
    }
  }
  return tile;
}

/** Paint the entire sheet before its edge stripes, headings and photographs. */
export function drawKraft(c,w,h){
  if(w<=0||h<=0)return;
  kraftGrain??=makeKraftGrain();
  c.save();
  c.fillStyle=c.createPattern(kraftGrain,'repeat');c.fillRect(0,0,w,h);
  const light=c.createLinearGradient(0,0,w*.92,h*.18);
  light.addColorStop(0,'rgba(255,230,172,.24)');light.addColorStop(.49,'rgba(229,204,153,.04)');
  light.addColorStop(1,'rgba(87,49,23,.10)');c.fillStyle=light;c.fillRect(0,0,w,h);
  // Shallow impressions catch light on one lip, with the opposite lip in shadow.
  c.lineCap='round';
  for(const [edge,yFactor,size] of [[1,.13,84],[0,.41,62],[1,.67,105],[0,.91,49]]){
    c.save();c.translate(edge?w:0,h*yFactor);c.scale(edge?-1:1,1);
    const mark=new Path2D();mark.moveTo(-2,0);mark.bezierCurveTo(size*.22,2,size*.5,4,size*.68,11);
    mark.quadraticCurveTo(size*.85,15,size,16);
    c.lineWidth=1.2;c.strokeStyle='rgba(84,54,28,.13)';c.stroke(mark);
    c.translate(0,1);c.lineWidth=.8;c.strokeStyle='rgba(255,234,181,.37)';c.stroke(mark);c.restore();
  }
  c.restore();
}

function notchedEdge(p,x1,y1,x2,y2,steps){
  const dx=(x2-x1)/steps,dy=(y2-y1)/steps,length=Math.hypot(dx,dy);
  const ux=dx/length,uy=dy/length,r=Math.min(1.45,length*.29);
  for(let i=0;i<steps;i++){
    const x=x1+dx*(i+.5),y=y1+dy*(i+.5);
    p.lineTo(x-ux*r,y-uy*r);
    p.bezierCurveTo(x-ux*r-uy*r*1.55,y-uy*r+ux*r*1.55,
      x+ux*r-uy*r*1.55,y+uy*r+ux*r*1.55,x+ux*r,y+uy*r);
  }
  p.lineTo(x2,y2);
}
function stampShape(){
  const p=new Path2D();p.moveTo(0,0);notchedEdge(p,0,0,72,0,13);notchedEdge(p,72,0,72,90,17);
  p.quadraticCurveTo(70,96,62,101);notchedEdge(p,62,101,0,101,11);notchedEdge(p,0,101,0,0,19);p.closePath();return p;
}

const ink='#763f32',paper='#f0dfb8';
function engraving(c){
  c.fillStyle=ink;c.strokeStyle=ink;c.lineWidth=.75;
  c.strokeRect(5,5,62,90);c.lineWidth=.35;c.strokeRect(6.6,6.6,58.8,86.8);
  // Alternating teeth, like the edge of an engraved frame.
  for(let y=9;y<92;y+=2.6){
    c.fillRect(7.8,y,1.3,.7);c.fillRect(62.9,y,1.3,.7);
  }
  c.textAlign='center';c.textBaseline='alphabetic';c.font='bold 10.5px Georgia, serif';c.fillText('POSTES',36,17,48);
  c.lineWidth=.65;c.beginPath();c.moveTo(10,20);c.lineTo(62,20);c.stroke();
  const view=new Path2D();view.rect(10.5,22,51,52.5);
  c.save();c.clip(view);c.lineWidth=.30;
  for(let y=23;y<65;y+=1.55){
    c.beginPath();c.moveTo(10,y);c.bezierCurveTo(24,y-.4,42,y+.7,62,y-.15);c.stroke();
  }
  const disc=new Path2D();disc.arc(46.5,35.3,7.3,0,TAU);
  c.fillStyle=paper;c.fill(disc);c.stroke(disc);
  // Two ridgelines. Each printed face has its own parallel hatch direction.
  const mountains=new Path2D('M8 59 16 53 20 54 29 43 32 45 35 42 43 52 50 46 54 49 62 43 65 46 65 77 8 77Z');
  c.fillStyle=paper;c.fill(mountains);c.lineWidth=.72;c.stroke(mountains);
  const scree=new Path2D('M29 43 32 45 35 42 39 48 36 47 38 51 34 48 31 50 32 46 27 49ZM50 46 54 49 55 52 52 50 53 54 48 51 47 52Z');
  c.fillStyle=ink;c.fill(scree);
  c.save();c.clip(mountains);c.lineWidth=.37;
  for(let i=-6;i<71;i+=2.15){
    c.beginPath();c.moveTo(i+11,51+Math.sin(i)*3);c.lineTo(i,65);c.lineTo(i-6,70);c.stroke();
  }
  c.restore();
  const fore=new Path2D('M7 65 Q19 57 31 61 Q43 65 63 54 L64 76 7 76Z');
  c.fillStyle=ink;c.fill(fore);c.save();c.clip(fore);c.strokeStyle=paper;c.lineWidth=.48;
  for(let y=60;y<79;y+=2.05){
    c.beginPath();c.moveTo(9,y+5);c.bezierCurveTo(27,y-3,36,y+9,64,y-6);c.stroke();
  }
  c.restore();
  // The forked tail, white throat and swept wings stay distinct at stamp size.
  const bird=new Path2D('M14 43 Q21 40 27 38 Q19 37 14 32 Q22 35 28 34 Q21 29 19 23 Q28 31 37 33 Q39 30 42 30.5 Q45 30 46 31.7 L51 32.1 46 33.7 Q45 37 40 38 Q36 39.5 29 40.2 L18 47 24 40.7Z');
  c.lineWidth=1.7;c.strokeStyle=paper;c.stroke(bird);c.fillStyle=ink;c.fill(bird);
  c.strokeStyle=paper;c.lineWidth=.52;c.beginPath();c.moveTo(24,29.5);c.quadraticCurveTo(30,34.1,35.5,34.8);
  c.moveTo(19,34);c.quadraticCurveTo(24,36.8,29.5,36.5);c.moveTo(39,36.5);c.quadraticCurveTo(43,35.4,44,33.7);c.stroke();
  c.fillStyle=paper;c.beginPath();c.arc(43.4,32.4,.53,0,TAU);c.fill();c.restore();
  c.strokeStyle=ink;c.lineWidth=.7;c.stroke(view);
  c.textAlign='left';c.fillStyle=ink;c.font='bold 15px Georgia, serif';c.fillText('25',10,89);
  c.font='italic 6px Georgia, serif';c.fillText('c',26,85);
  c.textAlign='right';c.font='bold 5.9px Georgia, serif';c.fillText('PAR AVION',62,84);
  c.font='4px Georgia, serif';c.fillText('COURRIER AÉRIEN',62,89,31);
}

function cancelStamp(c){
  c.save();c.translate(78,74);c.rotate(-.13);
  c.strokeStyle=c.fillStyle='rgba(63,61,48,.65)';c.lineWidth=.85;
  for(const radius of [16.8,14.5]){
    c.beginPath();c.arc(0,0,radius,-2.45,.74);c.stroke();c.beginPath();c.arc(0,0,radius,.80,3.72);c.stroke();
  }
  c.lineWidth=.62;
  for(let y=-5;y<=5;y+=5){
    c.beginPath();c.moveTo(-41,y+2);c.bezierCurveTo(-36,y-1,-32,y-.7,-28,y+.9);c.quadraticCurveTo(-23,y+3,-15,y);c.stroke();
  }
  c.font='bold 4.7px Georgia, serif';c.textAlign='center';c.fillText('AIR MAIL',0,-4);
  c.fillRect(-9,-1.5,18,.6);c.font='6px Georgia, serif';c.fillText('S • R',0,5.1);c.restore();
}

/** A 72 × 101 design. The cancellation extends about 22 design units to the right. */
export function drawPostage(c,x,y,w,h){
  if(w<=0||h<=0)return;
  c.save();c.translate(x+w/2,y+h/2);c.scale(w/72,h/101);c.rotate(-.055);c.translate(-36,-50.5);
  const outline=stampShape();
  // Offset the contact shadow separately from the softer raised-edge shadow.
  c.save();c.translate(1.8,2.3);c.fillStyle='rgba(57,35,23,.21)';c.fill(outline);c.restore();
  c.save();c.translate(.45,.8);c.fillStyle='rgba(69,42,24,.34)';c.fill(outline);c.restore();
  c.save();c.clip(outline);
  const cream=c.createLinearGradient(0,0,72,101);
  cream.addColorStop(0,'#f7eccc');cream.addColorStop(.64,paper);cream.addColorStop(1,'#d9c295');
  c.fillStyle=cream;c.fillRect(0,0,72,101);engraving(c);
  const rng=randomSource(67334);
  // Speckled ink and paper, including light pinholes in the solid engraved areas.
  for(let n=0;n<470;n++){
    const x=rng()*72,y=rng()*101;c.fillStyle=n%3?'rgba(249,231,193,.47)':'rgba(104,74,44,.21)';
    c.fillRect(x,y,.15+rng()*.58,.18+rng()*.42);
  }
  c.restore();
  // The lifted corner has a tapered cast shadow and a lighter reverse face.
  const foldShadow=new Path2D('M60 101 Q66 96 67 89 Q70 92 72 90 Q72 97 60 101Z');
  c.fillStyle='rgba(65,41,25,.29)';c.fill(foldShadow);
  const flap=new Path2D('M62 100.8 Q66.5 96.5 65.8 91.6 Q69 92.7 71.7 90.1 Q69.8 96.1 62 100.8Z');
  const fold=c.createLinearGradient(64,92,69,97);
  fold.addColorStop(0,'#b19b75');fold.addColorStop(.45,'#fff0cf');fold.addColorStop(1,'#ceb58b');c.fillStyle=fold;c.fill(flap);
  cancelStamp(c);c.restore();
}
