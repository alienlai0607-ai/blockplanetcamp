import {makeFoods,validateFoods} from './food.js?v=1';
import {xiaobu} from './mascot.js?v=20261222-xiaobu32v2';
export const SIZES = [16, 32, 64];
export const STAT_KEYS = ['hp', 'atk', 'def', 'spd'];
export const STAT_LABELS = {hp: '體力', atk: '攻擊', def: '防禦', spd: '速度'};
export const STAT_MIN = 1;
export const STAT_MAX = 5;
export const STAT_BUDGET = 12;
export const DEFAULT_STATS = Object.freeze({hp: 3, atk: 3, def: 3, spd: 3});
export function validateStats(raw) {
  if (raw === undefined || raw === null) return {...DEFAULT_STATS};
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('基礎能力格式不正確。');
  const out = {};
  let total = 0;
  for (const k of STAT_KEYS) {
    const v = raw[k];
    if (!Number.isInteger(v) || v < STAT_MIN || v > STAT_MAX) throw new Error(`基礎能力每項須為 ${STAT_MIN}～${STAT_MAX}。`);
    out[k] = v;
    total += v;
  }
  if (total > STAT_BUDGET) throw new Error(`基礎能力總點數不可超過 ${STAT_BUDGET} 點。`);
  return out;
}
export const PALETTE = ['#214d40','#ffffff','#fff1c9','#c7d7e5','#ff8fbc','#f24c64','#ff9a45','#ffda4b','#a9dc66','#48bd8d','#258b91','#69d9dc','#58b5f2','#6975d8','#b694ee','#a87955'];
export const STORAGE_KEY = 'teampoke.trainer.v1';
export const MAX_PROJECTS = 40;
export const MAX_FRAMES = 4;
export const DEFAULT_FPS = 4;
export const BACKGROUND_SIZE = 64;
export const TIMES = ['morning','day','night'];
export const TIME_NAMES = {morning:'早晨',day:'白天',night:'夜晚'};
// Fixed-size backgrounds are independent of the character's canvas and animation.
export function backgroundLayer(project,time) {
  if(!TIMES.includes(time))throw new Error('不支援的背景時段');
  return {width:BACKGROUND_SIZE,height:BACKGROUND_SIZE,activeFrame:0,fps:DEFAULT_FPS,
    get frames(){return [project.backgrounds[time]];},
    set frames(value){project.backgrounds[time]=value[0];},
    get pixels(){return project.backgrounds[time];},
    set pixels(value){project.backgrounds[time]=value;}
  };
}
export function makeBackgrounds() { return Object.fromEntries(TIMES.map(time=>[time,backgroundTemplate(time)])); }
// Original editable pixel scenery, created locally without external image assets.
export function backgroundTemplate(time) {
  if(!TIMES.includes(time))throw new Error('不支援的背景時段');
  const colors={
    morning:['#f3c3a4','#f8ddaf','#b6c68a','#8caa72','#6e9367','#fff0bf'],
    day:['#83b5df','#b7dbdf','#bdd584','#82ad70','#527d56','#fff4bf'],
    night:['#263449','#354a63','#577263','#3c544d','#28443e','#f4dfa1']
  }[time];
  const [sky,horizon,grass,shade,tree,light]=colors;
  const p={width:64,height:64,pixels:Array(4096).fill(sky)};
  const rect=(x,y,w,h,c)=>{for(let row=y;row<y+h;row++)for(let col=x;col<x+w;col++)paint(p,col,row,c);};
  rect(0,26,64,13,horizon);rect(0,39,64,25,grass);rect(0,39,64,2,shade);
  if(time==='night') {
    rect(45,8,7,7,light);rect(48,7,5,6,sky);
    for(const [x,y] of [[7,8],[21,5],[33,13],[57,21],[13,23],[39,4]])rect(x,y,1,1,light);
  } else {
    rect(46,10,7,7,light);rect(45,12,9,3,light);
    for(const [x,y] of [[7,13],[29,21]]){rect(x,y,12,3,'#fff0df');rect(x+3,y-2,6,2,'#fff0df');}
  }
  for(const [x,y] of [[3,29],[52,32]]) {
    rect(x+4,y+7,2,8,tree);rect(x+2,y,6,2,tree);rect(x,y+2,10,7,tree);
    rect(x+2,y+1,5,2,shade);
  }
  for(const [x,y] of [[7,48],[51,47],[13,58],[44,57],[29,61]]){rect(x,y,3,1,shade);rect(x+1,y-1,1,1,shade);}
  return p.pixels;
}
export function withFrames(p) {
  Object.defineProperty(p, 'pixels', {configurable:true, get(){return this.frames[this.activeFrame];}, set(value){this.frames[this.activeFrame]=value;}});
  return p;
}
export function nameOf(value) { return [...String(value ?? '').trim()].slice(0, 24).join('') || '未命名夥伴'; }
export function validColor(value) { return value === null || (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)); }
export function makeProject(name = '未命名夥伴', size = 32, sample = false) {
  if (!SIZES.includes(size)) throw new Error('畫布大小不支援');
  const now = new Date().toISOString();
  return withFrames({foods:makeFoods(),companionBase:133,stats:{...DEFAULT_STATS},id: crypto.randomUUID(), name: nameOf(name), width:size, height:size, frames:[sample==='xiaobu' ? xiaobu(size) : sample ? sprout(size) : Array(size*size).fill(null)], activeFrame:0, fps:DEFAULT_FPS, backgroundSize:BACKGROUND_SIZE, backgrounds:makeBackgrounds(), createdAt:now, updatedAt:now});
}
export function validateSprite(raw) {
  if (!raw || raw.format !== 'teampoke-sprite' || ![1,2,3].includes(raw.version)) throw new Error('這不是支援的作品檔，請選擇從本工具儲存的 JSON 檔。');
  const frames=raw.version===1?[raw.pixels]:raw.frames;
  if (!SIZES.includes(raw.width) || raw.height !== raw.width || !Array.isArray(frames) || frames.length<1 || frames.length>MAX_FRAMES || !frames.every(px=>Array.isArray(px) && px.length===raw.width*raw.height && px.every(validColor))) throw new Error('作品的畫布或畫格資料不完整。');
  const fps=raw.version===1?DEFAULT_FPS:raw.fps;
  if(!Number.isInteger(fps)||fps<1||fps>12)throw new Error('動畫速度必須是每秒 1～12 格。');
  if (typeof raw.name !== 'string') throw new Error('作品缺少名字。');
  let backgrounds;
  if(raw.version<3)backgrounds=makeBackgrounds();
  else {
    if(raw.backgroundSize!==BACKGROUND_SIZE || !raw.backgrounds || !TIMES.every(time=>Array.isArray(raw.backgrounds[time]) && raw.backgrounds[time].length===BACKGROUND_SIZE**2 && raw.backgrounds[time].every(validColor)))throw new Error('早晨、白天或夜晚的背景資料不完整。');
    backgrounds=Object.fromEntries(TIMES.map(time=>[time,raw.backgrounds[time].map(c=>c?.toLowerCase()??null)]));
  }
  const companionBase=raw.companionBase??133;if(!Number.isInteger(companionBase)||companionBase<1||companionBase>151)throw Error("夥伴屬性不正確。");
  const stats=validateStats(raw.stats);
  return {foods:validateFoods(raw.foods),companionBase,stats,name:nameOf(raw.name), width:raw.width, height:raw.height, frames:frames.map(px=>px.map(c=>c?.toLowerCase()??null)), activeFrame:0, fps, backgroundSize:BACKGROUND_SIZE, backgrounds};
}
export function serialize(project) {
  return JSON.stringify({format:'teampoke-sprite',version:3,foods:project.foods,companionBase:project.companionBase??133,stats:validateStats(project.stats),name:nameOf(project.name),width:project.width,height:project.height,frames:project.frames,fps:project.fps,backgroundSize:BACKGROUND_SIZE,backgrounds:project.backgrounds});
}
export function importSprite(text) {
  if (text.length > 524288) throw new Error('作品檔太大，請選擇小於 512 KB 的檔案。');
  let raw;
  try { raw = JSON.parse(text); } catch { throw new Error('無法讀取這個作品檔，請確認檔案完整。'); }
  const sprite = validateSprite(raw);
  return withFrames({...makeProject(sprite.name, sprite.width), ...sprite});
}
export function readCollection(text) {
  const raw = JSON.parse(text);
  if (!raw || ![1,2,3].includes(raw.version) || !Array.isArray(raw.projects) || raw.projects.length < 1 || raw.projects.length > MAX_PROJECTS) throw new Error('作品收藏格式不正確');
  const ids = new Set();
  const projects = raw.projects.map(p => {
    const sprite = validateSprite({...p,format:'teampoke-sprite',version:raw.version});
    if (typeof p.id !== 'string' || !p.id || p.id.length>100 || ids.has(p.id)) throw new Error('作品編號不正確');
    ids.add(p.id);
    const activeFrame=raw.version>=2?p.activeFrame:0;
    if(!Number.isInteger(activeFrame)||activeFrame<0||activeFrame>=sprite.frames.length)throw new Error('目前畫格不正確');
    return withFrames({...sprite, activeFrame, id:p.id, createdAt:typeof p.createdAt==='string'?p.createdAt:'', updatedAt:typeof p.updatedAt==='string'?p.updatedAt:''});
  });
  return {version:3,activeId:ids.has(raw.activeId)?raw.activeId:projects[0].id,projects};
}
export function snapshot(p) { return {width:p.width,height:p.height,frames:p.frames.map(px=>px.slice()),activeFrame:p.activeFrame,fps:p.fps}; }
function same(a,b) { return a.width===b.width && a.height===b.height && a.fps===b.fps && a.activeFrame===b.activeFrame && a.frames.length===b.frames.length && a.frames.every((px,f)=>px.every((v,i)=>v===b.frames[f][i])); }
export function addFrame(p,duplicate=true) {
  if(p.frames.length>=MAX_FRAMES)throw new Error('第一版最多 4 格動畫。');
  p.frames.splice(p.activeFrame+1,0,duplicate?p.pixels.slice():Array(p.width*p.height).fill(null));p.activeFrame++;
}
export function deleteFrame(p) { if(p.frames.length<=1)throw new Error('至少保留一格畫面。');p.frames.splice(p.activeFrame,1);p.activeFrame=Math.min(p.activeFrame,p.frames.length-1); }
export function moveFrame(p,delta) { const next=p.activeFrame+delta;if(!Number.isInteger(next)||next<0||next>=p.frames.length)return false;[p.frames[p.activeFrame],p.frames[next]]=[p.frames[next],p.frames[p.activeFrame]];p.activeFrame=next;return true; }
export function previousPixels(p) { return p.activeFrame>0?p.frames[p.activeFrame-1]:null; }
export function frameAt(p,elapsedMs) { return Math.floor(Math.max(0,elapsedMs)*p.fps/1000)%p.frames.length; }
export function sheetPixels(p) {
  const width=p.width*p.frames.length,pixels=Array(width*p.height).fill(null);
  p.frames.forEach((frame,f)=>frame.forEach((v,i)=>{pixels[Math.floor(i/p.width)*width+f*p.width+i%p.width]=v;}));
  return {width,height:p.height,pixels};
}
export class History {
  constructor(limit=100) { this.limit=limit; this.past=[];this.future=[];this.before=null; }
  begin(p) { if (!this.before) this.before=snapshot(p); }
  commit(p) { const before=this.before;this.before=null;if (!before || same(before,p)) return false;this.past.push({before,after:snapshot(p)});if(this.past.length>this.limit)this.past.shift();this.future=[];return true; }
  undo(p) { if (!this.past.length)return false;const entry=this.past.pop();this.future.push(entry);Object.assign(p,snapshot(entry.before));return true; }
  redo(p) { if (!this.future.length)return false;const entry=this.future.pop();this.past.push(entry);Object.assign(p,snapshot(entry.after));return true; }
}
export function paint(p,x,y,color,brush=1,mirror=false) {
  const start=-Math.floor((brush-1)/2);
  for(let oy=start;oy<start+brush;oy++)for(let ox=start;ox<start+brush;ox++) {
    const px=x+ox,py=y+oy;
    if(px<0||py<0||px>=p.width||py>=p.height)continue;
    p.pixels[py*p.width+px]=color;
    if(mirror)p.pixels[py*p.width+(p.width-1-px)]=color;
  }
}
export function stroke(p,from,to,color,brush=1,mirror=false) {
  let [x,y]=from;const [tx,ty]=to,dx=Math.abs(tx-x),dy=-Math.abs(ty-y),sx=x<tx?1:-1,sy=y<ty?1:-1;let error=dx+dy;
  while(true) { paint(p,x,y,color,brush,mirror);if(x===tx&&y===ty)break;const e=2*error;if(e>=dy){error+=dy;x+=sx;}if(e<=dx){error+=dx;y+=sy;} }
}
export function fill(p,x,y,color,mirror=false) {
  const seeds=mirror?[[x,y],[p.width-1-x,y]]:[[x,y]];
  for(const [sx,sy] of seeds) {
    if(sx<0||sy<0||sx>=p.width||sy>=p.height)continue;
    const target=p.pixels[sy*p.width+sx];if(target===color)continue;
    const queue=[[sx,sy]];p.pixels[sy*p.width+sx]=color;
    for(let i=0;i<queue.length;i++){
      const [cx,cy]=queue[i];
      for(const [nx,ny] of [[cx+1,cy],[cx-1,cy],[cx,cy+1],[cx,cy-1]]) {
        if(nx<0||ny<0||nx>=p.width||ny>=p.height)continue;
        const idx=ny*p.width+nx;if(p.pixels[idx]===target){p.pixels[idx]=color;queue.push([nx,ny]);}
      }
    }
  }
}
export function resize(p,size) {
  if(!SIZES.includes(size))throw new Error('畫布大小不支援');
  const offset=Math.floor((size-p.width)/2);
  p.frames=p.frames.map(frame=>{
    const pixels=Array(size*size).fill(null);
    for(let y=0;y<p.height;y++)for(let x=0;x<p.width;x++) {
      const nx=x+offset,ny=y+offset;
      if(nx>=0&&ny>=0&&nx<size&&ny<size)pixels[ny*size+nx]=frame[y*p.width+x];
    }
    return pixels;
  });
  p.width=size;p.height=size;
}
// An original practice character; no external character images or network needed.
export function sprout(size=32) {
  const p={width:32,height:32,pixels:Array(1024).fill(null)};
  const rect=(x,y,w,h,c)=>{for(let py=y;py<y+h;py++)for(let px=x;px<x+w;px++)paint(p,px,py,c);};
  const ellipse=(cx,cy,rx,ry,c)=>{for(let y=0;y<32;y++)for(let x=0;x<32;x++)if(((x-cx)/rx)**2+((y-cy)/ry)**2<=1)paint(p,x,y,c);};
  const outline='#214d40',leaf='#62a878',light='#bdd584';
  ellipse(11,7,5,3,outline);ellipse(11,6,4,2,leaf);ellipse(20,5,4,3,outline);ellipse(20,5,3,2,light);rect(15,6,2,5,outline);
  ellipse(16,19,10,10,outline);ellipse(16,18,9,9,leaf);ellipse(12,15,5,4,light);
  rect(4,18,3,6,outline);rect(5,18,2,4,leaf);rect(25,18,3,6,outline);rect(25,18,2,4,leaf);
  ellipse(16,23,6,4,'#f5e9c9');rect(9,27,5,3,outline);rect(19,27,5,3,outline);
  rect(11,15,2,3,outline);rect(20,15,2,3,outline);rect(11,15,1,1,'#ffffff');rect(20,15,1,1,'#ffffff');
  rect(9,19,3,1,'#f393aa');rect(21,19,3,1,'#f393aa');rect(15,19,3,1,outline);rect(13,22,7,2,'#f39850');rect(18,24,2,3,'#f39850');
  if(size===32)return p.pixels;
  return Array.from({length:size*size},(_,i)=>p.pixels[Math.floor(Math.floor(i/size)*32/size)*32+Math.floor((i%size)*32/size)]);
}

export const WORLD_PRESETS={
  coral:'🐠 珊瑚海底',
  volcano:'🌋 火山熔岩',
  starcastle:'✨ 星空城堡',
  candy:'🍬 糖果樂園'
};
export function worldPreset(kind){
  const p={width:64,height:64,pixels:Array(4096).fill(null)};
  const rect=(x,y,w,h,c)=>{for(let py=y;py<y+h;py++)for(let px=x;px<x+w;px++)paint(p,px,py,c);};
  const circ=(cx,cy,r,c)=>{for(let y=0;y<64;y++)for(let x=0;x<64;x++)if((x-cx)**2+(y-cy)**2<=r*r)paint(p,x,y,c);};
  if(kind==='coral'){
    rect(0,0,64,14,'#38b6d9');rect(0,14,64,16,'#2399c4');rect(0,30,64,18,'#1877a6');rect(0,48,64,16,'#ebd197');
    for(let i=0;i<5;i++)rect(8+i*12,0,4,26+i%2*6,'#7ce3f5');
    for(const [x,y] of [[12,18],[28,12],[48,22],[54,34],[18,32]]){circ(x,y,2,'#d9fbff');paint(p,x-1,y-1,'#ffffff');}
    rect(6,38,4,12,'#ff6b8b');rect(10,41,3,9,'#ff6b8b');rect(4,43,3,7,'#ff8fab');
    rect(48,36,4,14,'#ff9457');rect(52,40,4,10,'#ff9457');rect(44,42,4,8,'#ffb870');
    for(const x of [22,36]){rect(x,40,2,10,'#37b26c');rect(x+2,43,2,7,'#57d68d');}
    rect(26,24,7,4,'#ffd43b');rect(24,25,2,2,'#ff9f1c');paint(p,31,25,'#17284a');
    return p.pixels;
  }
  if(kind==='volcano'){
    rect(0,0,64,16,'#3b1c47');rect(0,16,64,16,'#782442');rect(0,32,64,16,'#b83b36');rect(0,48,64,16,'#3d2b2e');
    for(let y=0;y<32;y++)rect(22-Math.floor(y*0.6),20+y,20+Math.floor(y*1.2),1,'#4d383c');
    rect(26,18,12,4,'#ff6b2b');rect(29,22,6,28,'#ff5722');rect(31,22,2,28,'#ffd43b');
    rect(22,50,20,10,'#ff6b2b');rect(26,52,12,6,'#ffd43b');
    for(const [x,y] of [[24,12],[34,8],[40,14],[18,16],[44,20]])paint(p,x,y,'#ffe066');
    return p.pixels;
  }
  if(kind==='starcastle'){
    rect(0,0,64,18,'#131c3d');rect(0,18,64,18,'#1e2c5c');rect(0,36,64,14,'#344785');rect(0,50,64,14,'#253559');
    circ(48,14,6,'#fff3b0');circ(51,12,5,'#131c3d');
    for(const [x,y] of [[8,10],[18,6],[28,14],[38,8],[14,22],[56,24],[24,26],[42,22]])paint(p,x,y,'#fff3b0');
    rect(20,30,24,20,'#5b6aa3');rect(18,22,6,28,'#6f80bf');rect(40,22,6,28,'#6f80bf');rect(29,18,6,32,'#8597db');
    rect(19,18,4,4,'#f06595');rect(41,18,4,4,'#f06595');rect(30,13,4,5,'#ffd43b');
    rect(29,40,6,10,'#ffd43b');rect(21,34,3,4,'#fff3b0');rect(41,34,3,4,'#fff3b0');
    return p.pixels;
  }
  // candy
  rect(0,0,64,18,'#ffd6e7');rect(0,18,64,18,'#ffe8f2');rect(0,36,64,14,'#c2f0fc');rect(0,50,64,14,'#ffcf99');
  for(const [x,y] of [[14,14],[46,16]]){circ(x,y,5,'#ffffff');circ(x+5,y,4,'#ffffff');circ(x-4,y+1,4,'#ffffff');}
  for(const [x,col] of [[12,'#ff6b8b'],[50,'#74c0fc']]){rect(x,34,2,16,'#ffffff');circ(x+1,31,6,col);circ(x+1,31,3,'#fff5f8');}
  circ(32,54,14,'#a9e34b');circ(14,56,10,'#ffc078');circ(50,56,10,'#ffa8c5');
  for(const [x,y,c] of [[24,48,'#ff6b8b'],[32,46,'#ffd43b'],[40,49,'#74c0fc'],[28,53,'#ffffff']])rect(x,y,2,2,c);
  return p.pixels;
}
