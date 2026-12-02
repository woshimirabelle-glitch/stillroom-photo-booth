import {t} from './locale.js?v=8';
import {styles,renderPaper} from './paper.js?v=11';
import {mountedPrint} from './mount.js?v=9';

const $=id=>document.getElementById(id);
const englishPapers={classic:'Classic',cinema:'Cinema Ticket',airmail:'Air Mail',party:'Birthday Gingham',slide:'Black & White Slides'};
const paperName=stock=>t(stock.label,englishPapers[stock.id]||stock.id);
function saveLink(link,url,name){link.href=url;link.download=name;}
function jpeg(canvas){return new Promise((ok,fail)=>canvas.toBlob(blob=>blob?ok(blob):fail(Error(t('编码失败','Image encoding failed'))),'image/jpeg',.95));}
let festiveMountImage;
function loadFestiveMount(){
  if(!festiveMountImage){
    const image=new Image();
    image.src='./assets/christmas-share.jpg';
    festiveMountImage=image.decode().then(()=>image).catch(error=>{
      festiveMountImage=null;
      throw error;
    });
  }
  return festiveMountImage;
}
export function setupPrintroom({onSeal,onReel}){
  const dialog=$('paperDialog'),picker=$('paperChoices'),preview=$('paperPreview');
  let frames=[],timestamp,style,locked=null,pending=0,version=0,saving=false,exported=false;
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
    $('paper-grain').value=stock.defaultGrain;$('paper-caption').placeholder=stock.title||t('可选题字','Optional caption');
    for(const btn of picker.querySelectorAll('button'))btn.setAttribute('aria-pressed',String(btn.dataset.style===key));
    queuePaint();
  }
  function reset(){
    ++version;cancelAnimationFrame(pending);for(const url of urls)URL.revokeObjectURL(url);urls.length=0;
    frames=[];locked=null;saving=false;exported=false;picker.replaceChildren();$('paperControls').disabled=false;
    $('paperDraft').hidden=false;$('paperSealed').hidden=true;$('paperTweaks').open=false;
    $('paperFinal').removeAttribute('src');$('resultSaved').hidden=true;
    $('paperNote').textContent=t('每组只冲印一种款式，出片后定稿。','Choose one paper for this session. Developing your print locks the design.');
    $('shareNote').textContent=t('也可长按图片保存到相册。','You can also press and hold the image to save it to your photos.');
    const backdrop=$('festiveMount');
    if(backdrop)backdrop.checked=backdrop.defaultChecked;
    for(const k of fields){const el=$('paper-'+k);el.value=el.dataset.default??'';}
    if(dialog.open)dialog.close();
  }
  function start(images,date){
    reset();frames=images.slice();timestamp=date;
    for(const stock of styles){
      const option=document.createElement('button');option.type='button';option.dataset.style=stock.id;
      const thumb=renderPaper(frames,{style:stock.id},timestamp,110);thumb.setAttribute('aria-hidden','true');
      const name=document.createElement('span');name.textContent=paperName(stock);option.append(thumb,name);
      option.onclick=()=>select(stock.id);picker.append(option);
    }
    select(styles[0].id);paint();dialog.showModal();
  }
  async function seal(){
    if(saving||locked||frames.length!==4)return;
    saving=true;$('paperControls').disabled=true;
    const run=version;
    try{
      const s=settings();
      $('paperNote').textContent=t('正在冲印…','Developing your print…');
      let holidayImage;
      if($('festiveMount')?.checked){
        try{holidayImage=await loadFestiveMount();}
        catch{
          if(version===run){
            $('paperControls').disabled=false;
            $('paperNote').textContent=t('圣诞背景没有载入，请重试，或取消勾选后出片。','The Christmas backdrop did not load. Try again or uncheck it to develop your print.');
          }
          return;
        }
      }
      if(run!==version)return;
      const sheet=renderPaper(frames,s,timestamp,960);
      const card=holidayImage?mountedPrint(sheet,s.style,holidayImage):mountedPrint(sheet,s.style);
      const [paperBlob,cardBlob]=await Promise.all([jpeg(sheet),jpeg(card)]);
      if(run!==version)return;
      const stock=styles.find(t=>t.id===s.style),name='Last Christmas Photo Booth-'+paperName(stock);
      const paperUrl=URL.createObjectURL(paperBlob),cardUrl=URL.createObjectURL(cardBlob);urls.push(paperUrl,cardUrl);
      locked={sheet,card,file:new File([cardBlob],name+t('-分享图.jpg','-share-card.jpg'),{type:'image/jpeg'})};
      frames=[];picker.replaceChildren();
      saveLink($('saveSocial'),cardUrl,locked.file.name);saveLink($('savePaper'),paperUrl,name+t('-四格竖条.jpg','-photo-strip.jpg'));
      $('paperFinal').src=cardUrl;$('finalPreview').src=cardUrl;$('paperDraft').hidden=true;$('paperSealed').hidden=false;
      $('sharePaper').hidden=!(navigator.canShare?.({files:[locked.file]}));
      $('resultSaved').hidden=false;onSeal(sheet,s.style);
    }catch{if(version===run){$('paperControls').disabled=false;$('paperNote').textContent=t('生成中断，请再点一次出片。','The print could not be created. Try developing it again.');}}
    finally{if(version===run)saving=false;}
  }
  $('sealPaper').onclick=seal;$('paperControls').oninput=queuePaint;
  $('sharePaper').onclick=async()=>{
    if(!locked)return;
    try{await navigator.share({files:[locked.file]});markExported();}
    catch(e){if(e.name!=='AbortError')$('shareNote').textContent=t('请保存分享图，或长按图片保存。','Save the share card, or press and hold the image to save it.');}
  };
  function markExported(){if(locked)exported=true;}
  $('saveSocial').addEventListener('click',markExported);
  $('savePaper').addEventListener('click',markExported);
  $('viewReel').onclick=()=>{if(locked){dialog.close();onReel(locked.sheet);}};
  $('closePaper').onclick=()=>dialog.close();$('reopenPaper').onclick=()=>dialog.showModal();
  return {start,reset,markExported,open:()=>dialog.showModal(),hasSession:()=>frames.length===4||!!locked,hasUnsaved:()=>frames.length===4||(!!locked&&!exported)};
}
