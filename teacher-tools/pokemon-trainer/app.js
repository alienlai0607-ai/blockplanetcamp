import {FOOD_NAMES,foodLayer,makeFoods} from './food.js?v=1';
import {simplifyXiaobuExample,upgradeXiaobuToOfficial64} from './mascot.js?v=20261214-xiaobu64b';
import {drawTogether,TOGETHER_SCENES} from './trainer-motion.js?v=2';
import {drawStatusPreview} from './status-preview.js?v=20261211-pokki3';
import {PALETTE, STORAGE_KEY, MAX_PROJECTS, MAX_FRAMES, STAT_KEYS, STAT_LABELS, STAT_MIN, STAT_MAX, STAT_BUDGET, DEFAULT_STATS, validateStats, makeProject, nameOf, readCollection, importSprite, serialize, History, stroke, fill, resize, addFrame, deleteFrame, moveFrame, previousPixels, sheetPixels, TIMES, TIME_NAMES, BACKGROUND_SIZE, backgroundLayer, backgroundTemplate, WORLD_PRESETS, worldPreset} from './model.js?v=20261214-xiaobu64b';
import {DEVICE,SCENES,COMPANION_PROTOTYPES,encodeDevice,decodeDevice,drawDevice,drawCozyHome,drawFeedPreview,drawPosterCard,spritePlacement,deviceWarnings,timeAtHour,rgb565,color565,FALLBACK} from './device.js?v=20261214-clean2';
import {magicAnimateFrames,JINGLE_NOTES,JINGLE_PRESETS,playChiptuneNote,loadJingle,saveJingle,drawCartridgeCover,drawClassPokedexPoster} from './studio-extras.js?v=20261214-xiaobu64b';
import {AnimationPlayer} from './playback.js?v=4';
import {mountDevicePanel} from './usb-ui.js?v=20261211-blockpoke1';

import {TRAINER_KEY,makeTrainer,upgradeTrainerExample,readTrainer,serializeTrainer,trainerName,drawTrainerIntro} from './trainer.js?v=2';

const $ = id => document.getElementById(id);
const all = selector => [...document.querySelectorAll(selector)];
const canvas = $('drawingCanvas'), ctx = canvas.getContext('2d');
let collection, storageError=false, damagedStorage=false, legacyBackup=0,exampleBackup=null;
try {
  const saved=localStorage.getItem(STORAGE_KEY);
  if(saved) { collection=readCollection(saved);legacyBackup=JSON.parse(saved).version<3?JSON.parse(saved).version:0;
    for(const p of collection.projects)if(simplifyXiaobuExample(p)||upgradeXiaobuToOfficial64(p))exampleBackup=saved;
  }
} catch { storageError=true;damagedStorage=true; }
if(!collection) { const p=makeProject('小布（範例）',64,'xiaobu'); collection={version:3,activeId:p.id,projects:[p]}; }
let project=collection.projects.find(p=>p.id===collection.activeId), history=new History();
let trainer=makeTrainer(),trainerSaved=false,trainerDamaged=false,trainerLegacyBackup=null;
try{const saved=localStorage.getItem(TRAINER_KEY);if(saved){trainer=readTrainer(saved);trainerSaved=true;if(upgradeTrainerExample(trainer))trainerLegacyBackup=saved;}}catch{trainerDamaged=true;}
const trainerHistory=new History();let introTimer=null,introStarted=0;
let mode='character',time='day',histories={character:history,trainer:trainerHistory};
let arcadeOpen=false;
let foodKind=0;
const drawing=()=>mode==='food'?foodLayer(project,foodKind):mode==='trainer'?trainer:mode==='character'?project:backgroundLayer(project,time);
const historyKey=()=>mode==='food'?'food'+foodKind:mode==='trainer'?'trainer':mode==='character'?'character':time;
let tool='pencil', color=PALETTE[0], brush=1, grid=true, mirror=false;
let pointer=null, last=null, saveTimer, toastTimer, dirty=!damagedStorage, keyboardCursor=null;
let confirmResolve=null;
let onion=true;
let renderedProjectId=null;
let deviceScene='home',homeBgMode='window',deviceArt=null,deviceBytes=null,feedTimer=null,feedStarted=0;
const player=new AnimationPlayer(()=>renderPreview());

function toast(message) { $('toast').textContent=message;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),4200); }
function saveStatus(message,error=false) { const el=$('saveStatus');el.classList.toggle('error',error);el.replaceChildren(Object.assign(document.createElement('span'),{className:'status-dot'}),document.createTextNode(message)); }
function persist() {
  clearTimeout(saveTimer);
  if(!dirty) return !storageError;
  try {
    if(exampleBackup){const key=STORAGE_KEY+'.xiaobu64-backup';if(!localStorage.getItem(key))localStorage.setItem(key,exampleBackup);exampleBackup=null;}
    if(legacyBackup){const old=localStorage.getItem(STORAGE_KEY),key=STORAGE_KEY+`.v${legacyBackup}-backup`;if(old&&!localStorage.getItem(key))localStorage.setItem(key,old);legacyBackup=0;}
    // Preserve an unreadable previous collection before writing new work.
    if(damagedStorage) { const old=localStorage.getItem(STORAGE_KEY);if(old)localStorage.setItem(STORAGE_KEY+'.recovery',old);damagedStorage=false; }
    if(trainerDamaged){const old=localStorage.getItem(TRAINER_KEY);if(old)localStorage.setItem(TRAINER_KEY+'.recovery',old);trainerDamaged=false;}
    if(trainerLegacyBackup){const key=TRAINER_KEY+'.side-example-backup';if(!localStorage.getItem(key))localStorage.setItem(key,trainerLegacyBackup);trainerLegacyBackup=null;}
    localStorage.setItem(TRAINER_KEY,serializeTrainer(trainer));
    localStorage.setItem(STORAGE_KEY,JSON.stringify(collection));dirty=false;storageError=false;saveStatus('已儲存在此瀏覽器');return true;
  } catch { storageError=true;saveStatus('尚未儲存，請下載作品檔',true);return false; }
}
function changed() { if(mode!=='trainer')project.updatedAt=new Date().toISOString();dirty=true;saveStatus('正在儲存…');clearTimeout(saveTimer);saveTimer=setTimeout(persist,300); }
function renderSprite(target,p,scale=1) {
  target.width=p.width*scale;target.height=p.height*scale;
  const c=target.getContext('2d');c.clearRect(0,0,target.width,target.height);c.imageSmoothingEnabled=false;
  p.pixels.forEach((v,i)=>{if(v){c.fillStyle=v;c.fillRect((i%p.width)*scale,Math.floor(i/p.width)*scale,scale,scale);}});
}
function render(updateAllFrames=true) {
  const target=drawing(),cell=canvas.width/target.width;
  const previous=mode==='character'&&onion?previousPixels(project):null;
  ctx.clearRect(0,0,canvas.width,canvas.height);ctx.imageSmoothingEnabled=false;
  for(let y=0;y<target.height;y++)for(let x=0;x<target.width;x++) {
    const i=y*target.width+x;
    ctx.fillStyle=target.pixels[i] || ((x+y)%2?'#edf4fa':'#ffffff');ctx.fillRect(x*cell,y*cell,cell,cell);
    if(!target.pixels[i]&&previous?.[i]){ctx.save();ctx.globalAlpha=.24;ctx.fillStyle=previous[i];ctx.fillRect(x*cell,y*cell,cell,cell);ctx.restore();}
  }
  if(grid) {
    ctx.beginPath();ctx.strokeStyle='#325b7922';ctx.lineWidth=1;
    for(let i=1;i<target.width;i++){const n=i*cell+.5;ctx.moveTo(n,0);ctx.lineTo(n,512);ctx.moveTo(0,n);ctx.lineTo(512,n);}ctx.stroke();
  }
  if(mirror){ctx.save();ctx.strokeStyle='#dc835b';ctx.setLineDash([6,6]);ctx.beginPath();ctx.moveTo(256,0);ctx.lineTo(256,512);ctx.stroke();ctx.restore();}
  if(keyboardCursor){ctx.strokeStyle='#dc835b';ctx.lineWidth=3;ctx.strokeRect(keyboardCursor[0]*cell+1.5,keyboardCursor[1]*cell+1.5,cell-3,cell-3);}
  refreshDevice(updateAllFrames);renderPreview();renderFrames(updateAllFrames);renderBackgroundUI(updateAllFrames);
  $('previewName').textContent=mode==='food'?FOOD_NAMES[foodKind]:mode==='trainer'?trainerName(trainer.name):nameOf(project.name);
  $('previewStats').textContent=mode==='food'?'16 × 16 · 自繪食物':mode==='trainer'?'我的身分卡 · 32 × 32':`${project.width} × ${project.height} · ${project.frames.length} 格動畫`;
  $('canvasSize').value=String(target.width);$('canvasSize').disabled=mode!=='character';
  $('canvasSize').hidden=mode!=='character';
  if($('canvasSizeBadge')){$('canvasSizeBadge').hidden=mode==='character';$('canvasSizeBadge').textContent=`${target.width} × ${target.height}`;}
  if($('namePencil'))$('namePencil').hidden=mode==='food';
  if($('mascotExample'))$('mascotExample').hidden=mode!=='character';
  if($('partnerElementPanel'))$('partnerElementPanel').hidden=mode!=='character';
  if($('speedControls'))$('speedControls').hidden=mode==='food'||mode==='trainer';
  $('canvasSizeLabel').textContent=mode==='food'?'點心畫布':mode==='background'?'世界畫布':'角色畫布';
  $('undo').disabled=!history.past.length;$('consoleB').disabled=!history.past.length;$('redo').disabled=!history.future.length;
  $('projectCount').textContent=collection.projects.length;
  $('projectNumber').textContent=String(collection.projects.indexOf(project)+1).padStart(3,'0');
}
function renderPreview() {
  if(mode==='food'){
    const elapsed=feedTimer?(performance.now()-feedStarted)/1600:0;
    drawFeedPreview($('deviceCanvas'),project,foodKind,Math.min(1,elapsed));
    drawStatusPreview($('deviceCanvas'),Number($('previewHour').value));
    $('previewName').textContent=FOOD_NAMES[foodKind];$('previewStats').textContent='16 × 16 · 自繪點心';$('playbackStatus').textContent=feedTimer?'試餵中！夥伴吃得超開心 ♥':'點下方「試餵夥伴」搶先看動畫';return;
  }

  if(mode==='trainer'){
    const scene=$('trainerScene').value,elapsed=introTimer?performance.now()-introStarted:0;
    if(scene==='intro')drawTrainerIntro($('deviceCanvas'),trainer,project,introTimer?elapsed:null);
    else drawTogether($('deviceCanvas'),trainer,project,scene,elapsed,project.backgrounds[time]);
    drawStatusPreview($('deviceCanvas'),Number($('previewHour').value));
    $('playbackStatus').textContent=(scene==='intro'?'丟球出場':TOGETHER_SCENES[scene])+(introTimer?' · 播放中':' · 按播放鍵試試');return;
  }
  const index=player.running?player.index:project.activeFrame;
  if(deviceArt){
    const deviceFrame=player.running?player.index:project.activeFrame;
    if(deviceScene==='home'){
      drawCozyHome($('deviceCanvas'),project,trainer,time,deviceFrame,homeBgMode,Number($('previewHour').value));
      if($('deviceUIToggle').checked)drawStatusPreview($('deviceCanvas'),Number($('previewHour').value));
    }else{
      drawDevice($('deviceCanvas'),deviceArt,time,deviceFrame,deviceScene);
      if($('deviceUIToggle').checked)drawStatusPreview($('deviceCanvas'),Number($('previewHour').value));
    }
  }
  renderSprite($('previewCanvas'),{...project,pixels:project.frames[index]});
  $('playbackStatus').textContent=TIME_NAMES[time]+(deviceScene==='home'?(homeBgMode==='window'?' · 木屋窗景':' · 全螢幕基地'):' · 計步探索')+' · '+(player.running?`播放中 ${index+1} / ${project.frames.length}`:`第 ${index+1} 格`);
  for(const b of all('[data-frame]'))b.classList.toggle('is-playing',player.running&&Number(b.dataset.frame)===index);
}
function refreshDevice(full=true){
  if(full||!deviceArt){
    try{deviceBytes=encodeDevice(project,trainer,{companionBase:project.companionBase});deviceArt=decodeDevice(deviceBytes);$('downloadDevice').disabled=false;
      $('deviceBudget').textContent=`素材 ${(deviceBytes.length/1024).toFixed(1)} / 64 KiB · 解碼後 ${(deviceArt.decodedBytes/1024).toFixed(1)} KiB · ${deviceArt.fps} 格／秒`;
    }catch(error){deviceArt=null;deviceBytes=null;$('downloadDevice').disabled=true;$('deviceBudget').textContent=error.message;}
  }else{
    if(mode==='background')deviceArt.backgrounds[time]=project.backgrounds[time].map(c=>color565(rgb565(c||FALLBACK[time])));
    else if(mode==='character')deviceArt.frames[project.activeFrame]=project.pixels.map(c=>c===null?null:color565(rgb565(c)));
    $('deviceBudget').textContent='繪製中，放開筆尖後更新容量';
  }
  $('deviceWarnings').replaceChildren(...deviceWarnings(project,deviceScene).map(message=>Object.assign(document.createElement('li'),{textContent:message})));
  $('explorationOverlay').toggleAttribute('hidden',deviceScene!=='exploration');$('homeOverlay').toggleAttribute('hidden',deviceScene!=='home');
  $('deviceUI').toggleAttribute('hidden',(mode==='trainer'||mode==='food'||deviceScene==='home')||!$('deviceUIToggle').checked);
  $('deviceGuides').toggleAttribute('hidden',mode!=='background'||!$('guideToggle').checked);
  const guideKey=deviceScene==='home'?(homeBgMode==='window'?'homeWindow':'home'):'exploration';
  $('guideRegions').replaceChildren(...SCENES[guideKey].regions.map(([x,y,w,h])=>{const rect=document.createElementNS('http://www.w3.org/2000/svg','rect');for(const [k,v]of Object.entries({x,y,width:w,height:h}))rect.setAttribute(k,v);return rect;}));
  if($('guideWindow'))$('guideWindow').toggleAttribute('hidden',guideKey!=='homeWindow');
  const p=spritePlacement(project,deviceScene);$('guideCharacter').toggleAttribute('hidden',!p||guideKey==='homeWindow');
  if(p)for(const [k,v]of Object.entries({x:p.x+p.left*p.scale,y:p.y+p.top*p.scale,width:p.width,height:p.height}))$('guideCharacter').setAttribute(k,v);
}
$('previewMode').addEventListener('change',()=>{const playing=player.running;stopPlayback();$('previewStage').classList.toggle('device-mode',$('previewMode').value==='device');render();if(playing)togglePlayback();});
$('trainerScene').addEventListener('change',()=>{stopPlayback();renderPreview();});
$('deviceScene').addEventListener('change',()=>{deviceScene=$('deviceScene').value;render();});
$('deviceUIToggle').addEventListener('change',()=>render());$('guideToggle').addEventListener('change',()=>render());
$('previewHour').addEventListener('input',()=>{const hour=Number($('previewHour').value);selectTime(timeAtHour(hour));$('previewHour').value=hour;$('previewHourLabel').textContent=`${String(hour).padStart(2,'0')}:00 · ${TIME_NAMES[time]}`;});
$('downloadDevice').addEventListener('click',()=>{finishStroke();refreshDevice();if(!deviceBytes)return;download(new Blob([deviceBytes],{type:'application/octet-stream'}),filename()+'.tpdevice');toast('已下載實機素材包；請保留完整作品檔供下次編輯。');});
function renderFrames(updateAll=true) {
  const list=$('frameList');
  if(renderedProjectId!==project.id||list.children.length!==project.frames.length){
    const focus=document.activeElement?.dataset.frame;list.replaceChildren();renderedProjectId=project.id;updateAll=true;
    project.frames.forEach((_,index)=>{
      const b=document.createElement('button');b.className='frame-card';b.dataset.frame=index;b.setAttribute('aria-label',`編輯第 ${index+1} 格`);
      const c=document.createElement('canvas'),label=document.createElement('span');label.textContent=String(index+1).padStart(2,'0');b.append(c,label);b.addEventListener('click',()=>selectFrame(index));list.append(b);
    });
    if(focus!==undefined)list.querySelector(`[data-frame="${Math.min(Number(focus),project.frames.length-1)}"]`)?.focus({preventScroll:true});
  }
  project.frames.forEach((pixels,index)=>{
    const b=list.children[index];b.classList.toggle('active',index===project.activeFrame);b.classList.toggle('is-playing',player.running&&player.index===index);b.setAttribute('aria-pressed',String(index===project.activeFrame));
    if(updateAll||index===project.activeFrame)renderSprite(b.querySelector('canvas'),{...project,pixels});
  });
  $('frameCount').textContent=`${project.frames.length} / ${MAX_FRAMES}`;
  $('frameBadge').textContent=mode==='character'?`FRAME ${String(project.activeFrame+1).padStart(2,'0')}`:`${TIME_NAMES[time]}背景 · 64 × 64`;
  $('duplicateFrame').disabled=$('addFrame').disabled=project.frames.length>=MAX_FRAMES;
  $('deleteFrame').disabled=project.frames.length<=1;
  $('moveFrameLeft').disabled=project.activeFrame===0;$('moveFrameRight').disabled=project.activeFrame===project.frames.length-1;
  all('[data-frame-step]').forEach(b=>{const n=(mode==='character'?project.activeFrame:TIMES.indexOf(time))+Number(b.dataset.frameStep);b.disabled=n<0||n>=(mode==='character'?project.frames.length:TIMES.length);});
  $('onionToggle').disabled=project.activeFrame===0;
  $('fpsInput').value=project.fps;$('fpsValue').textContent=`${project.fps} FPS`;
  $('downloadSheet').disabled=mode==='trainer'||mode==='food'||project.frames.length<2;
  syncPlayButtons();
}
function renderBackgroundUI(updateAll=true) {
  const editingBackground=mode==='background',editingTrainer=mode==='trainer',editingFood=mode==='food';
  $('foodPanel').hidden=!editingFood;$('nameInput').disabled=editingFood;
  $('foodKind').value=String(foodKind);$('companionBase').value=String(project.companionBase??133);
  if(editingFood){$('frameBadge').textContent=FOOD_NAMES[foodKind]+' · 16 × 16';all('[data-frame-step]').forEach(b=>b.disabled=true);}
  document.querySelector('.workspace').classList.toggle('trainer-mode',editingTrainer);$('trainerPanel').hidden=!editingTrainer;$('previewStage').classList.toggle('trainer-preview',editingTrainer);$('previewStage').classList.toggle('device-mode',editingTrainer||editingFood||$('previewMode').value==='device');$('previewMode').disabled=editingTrainer||editingFood;
  $('nameInput').maxLength=editingTrainer?16:24;$('nameInput').placeholder=editingTrainer?'為自己取個名字（最多 8 字）':'為夥伴取個名字';document.querySelector('label[for=nameInput]').textContent=editingTrainer?'訓練家名字':'寶可夢名字';
  $('downloadProject').lastChild.textContent=editingTrainer?'保存訓練家檔':'保存完整作品';$('importProject').lastChild.textContent=editingTrainer?'開啟訓練家檔':'開啟作品檔';$('fpsInput').disabled=editingTrainer||editingFood;$('deviceScene').disabled=editingTrainer||editingFood;
  if(editingTrainer){$('frameBadge').textContent='TRAINER · 32 × 32';all('[data-frame-step]').forEach(b=>b.disabled=true);}
  $('animationPanel').hidden=mode!=='character';$('backgroundPanel').hidden=!editingBackground;
  $('drawingModeHint').textContent=editingFood?'正在畫'+FOOD_NAMES[foodKind]+' · 16 × 16；會出現在餵食選單和吃飯動畫。':editingTrainer?'正在畫自己 · 一張造型，自動帶入陪伴動作。':editingBackground?`正在畫${TIME_NAMES[time]}背景 · 64 × 64 像素，在「BlockPoke 1.75G 預覽」查看木屋窗景與全螢幕效果。`:'正在畫夥伴 · 透明的地方會透出背景。';
  $('coordinate').textContent=`${drawing().width} × ${drawing().height} 像素`;
  $('dpadCaption').textContent=editingBackground?'切換時段':'切換畫格';
  $('dpad').setAttribute('aria-label',editingBackground?'切換背景時段':'切換動畫畫格');
  all('[data-frame-step]').forEach(b=>b.setAttribute('aria-label',(Number(b.dataset.frameStep)<0?'上一個':'下一個')+(editingBackground?'時段':'畫格')));
  all('[data-mode]').forEach(b=>{const on=b.dataset.mode===(arcadeOpen?'arcade':mode);b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
  all('[data-time]').forEach(b=>{
    const on=b.dataset.time===time;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));
    const thumb=b.querySelector('canvas');if(thumb&&(updateAll||(editingBackground&&on)))renderSprite(thumb,backgroundLayer(project,b.dataset.time));
  });
  renderSprite($('previewBackground'),backgroundLayer(project,time));
  $('previewBackground').setAttribute('aria-label',`${TIME_NAMES[time]}自繪背景`);
  $('deviceTimeLabel').textContent=`${TIME_NAMES[time]} · 計步尋寶中`;
  $('previewHour').value={morning:7,day:12,night:21}[time];
  $('previewHourLabel').textContent={morning:'早晨 05:00–09:59',day:'白天 10:00–17:59',night:'夜晚 18:00–04:59'}[time];
  $('copyBackgroundLabel').textContent=`複製到${TIME_NAMES[time]}`;
  for(const option of $('copyBackgroundFrom').options)option.disabled=option.value===time;
  if($('copyBackgroundFrom').value===time)$('copyBackgroundFrom').value=TIMES.find(t=>t!==time);
  const clearLabel=editingFood?'清空'+FOOD_NAMES[foodKind]:editingBackground?`清空${TIME_NAMES[time]}背景`:'清空目前畫格';
  $('clear').title=clearLabel;$('clear').setAttribute('aria-label',clearLabel);
  $('downloadPngLabel').textContent=editingFood?'食物 PNG':editingBackground?'背景 PNG':'此格 PNG';
}
function selectMode(next) {
  if(!['trainer','character','background','food','arcade'].includes(next))return;
  const frame=$('arcadePanel');
  if(arcadeOpen&&next!=='arcade')frame.contentWindow.arcadeCommand?.('hide');
  arcadeOpen=next==='arcade';
  document.body.classList.toggle('game-open',arcadeOpen);
  frame.hidden=!arcadeOpen;
  document.querySelector('[data-view="edit"]').textContent=arcadeOpen?'✎ 寫程式':'✎ 畫畫';
  document.querySelector('[data-view="preview"]').textContent=arcadeOpen?'◉ 試玩':'◉ 看看效果';
  $('ballPreview').setAttribute('aria-label',arcadeOpen?'執行或暫停遊戲':'播放或暫停夥伴動畫');
  $('ballPreview').disabled=arcadeOpen?$('arcade-play').disabled:$('playAnimation').disabled;
  $('newLabel').textContent=arcadeOpen?'新遊戲':'新增';
  const url=new URL(window.location.href);url.searchParams.set('mode',next);window.history.replaceState(null,'',url);
  if(arcadeOpen){
    finishStroke();stopPlayback();persist();
    all('[data-mode]').forEach(b=>{const on=b.dataset.mode==='arcade';b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
    if(!frame.hasAttribute('src'))frame.src='./arcade/index.html?v=20261214-clean1';
    else requestAnimationFrame(()=>frame.contentWindow.arcadeCommand?.('show'));
    return;
  }
  finishStroke();stopPlayback();mode=next;$('nameInput').value=mode==='trainer'?trainer.name:project.name;history=histories[historyKey()] ||= new History();keyboardCursor=null;render();
}
function selectTime(next) {
  if(!TIMES.includes(next))return;
  finishStroke();time=next;history=histories[historyKey()] ||= new History();keyboardCursor=null;render();
}
all('[data-mode]').forEach(b=>b.addEventListener('click',()=>selectMode(b.dataset.mode)));
all('[data-time]').forEach(b=>b.addEventListener('click',()=>selectTime(b.dataset.time)));
$('copyBackground').addEventListener('click',async()=>{
  const source=$('copyBackgroundFrom').value;if(mode!=='background'||source===time||!TIMES.includes(source))return;
  if(await ask(`用${TIME_NAMES[source]}背景作為起點？`,`會覆蓋${TIME_NAMES[time]}背景，仍可按復原找回。複製後可以各自修改。`,'複製背景'))action(()=>{drawing().pixels=project.backgrounds[source].slice();});
});
$('resetBackground').addEventListener('click',async()=>{
  if(mode!=='background')return;
  const pick=$('worldPresetPicker')?.value||'default';
  const label=pick==='default'?`${TIME_NAMES[time]}預設風景`:WORLD_PRESETS[pick];
  if(await ask(`套用「${label}」範本？`,'會替換目前這張世界背景，仍可按復原找回。','套用範本'))action(()=>{drawing().pixels=pick==='default'?backgroundTemplate(time):worldPreset(pick);});
});
function syncBgModeUI(next){
  homeBgMode=next==='full'?'full':'window';
  if($('homeBgMode'))$('homeBgMode').value=homeBgMode;
  for(const b of all('#worldBgModeButtons button')){
    const on=b.dataset.bgmode===homeBgMode;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));
  }
  render();
}
for(const b of all('#worldBgModeButtons button'))b.addEventListener('click',()=>{deviceScene='home';if($('deviceScene'))$('deviceScene').value='home';syncBgModeUI(b.dataset.bgmode);});
$('homeBgMode')?.addEventListener('change',()=>syncBgModeUI($('homeBgMode').value));
$('homeBgMode')?.addEventListener('sync',()=>syncBgModeUI($('homeBgMode').value));
function syncElementUI(){
  const base=Number(project.companionBase??133);
  const proto=COMPANION_PROTOTYPES.find(x=>x.id===base)||COMPANION_PROTOTYPES[4];
  if($('companionBase'))$('companionBase').value=String(proto.id);
  if($('elementPreviewMeta'))$('elementPreviewMeta').textContent=proto.type;
  for(const b of all('#partnerElementBar button')){
    const on=Number(b.dataset.base)===proto.id;
    b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));
  }
  syncStatUI();
}
function projectStats(){
  try{project.stats=validateStats(project.stats);}catch{project.stats={...DEFAULT_STATS};}
  return project.stats;
}
function syncStatUI(){
  const bar=$('partnerStatBar');if(!bar)return;
  const st=projectStats();
  const used=STAT_KEYS.reduce((sum,k)=>sum+st[k],0);
  const rem=STAT_BUDGET-used;
  if($('statRemaining')){$('statRemaining').textContent=`剩餘 ${rem} / ${STAT_BUDGET}`;$('statRemaining').classList.toggle('has-points',rem>0);}
  for(const k of STAT_KEYS){
    const valEl=bar.querySelector(`[data-stat-val="${k}"]`);
    const decEl=bar.querySelector(`[data-stat-dec="${k}"]`);
    const incEl=bar.querySelector(`[data-stat-inc="${k}"]`);
    if(valEl)valEl.textContent=String(st[k]);
    if(decEl)decEl.disabled=st[k]<=STAT_MIN;
    if(incEl)incEl.disabled=st[k]>=STAT_MAX||rem<=0;
  }
}
if($('partnerElementBar')){
  for(const proto of COMPANION_PROTOTYPES){
    const b=document.createElement('button');b.type='button';b.className='el-chip';b.dataset.base=String(proto.id);
    b.style.setProperty('--el-col',proto.color);b.style.setProperty('--el-bg',proto.bg);
    b.textContent=proto.name;
    b.addEventListener('click',()=>{project.companionBase=proto.id;changed();refreshDevice();syncElementUI();});
    $('partnerElementBar').append(b);
  }
}
if($('partnerStatBar')){
  for(const k of STAT_KEYS){
    const pill=document.createElement('div');pill.className='stat-pill';
    const lbl=document.createElement('span');lbl.className='stat-name';lbl.textContent=STAT_LABELS[k];
    const dec=document.createElement('button');dec.type='button';dec.className='stat-step';dec.dataset.statDec=k;dec.textContent='−';dec.setAttribute('aria-label',`減少${STAT_LABELS[k]}`);
    const val=document.createElement('strong');val.className='stat-num';val.dataset.statVal=k;val.textContent='3';
    const inc=document.createElement('button');inc.type='button';inc.className='stat-step';inc.dataset.statInc=k;inc.textContent='＋';inc.setAttribute('aria-label',`增加${STAT_LABELS[k]}`);
    dec.addEventListener('click',()=>{const st=projectStats();if(st[k]>STAT_MIN){st[k]--;changed();syncStatUI();}});
    inc.addEventListener('click',()=>{const st=projectStats();const used=STAT_KEYS.reduce((s,key)=>s+st[key],0);if(st[k]<STAT_MAX&&used<STAT_BUDGET){st[k]++;changed();syncStatUI();}});
    pill.append(lbl,dec,val,inc);
    $('partnerStatBar').append(pill);
  }
}
function syncPlayButtons() {
  $('playAnimation').disabled=$('consoleA').disabled=false;
  if(mode==='food'){
    $('playLabel').textContent=feedTimer?'試餵中…':'試餵夥伴';
    $('playIcon').setAttribute('href',feedTimer?'#i-pause':'#i-play');
    $('playAnimation').setAttribute('aria-pressed',String(!!feedTimer));
    $('animationHint').textContent='按「試餵夥伴！」搶先看自己畫的點心飛進夥伴嘴裡冒愛心！';
    return;
  }
  if(mode==='trainer'){$('playLabel').textContent=introTimer?'停止預覽':'播放陪伴動畫';$('playIcon').setAttribute('href',introTimer?'#i-pause':'#i-play');$('playAnimation').setAttribute('aria-pressed',String(!!introTimer));$('consoleA').setAttribute('aria-pressed',String(!!introTimer));$('animationHint').textContent='選一個情境，再按播放；原本畫的造型會自動動起來，不用重畫。';$('consoleA').setAttribute('aria-label','A：訓練家陪伴預覽');return;}
  $('playAnimation').setAttribute('aria-pressed',String(player.running));$('consoleA').setAttribute('aria-pressed',String(player.running));
  $('playLabel').textContent=player.running?'暫停動畫':'播放動畫';$('playIcon').setAttribute('href',player.running?'#i-pause':'#i-play');
  $('consoleA').setAttribute('aria-label',player.running?'A：暫停動畫':'A：播放動畫');
  $('playAnimation').disabled=$('consoleA').disabled=false;
  const identical=project.frames.length>1&&project.frames.every(frame=>frame.every((pixel,i)=>pixel===project.frames[0][i]));
  const hint=project.frames.length<2?(mode==='background'?'角色目前只有 1 格。切回「畫夥伴」，複製此格並改一點動作，就能搭配背景播放。':'目前只有 1 格。按「複製此格」，改一點動作後就能播放。'):identical?'每格圖案目前相同，播放時會像靜止；修改其中一格就能看見動作。':'動畫會在上方「BlockPoke 1.75G 預覽」中播放。';
  if($('animationHint').textContent!==hint)$('animationHint').textContent=hint;
}
function stopPlayback() {if(introTimer){clearInterval(introTimer);introTimer=null;}if(feedTimer){clearInterval(feedTimer);feedTimer=null;}player.stop();syncPlayButtons();renderPreview();}
function togglePlayback() {
  finishStroke();
  if(mode==='food'){
    if(feedTimer){stopPlayback();return;}
    feedStarted=performance.now();
    feedTimer=setInterval(()=>{renderPreview();if(performance.now()-feedStarted>=1650){clearInterval(feedTimer);feedTimer=null;syncPlayButtons();renderPreview();}},33);
    syncPlayButtons();renderPreview();return;
  }
  if(mode==='trainer'){if(introTimer){stopPlayback();return;}introStarted=performance.now();introTimer=setInterval(()=>{renderPreview();if($('trainerScene').value==='intro'&&performance.now()-introStarted>=2800){clearInterval(introTimer);introTimer=null;syncPlayButtons();}},33);syncPlayButtons();renderPreview();return;}
  if(project.frames.length<2){toast(mode==='background'?'先切回「畫夥伴」，複製出第 2 格並改一點動作，就能播放。':'還需要第 2 格：先按「複製此格」，再改一點表情或動作。');return;}
  if(player.running)stopPlayback();else if(player.start({...project,fps:$('previewMode').value==='device'?Math.min(project.fps,DEVICE.maxFps):project.fps}))syncPlayButtons();
}
function selectFrame(index) {if(index<0||index>=project.frames.length)return;finishStroke();stopPlayback();project.activeFrame=index;dirty=true;persist();keyboardCursor=null;render();}
function finishStroke() {
  if(pointer===null)return;
  const id=pointer;pointer=null;last=null;
  if(canvas.hasPointerCapture?.(id))canvas.releasePointerCapture(id);
  if(history.commit(drawing()))changed();render();
}
function action(callback,target=drawing(),undoHistory=history) { finishStroke();stopPlayback();undoHistory.begin(target);callback();if(undoHistory.commit(target))changed();render(); }
function selectProject(p) { finishStroke();stopPlayback();persist();project=p;collection.activeId=p.id;mode='character';time='day';history=new History();histories={character:history,trainer:trainerHistory};keyboardCursor=null;$('nameInput').value=p.name;dirty=true;persist();syncElementUI();render(); }
function selectTool(value) {
  tool=value;all('[data-tool]').forEach(b=>{const on=b.dataset.tool===tool;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
  $('toolHint').textContent=({pencil:'畫筆 · 按住拖曳就能畫',eraser:'橡皮擦 · 擦掉的地方會變透明',fill:'填色 · 點一下，填滿相連區域',picker:'吸色 · 點一下畫布，選取那個顏色'})[tool];
}
function selectColor(value) {
  color=value;$('selectedHex').textContent=color?.toUpperCase()||'透明';$('selectedSwatch').style.background=color||'repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 0/8px 8px';
  all('.color-swatch').forEach(b=>{const on=b.dataset.color===color;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
  $('transparentColor').setAttribute('aria-pressed',String(color===null));
  if(tool==='eraser'||tool==='picker')selectTool('pencil');
}
function position(event) { const target=drawing(),r=canvas.getBoundingClientRect();const x=Math.floor((event.clientX-r.left)*target.width/r.width),y=Math.floor((event.clientY-r.top)*target.height/r.height);return x>=0&&y>=0&&x<target.width&&y<target.height?[x,y]:null; }
function applyAt(point,from=point) { const c=tool==='eraser'?null:color;if(tool==='fill')fill(drawing(),...point,c,mirror);else stroke(drawing(),from,point,c,brush,mirror); }
canvas.addEventListener('pointerdown',event=>{
  if(pointer!==null||event.button!==0)return;
  const p=position(event);if(!p)return;event.preventDefault();stopPlayback();canvas.focus({preventScroll:true});keyboardCursor=null;
  if(tool==='picker'){selectColor(drawing().pixels[p[1]*drawing().width+p[0]]);return;}
  pointer=event.pointerId;canvas.setPointerCapture(pointer);last=p;history.begin(drawing());applyAt(p);render();
});
canvas.addEventListener('pointermove',event=>{
  const p=position(event);$('coordinate').textContent=p?`${p[0]+1}, ${p[1]+1}`:`${drawing().width} × ${drawing().height} 像素`;
  if(pointer!==event.pointerId)return;
  if(!p){last=null;return;}if(tool!=='fill'){applyAt(p,last||p);render(false);}last=p;
});
for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,event=>{if(pointer===event.pointerId)finishStroke();});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
function undo(){finishStroke();stopPlayback();if(history.undo(drawing())){keyboardCursor=null;changed();render();}}
function redo(){finishStroke();stopPlayback();if(history.redo(drawing())){keyboardCursor=null;changed();render();}}
$('undo').addEventListener('click',undo);$('redo').addEventListener('click',redo);
$('consoleB').addEventListener('click',undo);$('consoleA').addEventListener('click',togglePlayback);$('playAnimation').addEventListener('click',togglePlayback);
$('duplicateFrame').addEventListener('click',()=>{if(project.frames.length<MAX_FRAMES)action(()=>addFrame(project,true));});
$('addFrame').addEventListener('click',()=>{if(project.frames.length<MAX_FRAMES)action(()=>addFrame(project,false));});
$('deleteFrame').addEventListener('click',async()=>{if(project.frames.length>1&&await ask('刪除這個畫格？',`只刪除第 ${project.activeFrame+1} 格，其餘畫格會保留。可用復原找回。`,'刪除畫格'))action(()=>deleteFrame(project));});
$('moveFrameLeft').addEventListener('click',()=>action(()=>moveFrame(project,-1)));$('moveFrameRight').addEventListener('click',()=>action(()=>moveFrame(project,1)));
all('[data-frame-step]').forEach(b=>b.addEventListener('click',()=>mode==='character'?selectFrame(project.activeFrame+Number(b.dataset.frameStep)):selectTime(TIMES[TIMES.indexOf(time)+Number(b.dataset.frameStep)])));
$('onionToggle').addEventListener('click',()=>toggle('onionToggle',onion=!onion));
$('fpsInput').addEventListener('input',e=>{$('fpsValue').textContent=`${e.target.value} FPS`;});
$('fpsInput').addEventListener('change',e=>{const fps=Number(e.target.value);if(!Number.isInteger(fps)||fps<1||fps>12)return;const wasPlaying=player.running;action(()=>{project.fps=fps;},project,histories.character);if(wasPlaying)togglePlayback();});
all('[data-tool]').forEach(b=>b.addEventListener('click',()=>selectTool(b.dataset.tool)));
all('[data-brush]').forEach(b=>b.addEventListener('click',()=>{brush=Number(b.dataset.brush);all('[data-brush]').forEach(a=>{const on=a===b;a.classList.toggle('active',on);a.setAttribute('aria-pressed',String(on));});}));
for(const c of PALETTE) { const b=document.createElement('button');b.className='color-swatch';b.dataset.color=c;b.style.background=c;b.setAttribute('aria-label',`顏色 ${c}`);b.title=c.toUpperCase();b.addEventListener('click',()=>selectColor(c));$('palette').append(b); }
$('customColor').addEventListener('input',e=>selectColor(e.target.value));$('transparentColor').addEventListener('click',()=>selectColor(null));
function toggle(id,value) { $(id).classList.toggle('active',value);$(id).setAttribute('aria-pressed',String(value));render(); }
$('gridToggle').addEventListener('click',()=>toggle('gridToggle',grid=!grid));$('mirrorToggle').addEventListener('click',()=>toggle('mirrorToggle',mirror=!mirror));
$('nameInput').addEventListener('input',e=>{if(mode==='trainer'){trainer.name=e.target.value;changed();$('previewName').textContent=trainerName(trainer.name);renderPreview();return;}project.name=e.target.value;changed();$('previewName').textContent=mode==='food'?FOOD_NAMES[foodKind]:mode==='trainer'?trainerName(trainer.name):nameOf(project.name);});
$('nameInput').addEventListener('blur',()=>{if(mode==='trainer'){trainer.name=trainerName(trainer.name);$('nameInput').value=trainer.name;changed();render();return;}project.name=nameOf(project.name);$('nameInput').value=project.name;changed();});
function ask(title,message,ok='確定') {
  finishStroke();stopPlayback();
  if(confirmResolve)confirmResolve(false);
  $('confirmTitle').textContent=title;$('confirmText').textContent=message;$('confirmOk').textContent=ok;$('confirmDialog').showModal();$('confirmCancel').focus();
  return new Promise(resolve=>{confirmResolve=resolve;});
}
function finishConfirm(value) { $('confirmDialog').close();const resolve=confirmResolve;confirmResolve=null;resolve?.(value); }
$('confirmCancel').addEventListener('click',()=>finishConfirm(false));$('confirmOk').addEventListener('click',()=>finishConfirm(true));$('confirmDialog').addEventListener('cancel',e=>{e.preventDefault();finishConfirm(false);});
all('[data-close]').forEach(b=>b.addEventListener('click',()=>$(b.dataset.close).close()));
$('clear').addEventListener('click',async()=>{
  if(!drawing().pixels.some(Boolean))return;
  const bg=mode==='background';
  if(await ask(bg?`清空${TIME_NAMES[time]}背景？`:'清空目前這一格？',bg?'只清空這個時段的背景，角色和其他背景會保留。可用復原找回。':'其他畫格會保留。清空後，仍可用「復原」找回圖案。',bg?'清空背景':'清空這一格'))action(()=>drawing().pixels.fill(null));
});
$('canvasSize').addEventListener('change',async e=>{
  if(mode!=='character'){e.target.value=String(BACKGROUND_SIZE);return;}
  const size=Number(e.target.value);if(size===project.width)return;
  const smaller=size<project.width;
  if(await ask('調整全部畫格的大小？',smaller?'所有畫格一起縮小，超出新畫布的部分會被裁掉。可以用「復原」還原。':'所有畫格一起向四周擴大，圖案大小不變，保留在中央。','調整畫布'))action(()=>{resize(project,size);keyboardCursor=null;});
  else $('canvasSize').value=String(project.width);
});
function canAdd() { if(collection.projects.length>=MAX_PROJECTS){toast(`最多收藏 ${MAX_PROJECTS} 個作品。先下載備份，再刪除不需要的作品。`);return false;}return true; }
function newDialog() { if(!canAdd())return;finishStroke();stopPlayback();persist();$('galleryDialog').close();$('newDialog').showModal();$('newName').focus(); }
$('newProject').addEventListener('click',newDialog);$('galleryNew').addEventListener('click',newDialog);
$('mascotExample').addEventListener('click',()=>{
  if(!canAdd())return;
  finishStroke();stopPlayback();persist();
  const p=makeProject('小布（範例）',64,'xiaobu');
  collection.projects.push(p);selectProject(p);
  toast('已加入官方 64×64 小布範例！');
});
$('newForm').addEventListener('change',e=>{if(e.target.name==='start'&&e.target.value==='xiaobu')$('newSize').value='64';});
$('newForm').addEventListener('submit',e=>{
  e.preventDefault();if(!canAdd())return;
  const start=new FormData(e.target).get('start');
  const p=makeProject($('newName').value.trim()||(start==='xiaobu'?'小布（範例）':''),Number($('newSize').value),start==='xiaobu'?'xiaobu':start==='sprout');
  collection.projects.push(p);selectProject(p);$('newDialog').close();$('newForm').reset();toast('新夥伴準備好了，開始畫吧！');
});
function smallButton(label,icon,handler) { const b=document.createElement('button');b.className='icon-button';b.title=label;b.setAttribute('aria-label',label);const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),use=document.createElementNS(svg.namespaceURI,'use');use.setAttribute('href','#i-'+icon);svg.append(use);b.append(svg);b.addEventListener('click',handler);return b; }
function gallery() {
  $('galleryGrid').replaceChildren();
  for(const p of collection.projects) {
    const card=document.createElement('article');card.className='gallery-card'+(p===project?' current':'');
    const open=document.createElement('button');open.className='gallery-open';open.setAttribute('aria-label',`繼續畫 ${nameOf(p.name)}`);
    const image=document.createElement('canvas');renderSprite(image,p);const title=document.createElement('strong');title.textContent=nameOf(p.name);const caption=document.createElement('small');caption.textContent=`${p.width} × ${p.height} · ${p.frames.length} 格${p===project?' · 編輯中':''}`;open.append(image,title,caption);
    open.addEventListener('click',()=>{selectProject(p);$('galleryDialog').close();});
    const actions=document.createElement('div');actions.className='gallery-card-actions';const date=document.createElement('span');date.textContent=p.updatedAt.slice(0,10);const buttons=document.createElement('div');
    buttons.append(smallButton('複製作品','copy',()=>{if(!canAdd())return;const copy=importSprite(serialize(p));copy.name=nameOf(p.name+' 副本');collection.projects.push(copy);dirty=true;persist();render();gallery();toast('已複製作品');}),smallButton('刪除作品','trash',async()=>{
      if(!await ask('刪除這個作品？',`「${nameOf(p.name)}」會從此瀏覽器移除，刪除後無法復原。請先下載作品檔備份。`,'刪除作品'))return;
      collection.projects=collection.projects.filter(item=>item.id!==p.id);
      if(!collection.projects.length)collection.projects.push(makeProject());
      if(project===p)selectProject(collection.projects[0]);dirty=true;persist();render();gallery();
    }));actions.append(date,buttons);card.append(open,actions);$('galleryGrid').append(card);
  }
}
$('openGallery').addEventListener('click',()=>{finishStroke();stopPlayback();persist();gallery();$('galleryDialog').showModal();});
$('consoleSelect').addEventListener('click',()=>$('openGallery').click());$('consoleStart').addEventListener('click',newDialog);
function filename() { return nameOf(project.name).replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_'); }
function download(blob,name) { const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000); }
$('downloadProject').addEventListener('click',()=>{if(mode==='trainer'){$('saveTrainer').click();return;}finishStroke();download(new Blob([serialize(project)],{type:'application/json'}),filename()+'.tpsprite.json');toast('角色動畫、四種食物與早中晚背景都已存入作品檔。');});
$('downloadPng').addEventListener('click',()=>{
  finishStroke();const image=document.createElement('canvas');renderSprite(image,drawing(),Number($('exportScale').value));
  const bg=mode==='background',name=filename()+(mode==='food'?`-${FOOD_NAMES[foodKind]}.png`:bg?`-${TIME_NAMES[time]}背景.png`:`-第${project.activeFrame+1}格.png`);image.toBlob(blob=>{if(blob){download(blob,name);toast(bg?'已下載目前時段的背景 PNG。':'已下載目前畫格的透明背景 PNG。');}else toast('圖片匯出失敗，請再試一次。');},'image/png');
});
$('downloadSheet').addEventListener('click',()=>{finishStroke();const image=document.createElement('canvas');renderSprite(image,sheetPixels(project),Number($('exportScale').value));const name=filename()+'-逐格圖集.png';image.toBlob(blob=>{if(blob){download(blob,name);toast('全部畫格已橫向排成一張 PNG 圖集。');}else toast('圖集匯出失敗，請再試一次。');},'image/png');});
$('saveTrainer').addEventListener('click',()=>{finishStroke();download(new Blob([serializeTrainer(trainer)],{type:'application/json'}),trainerName(trainer.name).replace(/[<>:"/\\|?*]/g,'_')+'.trainer.json');toast('訓練家身分已保存；換電腦時開啟此檔即可。');});
$('trainerExample').addEventListener('click',async()=>{finishStroke();if(await ask('載入正面範例？','會替換訓練家造型，名字和其他作品保持原樣。可用「復原」找回。','載入範例'))action(()=>{trainer.pixels=makeTrainer().pixels;});});
$('openTrainer').addEventListener('click',()=>$('trainerFile').click());
$('trainerFile').addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;try{if(file.size>32768)throw Error('訓練家檔太大。');const next=readTrainer(await file.text());if(!await ask('開啟這位訓練家？','會替換目前訓練家，寶可夢與背景保持原樣。請先保存原本的訓練家檔。','開啟訓練家'))return;selectMode('trainer');action(()=>{trainer.frames=[next.pixels.slice()];trainer.name=next.name;});$('nameInput').value=trainer.name;persist();toast('訓練家準備好了！');}catch(error){toast(error.message);}finally{e.target.value='';}});
$('importProject').addEventListener('click',()=>{if(mode==='trainer'){$('trainerFile').click();return;}if(canAdd())$('importFile').click();});
$('importFile').addEventListener('change',async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try { if(file.size>524288)throw new Error('作品檔太大，請選擇小於 512 KB 的檔案。');const p=importSprite(await file.text());if(!canAdd())return;collection.projects.push(p);selectProject(p);toast('作品已開啟，可以接著畫了！'); }
  catch(error){toast(error.message||'無法開啟這個作品檔。');}finally{e.target.value='';}
});
document.addEventListener('keydown',e=>{
  if(arcadeOpen)return;
  if(document.querySelector('dialog[open]')||/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName))return;
  const key=e.key.toLowerCase();
  if((e.ctrlKey||e.metaKey)&&key==='z'){e.preventDefault();e.shiftKey?redo():undo();return;}
  if((e.ctrlKey||e.metaKey)&&key==='y'){e.preventDefault();redo();return;}
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const keys={b:'pencil',e:'eraser',f:'fill',i:'picker'};if(keys[key]){e.preventDefault();selectTool(keys[key]);return;}
  if(document.activeElement!==canvas)return;
  const moves={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
  if(moves[e.key]){e.preventDefault();keyboardCursor ||= [0,0];keyboardCursor=keyboardCursor.map((v,i)=>Math.max(0,Math.min(drawing().width-1,v+moves[e.key][i])));render();}
  if(e.key===' '||e.key==='Enter'){e.preventDefault();keyboardCursor ||= [0,0];if(tool==='picker')selectColor(drawing().pixels[keyboardCursor[1]*drawing().width+keyboardCursor[0]]);else action(()=>applyAt(keyboardCursor));}
});
window.addEventListener('pagehide',()=>{finishStroke();stopPlayback();persist();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){finishStroke();stopPlayback();persist();}});
window.addEventListener('beforeunload',e=>{finishStroke();if(dirty&&!persist()){e.preventDefault();e.returnValue='';}});
$('foodKind').addEventListener('change',e=>{finishStroke();foodKind=Number(e.target.value);history=histories[historyKey()] ||= new History();render();});
$('resetFood').addEventListener('click',async()=>{if(await ask('載入這種食物的範例？','只會替換目前這格食物，可以復原。','載入範例'))action(()=>drawing().pixels=makeFoods()[foodKind]);});
$('companionBase').addEventListener('change',e=>{project.companionBase=Number(e.target.value);changed();refreshDevice();syncElementUI();});
$('downloadPoster')?.addEventListener('click',()=>{
  finishStroke();
  const card=drawPosterCard(project,trainer,project.companionBase??133,homeBgMode);
  card.toBlob(blob=>{
    if(blob){download(blob,filename()+'-BlockPoke海報卡.png');toast('訓練家紀念海報卡 PNG 已下載！');}
    else toast('海報卡產生失敗，請再試一次。');
  },'image/png');
});

// ---- ✨ 1. 魔法動畫師 (1-click 4-frame auto-animation with full Undo support!) ----
const MAGIC_NAMES={bounce:'彈跳',wiggle:'轉身',float:'飄浮',sparkle:'閃耀'};
for(const btn of all('#magicAnimBar [data-magic]')){
  btn.addEventListener('click',()=>{
    if(mode!=='character')return;
    finishStroke();stopPlayback();
    const generated=magicAnimateFrames(project.frames[0],project.width,project.height,btn.dataset.magic);
    if(!generated){toast('先在第 1 格畫上你的夥伴，再點魔法動畫師喔！');return;}
    action(()=>{
      project.frames=generated;
      project.activeFrame=0;
      if(project.fps<6)project.fps=6;
    });
    toast(`✨ 已施展「${MAGIC_NAMES[btn.dataset.magic]||'魔法'}」生成 4 格流暢動畫！按復原可還原。`);
    if(!player.running)togglePlayback();
  });
}

// ---- 🎵 2. 8-Bit 專屬出場神曲作曲機 ----
let jingleState=loadJingle(project.id),jingleTimer=null,jingleStep=-1;
function stopJingle(){
  clearInterval(jingleTimer);jingleTimer=null;jingleStep=-1;
  if($('jinglePlayBtn'))$('jinglePlayBtn').textContent='▶ 播放神曲';
  all('#jingleGrid .jingle-cell').forEach(c=>c.classList.remove('playing-col'));
}
function renderJingleUI(){
  const grid=$('jingleGrid');if(!grid)return;
  jingleState=loadJingle(project.id);
  if($('jingleBpm'))$('jingleBpm').value=String(jingleState.bpm||160);
  const presets=$('jinglePresets');
  if(presets&&!presets.children.length){
    for(const [k,pr] of Object.entries(JINGLE_PRESETS)){
      const b=document.createElement('button');b.type='button';b.className='button compact';b.textContent=pr.name;
      b.addEventListener('click',()=>{
        jingleState={bpm:pr.bpm,steps:pr.steps.slice()};
        saveJingle(project.id,jingleState);renderJingleUI();startJinglePlay();
      });
      presets.append(b);
    }
  }
  grid.replaceChildren();
  JINGLE_NOTES.forEach((note,row)=>{
    const lbl=document.createElement('span');lbl.className='jingle-note-label';lbl.textContent=note.name;grid.append(lbl);
    for(let col=0;col<8;col++){
      const cell=document.createElement('button');cell.type='button';cell.className='jingle-cell';
      cell.dataset.row=row;cell.dataset.col=col;cell.setAttribute('aria-label',`第 ${col+1} 拍 ${note.name}`);
      const active=jingleState.steps[col]===row;
      if(active){cell.classList.add('on');cell.style.background=note.color;}
      cell.addEventListener('click',()=>{
        jingleState.steps[col]=jingleState.steps[col]===row?-1:row;
        saveJingle(project.id,jingleState);
        if(jingleState.steps[col]===row)playChiptuneNote(row,0.16);
        renderJingleUI();
      });
      grid.append(cell);
    }
  });
}
function startJinglePlay(){
  stopJingle();
  if($('jinglePlayBtn'))$('jinglePlayBtn').textContent='⏹ 停止播放';
  const stepMs=Math.max(90,Math.round(60000/(jingleState.bpm||160)/2));
  const tick=()=>{
    jingleStep=(jingleStep+1)%8;
    all('#jingleGrid .jingle-cell').forEach(c=>c.classList.toggle('playing-col',Number(c.dataset.col)===jingleStep));
    const r=jingleState.steps[jingleStep];
    if(r>=0)playChiptuneNote(r,stepMs/1000*0.92);
  };
  tick();
  jingleTimer=setInterval(tick,stepMs);
}
$('openJingle')?.addEventListener('click',()=>{stopPlayback();renderJingleUI();$('jingleDialog')?.showModal();});
$('jingleDialog')?.addEventListener('close',stopJingle);
$('jinglePlayBtn')?.addEventListener('click',()=>{if(jingleTimer)stopJingle();else startJinglePlay();});
$('jingleBpm')?.addEventListener('change',e=>{jingleState.bpm=Number(e.target.value)||160;saveJingle(project.id,jingleState);if(jingleTimer)startJinglePlay();});
$('jingleClearBtn')?.addEventListener('click',()=>{stopJingle();jingleState.steps=Array(8).fill(-1);saveJingle(project.id,jingleState);renderJingleUI();toast('已清空音符，點格子重新編曲吧！');});

// ---- 🏷️ 3. 原創遊戲卡匣封面貼紙機 ----
$('arcade-cover')?.addEventListener('click',()=>{
  const shelfActive=document.querySelector('#arcade-shelf button[aria-pressed="true"]')?.textContent?.trim();
  const title=shelfActive||`${nameOf(project.name)}大冒險`;
  const cover=drawCartridgeCover({
    title,
    gameCanvas:$('arcade-game'),
    heroPixels:project.frames[0],
    heroSize:project.width,
    trainer
  });
  cover.toBlob(blob=>{
    if(blob){download(blob,`${title.replace(/[<>:"/\\|?*]/g,'_')}-BlockPoke卡匣封面.png`);toast('🏷️ 原創遊戲卡匣封面貼紙 PNG 已下載！');}
    else toast('封面貼紙產生失敗，請再試一次。');
  },'image/png');
});

// ---- 🏫 4. 營隊全班圖鑑大合照產生器 ----
let extraClassEntries=[];
const classXiaobuImg=typeof Image!=='undefined'?Object.assign(new Image(),{src:'./assets/xiaobu-front.png'}):null;
function classPosterEntries(){
  const local=collection.projects.map(p=>({name:p.name,width:p.width,frames:p.frames,companionBase:p.companionBase??133,author:trainer.name}));
  return extraClassEntries.length?[...extraClassEntries]:local;
}
function renderClassPoster(){
  const canvasOut=$('classPosterCanvas');if(!canvasOut)return;
  const list=classPosterEntries();
  const title=$('classPosterName')?.value?.trim()||'布拉克星球 2026・小小訓練家全班圖鑑';
  const rendered=drawClassPokedexPoster(list,{title,xiaobuImg:classXiaobuImg});
  canvasOut.width=rendered.width;canvasOut.height=rendered.height;
  canvasOut.getContext('2d').drawImage(rendered,0,0);
  if($('classPosterStatus'))$('classPosterStatus').textContent=extraClassEntries.length
    ?`已匯入 ${list.length} 份學生作品檔，共 ${list.length} 隻原創夥伴！`
    :`目前使用本機「我的作品」共 ${list.length} 隻夥伴（也可按左方匯入全班 .json 作品檔）`;
}
$('openClassPoster')?.addEventListener('click',()=>{
  $('galleryDialog')?.close();
  renderClassPoster();
  $('classPosterDialog')?.showModal();
});
$('classPosterName')?.addEventListener('input',renderClassPoster);
$('classImportFiles')?.addEventListener('click',()=>$('classFileInput')?.click());
$('classResetLocal')?.addEventListener('click',()=>{extraClassEntries=[];renderClassPoster();toast('已切回使用本機作品');});
$('classFileInput')?.addEventListener('change',async e=>{
  const files=[...(e.target.files||[])];if(!files.length)return;
  let added=0;
  for(const f of files){
    try{
      const parsed=importSprite(await f.text());
      extraClassEntries.push({name:parsed.name,width:parsed.width,frames:parsed.frames,companionBase:parsed.companionBase??133,author:f.name.replace(/\.(tpsprite\.json|json)$/i,'').slice(0,12)});
      added++;
    }catch{}
  }
  e.target.value='';
  if(added){renderClassPoster();toast(`🏫 成功匯入 ${added} 份學生作品！`);}
  else toast('沒有讀到有效的 .tpsprite.json 作品檔。');
});
$('classDownloadBtn')?.addEventListener('click',()=>{
  const canvasOut=$('classPosterCanvas');if(!canvasOut)return;
  canvasOut.toBlob(blob=>{
    if(blob){download(blob,'布拉克星球-全班寶可夢圖鑑大合照.png');toast('🏫 全班寶可夢圖鑑大合照 PNG 已下載！');}
    else toast('大合照產生失敗，請再試一次。');
  },'image/png');
});
$('nameInput').value=mode==='trainer'?trainer.name:project.name;selectColor(color);syncElementUI();render();
mountDevicePanel({getArtwork:()=>{finishStroke();refreshDevice();return deviceBytes?.slice();},download,toast});
if(storageError){saveStatus('未能讀取舊作品，請先下載備份',true);toast('瀏覽器儲存無法讀取。新作品仍可下載；原有資料會先保留。');}
else{if(!dirty)saveStatus('已儲存在此瀏覽器');else persist();}
for(const [id,command] of [['openGallery','works'],['newProject','new'],['openTransfer','save']]){
  $(id).addEventListener('click',event=>{
    if(!arcadeOpen)return;
    event.stopImmediatePropagation();
    const run=$('arcadePanel').contentWindow.arcadeCommand;
    if(run)run(command);else toast('遊戲程式設計載入中，請稍候。');
  },true);
}
window.getArcadeGallery=()=>collection.projects.map(p=>({
  name:p.name,size:p.width,frames:p.frames,fps:p.fps,backgrounds:p.backgrounds
}));
window.getArcadeCompanion=()=>({
  name:project.name,size:project.width,fps:project.fps,frames:project.frames.map(frame=>frame.slice()),background:project.backgrounds.day.slice()
});
const linkedMode = new URLSearchParams(window.location.search).get('mode');
if (linkedMode) selectMode(linkedMode);
