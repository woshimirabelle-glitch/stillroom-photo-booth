// Retain the source height when switching formats so camera distance and
// the visible waistline stay constant. Narrow sources get a film matte.
export function outputFrame(w,h,format='native'){
  if(format==='native'){
    const scale=Math.min(1,1600/Math.max(w,h));
    return {width:Math.round(w*scale),height:Math.round(h*scale),coverage:1};
  }
  const [x,y]=format==='portrait'?[9,16]:[16,9];
  const unit=Math.max(1,Math.floor(Math.min(h/y,1600/Math.max(x,y))));
  return {width:x*unit,height:y*unit,coverage:(x/y)/(w/h)};
}
