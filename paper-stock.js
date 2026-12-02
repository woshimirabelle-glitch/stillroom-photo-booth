// Drawing units follow the width of a 640-unit print. Light falls from the upper left.
const pulpTiles = new Map();
const TAU = Math.PI * 2;

function randomSource(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function periodicNoise(grid, cells, x, y) {
  const col = Math.floor(x), row = Math.floor(y);
  let dx = x - col, dy = y - row;
  dx *= dx * (3 - 2 * dx);
  dy *= dy * (3 - 2 * dy);
  const i = (row % cells) * cells, j = ((row + 1) % cells) * cells;
  const a = col % cells, b = (col + 1) % cells;
  const top = grid[i+a] * (1-dx) + grid[i+b] * dx;
  return top * (1-dy) + (grid[j+a] * (1-dx) + grid[j+b] * dx) * dy;
}

// One seamless, multiscale tile per paper finish, reused by picker and exports.
// Low-frequency pulp shows on a phone. The finer fibres resolve on the full strip.
function pulpTile(stock) {
  if (pulpTiles.has(stock)) return pulpTiles.get(stock);
  const board = stock === 'board', pearl = stock === 'pearl';
  const random = randomSource(board ? 1084 : pearl ? 520 : 851);
  const tile = document.createElement('canvas'), side = 384;
  tile.width = tile.height = side;
  const ctx = tile.getContext('2d');
  const coarse = Float32Array.from({length:36}, () => random() - .5);
  const fine = Float32Array.from({length:1024}, () => random() - .5);
  const pixels = ctx.createImageData(side, side);
  for (let y = 0, k = 0; y < side; y++) {
    for (let x = 0; x < side; x++, k += 4) {
      const pulp = periodicNoise(coarse, 6, x*6/side, y*6/side);
      const tooth = periodicNoise(fine, 32, x*32/side, y*32/side);
      const tone = (pulp*.52 + tooth*.62 + (random()-.5)*.92) * (board ? 64 : pearl ? 30 : 48);
      const light = tone > 0;
      pixels.data[k] = light ? 255 : 77;
      pixels.data[k+1] = light ? 250 : 57;
      pixels.data[k+2] = light ? 233 : 32;
      pixels.data[k+3] = Math.abs(tone);
    }
  }
  ctx.putImageData(pixels, 0, 0);
  ctx.lineCap = 'round';
  const count = board ? 1900 : pearl ? 750 : 1150;
  for (let i=0; i<count; i++) {
    const x=random()*side, y=random()*side, a=random()*TAU;
    const length=.7 + random()**2 * (board ? 11 : 5);
    const dx=Math.cos(a)*length, dy=Math.sin(a)*length*.63;
    const pale=random()>.52, alpha=(.06+random()*.23)*(pearl ? .56 : 1);
    ctx.strokeStyle=pale ? 'rgba(255,251,224,'+alpha+')' : 'rgba(94,68,42,'+alpha+')';
    ctx.lineWidth=.38+random()*.86;
    for (const ox of x<12 ? [0,side] : x>side-12 ? [0,-side] : [0]) {
      for (const oy of y<12 ? [0,side] : y>side-12 ? [0,-side] : [0]) {
        ctx.beginPath();ctx.moveTo(x+ox,y+oy);
        ctx.quadraticCurveTo(x+ox+dx*.55-dy*.15,y+oy+dy*.55+dx*.15,x+ox+dx,y+oy+dy);ctx.stroke();
      }
    }
  }
  pulpTiles.set(stock, tile);
  return tile;
}

export function paperGrain(ctx, x, y, w, h, stock) {
  ctx.fillStyle = ctx.createPattern(pulpTile(stock), 'repeat');
  ctx.fillRect(x,y,w,h);
}

function beveledRect(c,x,y,w,h,depth,upper,lower) {
  c.fillStyle=upper;
  c.beginPath();c.moveTo(x,y);c.lineTo(x+w,y);c.lineTo(x+w-depth,y+depth);
  c.lineTo(x+depth,y+depth);c.lineTo(x+depth,y+h-depth);c.lineTo(x,y+h);c.fill();
  c.fillStyle=lower;
  c.beginPath();c.moveTo(x+w,y);c.lineTo(x+w,y+h);c.lineTo(x,y+h);
  c.lineTo(x+depth,y+h-depth);c.lineTo(x+w-depth,y+h-depth);c.lineTo(x+w-depth,y+depth);c.fill();
}

export function finishSheet(c,x,y,w,h,stock) {
  const sheen=c.createLinearGradient(x,y,x+w,y+Math.min(h,w)*.45);
  sheen.addColorStop(0,'rgba(255,253,232,.19)');
  sheen.addColorStop(.38,'rgba(255,251,231,.025)');
  sheen.addColorStop(.78,'rgba(109,78,46,.01)');
  sheen.addColorStop(1,'rgba(109,78,46,.09)');
  c.fillStyle=sheen;c.fillRect(x,y,w,h);
  paperGrain(c,x,y,w,h,stock);
  const depth=stock==='board'?3.5:1.8;
  beveledRect(c,x,y,w,h,depth,'rgba(255,250,220,.56)','rgba(80,53,29,.32)');
}

export function printWindow(c,x,y,w,h,stock) {
  const board=stock==='board';
  if (!board) {
    // The narrow lip lifts the paper beside the print, casting a soft contact shadow.
    const scale=c.getTransform().a;
    c.save();
    c.shadowColor='rgba(89,62,37,.35)';
    c.shadowOffsetX=1.8*scale;c.shadowOffsetY=2.8*scale;c.shadowBlur=3.8*scale;
    c.fillStyle='#eee3ce';c.fillRect(x-6.5,y-6.5,w+13,h+13);
    c.restore();
  }
  // A shallow impression in the pearl stock, a deeper, exposed cross-section in the mount.
  const edges = board ? [
    [12,3.1,'#8c795a','#f6ead0'], [8.9,4.8,'#a28d68','#ebd7ae'],
    [4.1,1.7,'#514b3b','#a49072'], [2.4,2.5,'#22251e','#39392d']
  ] : [
    [6.6,2.4,'#beaf94','#fff9e9'], [4.2,1.4,'#89775e','#d2c2a7'],
    [2.8,2.9,'#292422','#463c34']
  ];
  for (const [outer,depth,upper,lower] of edges) {
    beveledRect(c,x-outer,y-outer,w+2*outer,h+2*outer,depth,upper,lower);
  }
  if (board) {
    c.save();
    c.beginPath();c.rect(x-9,y-9,w+18,h+18);c.rect(x-4,y-4,w+8,h+8);c.clip('evenodd');
    paperGrain(c,x-9,y-9,w+18,h+18,'board');
    c.restore();
  }
}

// Trace the actual scalloped outline so highlights and shadows follow the teeth.
function stampOutline(x,y,w,h,ticket) {
  const p=new Path2D(), step=ticket?30:17, r=ticket?6.5:3.2;
  function notches(length) {
    const count=Math.max(1,Math.floor((length-8)/step));
    const first=(length-(count-1)*step)/2;
    return Array.from({length:count},(_,i)=>first+i*step);
  }
  const horizontal=ticket?[]:notches(w), vertical=notches(h);
  p.moveTo(x,y);
  for(const offset of horizontal){p.lineTo(x+offset-r,y);p.arc(x+offset,y,r,Math.PI,0,true);}
  p.lineTo(x+w,y);
  for(const offset of vertical){p.lineTo(x+w,y+offset-r);p.arc(x+w,y+offset,r,-Math.PI/2,Math.PI/2,true);}
  p.lineTo(x+w,y+h);
  for(const offset of horizontal.slice().reverse()){p.lineTo(x+offset+r,y+h);p.arc(x+offset,y+h,r,0,-Math.PI,true);}
  p.lineTo(x,y+h);
  for(const offset of vertical.slice().reverse()){p.lineTo(x,y+offset+r);p.arc(x,y+offset,r,Math.PI/2,-Math.PI/2,true);}
  p.closePath();return p;
}

export function dieCutStock(c,x,y,w,h,ticket=false) {
  const shape=stampOutline(x,y,w,h,ticket);
  const scale=c.getTransform().a;
  c.save();
  c.shadowColor=ticket?'rgba(9,26,36,.55)':'rgba(47,12,21,.55)';
  c.shadowOffsetX=2.6*scale;c.shadowOffsetY=5.2*scale;c.shadowBlur=5*scale;
  c.fillStyle='#9e8566';c.fill(shape);
  c.restore();
  c.save();
  c.translate(0,-1.3);
  c.fillStyle=ticket?'#f5e9d0':'#f7e9ce';c.fill(shape);c.clip(shape);
  paperGrain(c,x,y,w,h,'laid');
  c.strokeStyle='rgba(255,252,225,.96)';c.lineWidth=2.2;c.stroke(shape);
  c.restore();
}
