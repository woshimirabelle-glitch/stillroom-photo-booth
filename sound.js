// The shutter has two mechanical strikes. A descending band of noise and
// short ratchet clicks form the film advance. No recordings or microphone.
let audio;
export function unlockAudio(){
  try{audio ||= new (window.AudioContext||window.webkitAudioContext)();return audio.resume().catch(()=>{});}catch{}
}
function strike(start,duration,level,from,to){
  if(!audio||audio.state!=='running')return;
  const count=Math.ceil(audio.sampleRate*duration);
  const buffer=audio.createBuffer(1,count,audio.sampleRate),samples=buffer.getChannelData(0);
  for(let i=0;i<count;i++) samples[i]=(Math.random()*2-1);
  const noise=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();
  noise.buffer=buffer;filter.type='bandpass';filter.Q.value=.85;
  filter.frequency.setValueAtTime(from,start);filter.frequency.exponentialRampToValueAtTime(to,start+duration);
  gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(level,start+.003);
  gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
  noise.connect(filter).connect(gain).connect(audio.destination);noise.start(start);noise.stop(start+duration);
}
export function tick(){
  if(audio?.state==='running')strike(audio.currentTime,.025,.10,1600,900);
}
export function shutter(){
  if(audio?.state!=='running')return;
  const t=audio.currentTime;
  strike(t,.075,.68,3200,640);strike(t+.061,.087,.45,1700,310);
  strike(t+.19,.42,.25,1700,480);
  for(let i=0;i<9;i++)strike(t+.2+i*.033+i*i*.0006,.025,.105-i*.007,1900,670);
}

export function startFeed(recording=false, audible=true){
  if(!audio||audio.state!=='running')return null;
  const out=audio.createGain(),destination=recording?audio.createMediaStreamDestination():null;
  if(audible)out.connect(audio.destination);
  if(destination)out.connect(destination);
  const t=audio.currentTime,sources=[];
  // Low motor pitch under the paper feed and three short ratchet bursts.
  const motor=audio.createOscillator(),envelope=audio.createGain();
  motor.type='triangle';motor.frequency.setValueAtTime(91,t);motor.frequency.linearRampToValueAtTime(75,t+4.4);
  for(const [time,gain] of [[0,.0001],[.07,.045],[1.27,.027],[1.40,.008],[1.53,.04],[2.70,.027],[2.86,.008],[3.0,.04],[4.18,.031],[4.38,.0001]]){
    envelope.gain.exponentialRampToValueAtTime(gain,t+time);
  }
  motor.connect(envelope).connect(out);motor.start(t);motor.stop(t+4.55);sources.push(motor);
  for(let i=0;i<37;i++){
    const sec=.05+Math.floor(i/13)*1.44+(i%13)*.099+.006*Math.sin(i*1.4);
    const count=Math.ceil(audio.sampleRate*.039),buf=audio.createBuffer(1,count,audio.sampleRate);
    const data=buf.getChannelData(0);
    for(let n=0;n<count;n++)data[n]=(Math.random()*2-1)*Math.exp(-6*n/count);
    const pulse=audio.createBufferSource(),bp=audio.createBiquadFilter(),gain=audio.createGain();
    pulse.buffer=buf;bp.type='bandpass';bp.frequency.value=1100+(i%4)*135;gain.gain.value=i%12===0?.29:.09;
    pulse.connect(bp).connect(gain).connect(out);pulse.start(t+sec);sources.push(pulse);
  }
  return {track:destination?.stream.getAudioTracks()[0],stop(){
    for(const node of sources){try{node.stop();}catch{}node.disconnect();}
    out.disconnect();destination?.stream.getTracks().forEach(track=>track.stop());
  }};
}
