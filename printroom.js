import {styles,renderPaper} from './paper.js?v=7';
import {mountedPrint} from './mount.js?v=7';

const $=id=>document.getElementById(id);
function saveLink(link,url,name){link.href=url;link.download=name;}
function jpeg(canvas){return new Promise((ok,fail)=>canvas.toBlob(blob=>blob?ok(blob):fail(Error('编码失败')),'image/jpeg',.95));}
export function setupPrintroom({onSeal,onReel}){
  const dialog=$('paperDialog'),picker=$('paperChoices'),preview=$('paperPreview');
  let frames=[],timestamp,style,locked=null,pending=0,version=0,saving=false;
  const urls=[];
  const fields=['caption','font','size','exposure','grain','opacity'];
  function settings(){return Object.fromEntries([['style',style],...fields.map(k=>[k,$('paper-'+k).value])]);}
  function paint(){
    if(locked||!frames.length)return;
    const sheet=renderPaper(frames,settings(),timestamp,288);
    preview.width=sheet.width;preview.height=sheet.height;preview.getContext('2d').drawImage(sheet,0,0);
  }
  function queuePaint(){cancelAnimationFrame(pending);pending=requestAnimationFrame(paint);}
  function select(key){
    if(locked||saving)return;
    const stock=styles.find(s=>s.id===key);
    if(style==='classic'||key==='classic')$('paper-opacity').value=stock.defaultOpacity??85;
    style=key;
    $('paper-grain').value=stock.defaultGrain;$('paper-caption').placeholder=stock.title||'可选题字';
    for(const btn of picker.querySelectorAll('button'))btn.setAttribute('aria-pressed',String(btn.dataset.style===key));
    queuePaint();
  }
  function reset(){
    ++version;cancelAnimationFrame(pending);for(const url of urls)URL.revokeObjectURL(url);urls.length=0;
    frames=[];locked=null;saving=false;picker.replaceChildren();$('paperControls').disabled=false;
    $('paperDraft').hidden=false;$('paperSealed').hidden=true;$('paperTweaks').open=false;
    $('paperFinal').removeAttribute('src');$('paperNote').textContent='';$('resultSaved').hidden=true;
    for(const k of fields){const el=$('paper-'+k);el.value=el.dataset.default??'';}
    if(dialog.open)dialog.close();
  }
  function start(images,date){
    reset();frames=images.slice();timestamp=date;
    for(const stock of styles){
      const option=document.createElement('button');option.type='button';option.dataset.style=stock.id;
      const thumb=renderPaper(frames,{style:stock.id},timestamp,110);thumb.setAttribute('aria-hidden','true');
      const name=document.createElement('span');name.textContent=stock.label;option.append(thumb,name);
      option.onclick=()=>select(stock.id);picker.append(option);
    }
    select(styles[0].id);paint();dialog.showModal();
  }
  async function seal(){
    if(saving||locked||frames.length!==4)return;
    saving=true;$('paperControls').disabled=true;
    const run=version;
    try{
      const s=settings(),sheet=renderPaper(frames,s,timestamp,960);
      const card=mountedPrint(sheet,s.style);
      const [paperBlob,cardBlob]=await Promise.all([jpeg(sheet),jpeg(card)]);
      if(run!==version)return;
      const stock=styles.find(t=>t.id===s.style),name='Stillroom-'+stock.label;
      const paperUrl=URL.createObjectURL(paperBlob),cardUrl=URL.createObjectURL(cardBlob);urls.push(paperUrl,cardUrl);
      locked={sheet,card,file:new File([cardBlob],name+'-分享图.jpg',{type:'image/jpeg'})};
      frames=[];picker.replaceChildren();
      saveLink($('saveSocial'),cardUrl,locked.file.name);saveLink($('savePaper'),paperUrl,name+'-四格竖条.jpg');
      $('paperFinal').src=cardUrl;$('finalPreview').src=cardUrl;$('paperDraft').hidden=true;$('paperSealed').hidden=false;
      $('sharePaper').hidden=!(navigator.canShare?.({files:[locked.file]}));
      $('resultSaved').hidden=false;onSeal(sheet,s.style);
    }catch{if(version===run){$('paperControls').disabled=false;$('paperNote').textContent='生成中断，请再点一次出片。';}}
    finally{if(version===run)saving=false;}
  }
  $('sealPaper').onclick=seal;$('paperControls').oninput=queuePaint;
  $('sharePaper').onclick=async()=>{
    if(!locked)return;
    try{await navigator.share({files:[locked.file]});}
    catch(e){if(e.name!=='AbortError')$('shareNote').textContent='请保存分享图，或长按图片保存。';}
  };
  $('viewReel').onclick=()=>{if(locked){dialog.close();onReel(locked.sheet);}};
  $('closePaper').onclick=()=>dialog.close();$('reopenPaper').onclick=()=>dialog.showModal();
  return {start,reset,open:()=>dialog.showModal(),hasSession:()=>frames.length===4||!!locked};
}
