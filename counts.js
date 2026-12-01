// Each set gets its own queue entry so activity in a second tab cannot replace it.
const prefix='stillroom-count-v1:',clientKey='stillroom-browser-v1';
const endpoint=location.hostname==='woshimirabelle-glitch.github.io'
  ?'https://stillroom-film-booth.woshimirabelle.chatgpt.site/sessions':'/sessions';
let sending=false,dirty=false,temporaryBrowser;
function browserId(){
  try{let id=localStorage.getItem(clientKey);if(!id){id=crypto.randomUUID();localStorage.setItem(clientKey,id);}return id;}
  catch{return temporaryBrowser??=crypto.randomUUID();}
}
async function send(event){
  const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(event),credentials:'omit',keepalive:true,redirect:'error'});
  return response.status===204;
}
async function flush(){
  if(sending){dirty=true;return;}
  sending=true;
  try{
    do{
      dirty=false;
      for(const key of Object.keys(localStorage).filter(k=>k.startsWith(prefix))){
        const original=localStorage.getItem(key);if(!original)continue;
        if(!await send(JSON.parse(original)))return;
        if(localStorage.getItem(key)===original)localStorage.removeItem(key);
      }
    }while(dirty);
  }catch{}finally{sending=false;}
}
export function countSet(set,people,paper=null){
  if(!set)return;
  const event={set,people,paper,browser:browserId()};
  try{localStorage.setItem(prefix+set,JSON.stringify(event));void flush();}
  catch{void send(event).catch(()=>{});}
}
window.addEventListener('online',flush);window.addEventListener('pageshow',flush);
