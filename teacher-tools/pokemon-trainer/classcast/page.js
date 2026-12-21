import {CastConnection,PAGE_W,PAGE_H,packPage,unpackPage,inkCount,fitText,makeCard,parseRoster,missingFrom} from './cast.js?v=1';

const $=id=>document.getElementById(id);
const FONT='"PingFang TC","Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei",sans-serif';
const NAMES_KEY='blockpoke.classcast.names',DRAFT_KEY='blockpoke.classcast.draft';
const clueInputs=[$('clue1'),$('clue2'),$('clue3')],fitNotes=[$('fit1'),$('fit2'),$('fit3')];
const scratch=document.createElement('canvas');scratch.width=PAGE_W;scratch.height=PAGE_H;
const pen=scratch.getContext('2d',{willReadFrequently:true});
const screen=$('screen').getContext('2d');

let pages=[],shown=0,connection=null,busy=false,onAir=false,aired=false,roster=[],pollTimer=null,queue=Promise.resolve();
const store={get(k){try{return localStorage.getItem(k)||'';}catch{return '';}},set(k,v){try{localStorage.setItem(k,v);}catch{}}};

// 把一則線索畫成掌機上那一頁：白底深字、置中、自動挑放得下的最大字級。
function drawClue(text){
  const measureAt=(s,size)=>{pen.font=`700 ${size}px ${FONT}`;return pen.measureText(s).width;};
  const fit=fitText(text,measureAt);
  pen.fillStyle='#fff';pen.fillRect(0,0,PAGE_W,PAGE_H);
  pen.fillStyle='#000';pen.textAlign='center';pen.textBaseline='middle';pen.font=`700 ${fit.size}px ${FONT}`;
  const top=(PAGE_H-fit.lines.length*fit.lineHeight)/2;
  fit.lines.forEach((line,i)=>pen.fillText(line,PAGE_W/2,top+fit.lineHeight*(i+.5)+1));
  return {bits:packPage(pen.getImageData(0,0,PAGE_W,PAGE_H).data),fit};
}

function rebuild(){
  pages=[];let problem=false;
  clueInputs.forEach((input,i)=>{
    const text=input.value.trim(),note=fitNotes[i];note.className='fit';note.textContent='';
    if(!text)return;
    if(i>0&&!clueInputs[i-1].value.trim()){note.className='fit bad';note.textContent=`請先寫線索 ${i}。`;problem=true;return;}
    const {bits,fit}=drawClue(text);
    if(!fit.fits){note.className='fit bad';note.textContent='字太多，掌機放不下，請縮短。';problem=true;return;}
    if(!inkCount(bits)){note.className='fit bad';note.textContent='這則線索畫不出來，請換一種寫法。';problem=true;return;}
    note.textContent=`${fit.lines.length} 行 · 字級 ${fit.size}`;
    pages.push(bits);
  });
  if(!clueInputs[0].value.trim()){fitNotes[0].textContent='至少要有線索 1。';}
  if(shown>=pages.length)shown=Math.max(0,pages.length-1);
  renderPages();renderScreen();
  $('publish').disabled=busy||!connection||problem||!pages.length;
  store.set(DRAFT_KEY,JSON.stringify({day:$('day').value,clues:clueInputs.map(c=>c.value)}));
}

function renderPages(){
  const box=$('pages');box.replaceChildren();
  pages.forEach((_,i)=>{const b=document.createElement('button');b.type='button';b.textContent=`線索 ${i+1}`;b.setAttribute('aria-pressed',String(i===shown));b.addEventListener('click',()=>{shown=i;renderPages();renderScreen();});box.append(b);});
}
function renderScreen(){
  const image=screen.createImageData(PAGE_W,PAGE_H),dots=pages[shown]?unpackPage(pages[shown]):null;
  for(let i=0;i<PAGE_W*PAGE_H;i++)image.data.set(dots&&dots[i]?[52,36,24,255]:[255,251,233,255],i*4);
  screen.putImageData(image,0,0);
  const day=Number($('day').value),where=`線索 ${pages.length?shown+1:0} / ${pages.length}`;
  $('watchSub').textContent=day?`Day ${day} · ${where}`:where;
}

function say(text,bad=false){const m=$('message');m.textContent=text;m.className=bad?'message bad':'message';}
function setBusy(value){busy=value;$('connect').disabled=value;rebuild();}
const serial=task=>(queue=queue.then(task,task)); // 發射台一次只回一個問題

function renderRoster(left){
  const expected=parseRoster($('names').value);
  $('count').textContent=String(roster.length);
  $('countOf').textContent=expected.length?` / ${expected.length}`:'';
  $('left').textContent=onAir?`還會廣播 ${left} 秒`:'廣播已結束';
  $('received').replaceChildren(...roster.map((r,i)=>{const li=document.createElement('li');li.textContent=r.name||`掌機 ${i+1}`;li.title=r.mac;return li;}));
  const missing=aired&&expected.length?missingFrom(expected,roster):[];
  $('missingBox').hidden=!missing.length;
  $('missing').replaceChildren(...missing.map(name=>{const li=document.createElement('li');li.textContent=name;return li;}));
}

async function poll(){
  if(!connection||!onAir)return;
  try{
    const result=await serial(()=>connection.roster(roster));
    roster=result.list;onAir=result.on;renderRoster(result.left);
    if(!onAir){finishAir(`廣播結束，共 ${roster.length} 台收到。`);return;}
  }catch(error){if(error.code==='disconnected')return;say(error.message,true);}
  pollTimer=setTimeout(poll,1000);
}
function finishAir(text){
  onAir=false;clearTimeout(pollTimer);$('stop').hidden=true;$('onair').querySelector('.pulse').hidden=true;
  if(text)say(text);rebuild();
}

$('connect').addEventListener('click',async()=>{
  if(!('serial' in navigator)){say('這個瀏覽器不能用 USB 連接，請改用電腦版 Chrome 或 Edge。',true);return;}
  setBusy(true);
  try{
    if(connection){await connection.close();connection=null;}
    const port=await navigator.serial.requestPort();
    const next=new CastConnection(port,{onDisconnect(){connection=null;$('deviceState').textContent='○ 發射台已斷線';$('deviceState').className='state';finishAir('');rebuild();}});
    const info=await next.open();
    if(!next.castReady){await next.close();throw new Error('這台掌機的遊戲系統還不支援課堂廣播，請先更新。');}
    connection=next;$('deviceState').textContent=`● 已連接發射台（${info.fw}）`;$('deviceState').className='state ok';say('');
    try{await serial(()=>connection.syncTime());}catch{}
  }catch(error){if(error.name!=='NotFoundError')say(error.message||'連接失敗，請再試一次。',true);}
  finally{setBusy(false);}
});

$('publish').addEventListener('click',async()=>{
  if(!connection||!pages.length)return;
  setBusy(true);clearTimeout(pollTimer);
  try{
    const card=makeCard(pages,{day:Number($('day').value)});
    await serial(()=>connection.publish(card,{seconds:Number($('seconds').value),onProgress:p=>{if(p.phase==='sending')say(`正在交給發射台 ${Math.round(p.done/p.total*100)}%`);}}));
    roster=[];onAir=true;aired=true;$('onair').hidden=false;$('onair').querySelector('.pulse').hidden=false;$('stop').hidden=false;
    say('廣播中。請孩子按「接收今日任務」。');renderRoster(Number($('seconds').value));
    pollTimer=setTimeout(poll,600);
  }catch(error){say(error.message||'發布失敗，請再試一次。',true);}
  finally{setBusy(false);}
});

$('stop').addEventListener('click',async()=>{
  if(!connection)return;
  try{await serial(()=>connection.stopCast());finishAir(`已停止，共 ${roster.length} 台收到。`);renderRoster(0);}
  catch(error){say(error.message,true);}
});

for(const input of clueInputs)input.addEventListener('input',rebuild);
$('day').addEventListener('change',rebuild);
$('names').addEventListener('input',()=>{store.set(NAMES_KEY,$('names').value);if(aired)renderRoster(0);});

try{const draft=JSON.parse(store.get(DRAFT_KEY)||'{}');if(draft.day)$('day').value=draft.day;(draft.clues||[]).forEach((c,i)=>{if(clueInputs[i])clueInputs[i].value=String(c).slice(0,120);});}catch{}
$('names').value=store.get(NAMES_KEY);
// 字型載入後字寬會變，重畫一次才會和孩子看到的一樣。
(document.fonts?.ready||Promise.resolve()).then(rebuild);
rebuild();
