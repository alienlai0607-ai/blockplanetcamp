import {FOOD_BYTES,encodeFoods,decodeFoods} from './food.js?v=1';
import {trainerName,nameBitmap,PROFILE_BYTES,encodeProfile,decodeProfile} from './trainer.js?v=2';
import {validateSprite,serialize,TIMES} from './model.js?v=4';

// The same integer geometry and RGB565 conversion are used by device/trainer_assets.h.
export const DEVICE={id:1,name:'BlockPoke 1.75G',width:466,height:466,maxBytes:65536,maxFps:8,backgroundSize:64};
export const HEADER_BYTES=144;
export const FALLBACK={morning:'#f3c3a4',day:'#83b5df',night:'#263449'};
export const COMPANION_PROTOTYPES=[
  {id:1,name:'草',type:'草屬性',emoji:'🌱',color:'#2f9653',bg:'#e8f8ee',world:'翠綠微風森林',moves:'藤鞭 · 飛葉快刀'},
  {id:4,name:'火',type:'火屬性',emoji:'🔥',color:'#d94f2b',bg:'#fff0eb',world:'熾熱火山熔岩',moves:'火花 · 噴射火焰'},
  {id:7,name:'水',type:'水屬性',emoji:'💧',color:'#247bc4',bg:'#ebf5ff',world:'夢幻珊瑚海底',moves:'水槍 · 泡沫光線'},
  {id:25,name:'電',type:'電屬性',emoji:'⚡',color:'#b88400',bg:'#fef7dc',world:'雷光高原基地',moves:'電擊 · 十萬伏特'},
  {id:133,name:'一般',type:'一般屬性',emoji:'⭐',color:'#7c5c3e',bg:'#f7f1e8',world:'星願小屋草地',moves:'衝撞 · 電光一閃'},
  {id:147,name:'龍',type:'龍屬性',emoji:'🐉',color:'#6449b8',bg:'#f2eeff',world:'極光星隕秘境',moves:'龍之怒 · 龍捲風'}
];
export const SCENES={
  exploration:{name:'IMU 計步探索',ground:306,limit:168,regions:[[142,16,182,30],[108,82,250,34],[98,364,270,54]]},
  home:{name:'木屋首頁（全螢幕）',ground:298,limit:134,regions:[[142,16,182,28],[88,42,290,60],[90,334,286,94]]},
  homeWindow:{name:'木屋首頁（窗景融合）',ground:298,limit:134,window:[144,96,177,154],regions:[[142,16,182,28],[88,42,290,60],[90,334,286,94]]}
};
export function timeAtHour(hour){return hour>=5&&hour<10?'morning':hour>=10&&hour<18?'day':'night';}
export function rgb565(color){const n=parseInt(color.slice(1),16);return ((n>>>19)<<11)|(((n>>>10)&63)<<5)|((n>>>3)&31);}
export function color565(value){const r=(value>>>11)&31,g=(value>>>5)&63,b=value&31;return '#'+[(r<<3)|(r>>>2),(g<<2)|(g>>>4),(b<<3)|(b>>>2)].map(v=>v.toString(16).padStart(2,'0')).join('');}
export function crc32(bytes){let crc=0xffffffff;for(let i=0;i<bytes.length;i++){crc^=i>=12&&i<16?0:bytes[i];for(let n=0;n<8;n++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;}
function wordsBytes(words){const bytes=new Uint8Array(words.length*2),view=new DataView(bytes.buffer);words.forEach((v,i)=>view.setUint16(i*2,v,true));return bytes;}
function encodeWords(words){
  const runs=[];for(let i=0;i<words.length;){let end=i+1;while(end<words.length&&words[end]===words[i])end++;runs.push(end-i,words[i]);i=end;}
  return runs.length<words.length?{encoding:1,bytes:wordsBytes(runs)}:{encoding:0,bytes:wordsBytes(words)};
}
export function encodeDevice(project,trainer=null,options=null){
  const p=validateSprite(JSON.parse(serialize(project))),sections=[];
  p.frames.forEach((pixels,index)=>{
    const mask=new Uint8Array(Math.ceil(pixels.length/8));pixels.forEach((c,i)=>{if(c!==null)mask[i>>>3]|=1<<(i&7);});
    sections.push({kind:0,index,...encodeWords(pixels.map(c=>c===null?0:rgb565(c))),mask});
  });
  TIMES.forEach((time,index)=>sections.push({kind:index+1,index:0,...encodeWords(p.backgrounds[time].map(c=>rgb565(c||FALLBACK[time]))),mask:new Uint8Array()}));
  const custom=!!options;if(custom&&!trainer)throw Error("請先建立訓練家。");
  const header=custom?192:trainer?160:HEADER_BYTES;
  if(trainer)sections.push({kind:4,index:0,encoding:0,bytes:encodeProfile(trainer),mask:new Uint8Array()});
  if(custom){
    if(p.frames.every(frame=>frame.every(c=>c===null)))throw Error('先畫出你的夥伴，再傳進遊戲機。');
    const meta=new Uint8Array(256),name=trainerName(p.name),encoded=new TextEncoder().encode(name);
    const base=options.companionBase??133;if(!Number.isInteger(base)||base<1||base>151)throw Error('夥伴原型不正確。');
    meta.set([84,80,67,49,1,0,base,0,encoded.length]);meta.set(encoded,16);meta.set(nameBitmap(name),64);
    sections.push({kind:5,index:0,encoding:0,bytes:meta,mask:new Uint8Array()});
    sections.push({kind:6,index:0,encoding:0,bytes:encodeFoods(p.foods),mask:new Uint8Array()});
  }
  const total=header+sections.reduce((sum,s)=>sum+s.bytes.length+s.mask.length,0);
  if(total>DEVICE.maxBytes)throw new Error('作品超過實機素材包容量。');
  const bytes=new Uint8Array(total),v=new DataView(bytes.buffer);bytes.set([84,80,68,49]);v.setUint16(4,custom?4:trainer?2:1,true);v.setUint16(6,header,true);v.setUint32(8,total,true);v.setUint16(16,DEVICE.id,true);
  bytes[18]=p.width;bytes[19]=p.height;bytes[20]=p.frames.length;bytes[21]=Math.min(p.fps,DEVICE.maxFps);bytes[22]=64;bytes[23]=sections.length;
  v.setUint32(28,p.frames.length*(p.width*p.height*2+Math.ceil(p.width*p.height/8))+3*8192+(trainer?PROFILE_BYTES:0)+(custom?256+FOOD_BYTES:0),true);
  let offset=header;
  sections.forEach((s,i)=>{const at=32+i*16;bytes[at]=s.kind;bytes[at+1]=s.index;bytes[at+2]=s.encoding;bytes[at+3]=s.mask.length?1:0;v.setUint32(at+4,offset,true);v.setUint32(at+8,s.bytes.length,true);v.setUint32(at+12,s.mask.length,true);bytes.set(s.bytes,offset);offset+=s.bytes.length;bytes.set(s.mask,offset);offset+=s.mask.length;});
  v.setUint32(12,crc32(bytes),true);return bytes;
}
// Reject malformed packages before accessing payload offsets or allocating output buffers.
export function decodeDevice(input){
  const b=input instanceof Uint8Array?input:new Uint8Array(input),bad=()=>{throw new Error('實機素材包格式或校驗不正確。');};
  if(b.length<HEADER_BYTES||b.length>DEVICE.maxBytes)bad();const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
  const schema=v.getUint16(4,true),header=schema===4?192:schema===3?176:schema===2?160:HEADER_BYTES;if(b.length<header)bad();
  if(b[0]!==84||b[1]!==80||b[2]!==68||b[3]!==49||![1,2,3,4].includes(schema)||v.getUint16(6,true)!==header||v.getUint32(8,true)!==b.length||v.getUint32(12,true)!==crc32(b)||v.getUint16(16,true)!==1||![16,32,64].includes(b[18])||b[19]!==b[18]||b[20]<1||b[20]>4||b[21]<1||b[21]>8||b[22]!==64||b[23]!==b[20]+(schema===4?6:schema===3?5:schema===2?4:3)||v.getUint32(24,true)!==0)bad();
  const decoded=b[20]*(b[18]*b[19]*2+Math.ceil(b[18]*b[19]/8))+3*8192+(schema>=2?PROFILE_BYTES:0)+(schema>=3?256:0)+(schema===4?FOOD_BYTES:0);
  if(v.getUint32(28,true)!==decoded)bad();
  const result={schema,trainer:null,companion:null,foods:null,width:b[18],height:b[19],fps:b[21],frames:[],backgrounds:{},bytes:b.length,decodedBytes:decoded};let offset=header;
  for(let i=0;i<(schema===4?10:schema===3?9:schema===2?8:7);i++){
    const at=32+i*16;if(i>=b[23]){if(b.slice(at,at+16).some(Boolean))bad();continue;}
    if(schema>=2&&i===b[20]+3){if(b[at]!==4||b[at+1]||b[at+2]||b[at+3]||v.getUint32(at+4,true)!==offset||v.getUint32(at+8,true)!==PROFILE_BYTES||v.getUint32(at+12,true)||offset+PROFILE_BYTES>b.length)bad();result.trainer=decodeProfile(b.slice(offset,offset+PROFILE_BYTES));offset+=PROFILE_BYTES;continue;}
    if(schema>=3&&i===b[20]+4){
      if(b[at]!==5||b[at+1]||b[at+2]||b[at+3]||v.getUint32(at+4,true)!==offset||v.getUint32(at+8,true)!==256||v.getUint32(at+12,true)||offset+256>b.length)bad();
      const m=b.slice(offset,offset+256);if(String.fromCharCode(...m.slice(0,4))!=='TPC1'||m[4]!==1||m[5]||m[6]<1||m[6]>151||m[7])bad();
      const profile=new Uint8Array(PROFILE_BYTES);profile.set([84,80,82,49,1,0,32,32]);profile.set(m.slice(8,64),8);profile.set(m.slice(64),2240);
      result.companion={name:decodeProfile(profile).name,baseSpecies:m[6]};offset+=256;continue;
    }
    if(schema===4&&i===b[20]+5){if(b[at]!==6||b[at+1]||b[at+2]||b[at+3]||v.getUint32(at+4,true)!==offset||v.getUint32(at+8,true)!==FOOD_BYTES||v.getUint32(at+12,true)||offset+FOOD_BYTES>b.length)bad();result.foods=decodeFoods(b.slice(offset,offset+FOOD_BYTES));offset+=FOOD_BYTES;continue;}
    const sprite=i<b[20],kind=sprite?0:i-b[20]+1,n=sprite?b[18]*b[19]:4096,maskSize=sprite?Math.ceil(n/8):0,colorSize=v.getUint32(at+8,true),encoding=b[at+2];
    if(b[at]!==kind||b[at+1]!== (sprite?i:0)||encoding>1||b[at+3]!==Number(sprite)||v.getUint32(at+4,true)!==offset||v.getUint32(at+12,true)!==maskSize||!colorSize||colorSize>b.length-offset||maskSize>b.length-offset-colorSize)bad();
    const words=[];const end=offset+colorSize;
    if(encoding===0){if(colorSize!==n*2)bad();for(let pos=offset;pos<end;pos+=2)words.push(v.getUint16(pos,true));}
    else {if(colorSize%4)bad();for(let pos=offset;pos<end;pos+=4){const count=v.getUint16(pos,true),color=v.getUint16(pos+2,true);if(!count||count>n-words.length)bad();for(let k=0;k<count;k++)words.push(color);}if(words.length!==n)bad();}
    const pixels=words.map((c,k)=>sprite&&!(b[end+(k>>>3)]&(1<<(k&7)))?null:color565(c));
    if(sprite)result.frames.push(pixels);else result.backgrounds[TIMES[kind-1]]=pixels;
    offset=end+maskSize;
  }
  if(offset!==b.length)bad();return result;
}
export function spritePlacement(project,scene='exploration'){
  let left=project.width,top=project.height,right=-1,bottom=-1;
  for(const frame of project.frames)frame.forEach((c,i)=>{if(c!==null){const x=i%project.width,y=Math.floor(i/project.width);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}});
  if(right<0)return null;
  const config=SCENES[scene],scale=Math.max(1,Math.min(6,Math.floor(config.limit/Math.max(right-left+1,bottom-top+1))));
  const x=233-Math.floor((right-left+1)*scale/2)-left*scale,y=config.ground-(bottom+1)*scale;
  return {x,y,scale,left,top,right,bottom,width:(right-left+1)*scale,height:(bottom-top+1)*scale};
}
export function deviceWarnings(project,scene='exploration'){
  const messages=[],placement=spritePlacement(project,scene);
  if(!placement)messages.push('角色還是空白；背景可以先完成。');
  if(project.frames.some(f=>f.every(c=>c===null))&&placement)messages.push('動畫含空白格，播放到那一格時角色會消失。');
  if(project.fps>DEVICE.maxFps)messages.push(`實機素材以每秒 ${DEVICE.maxFps} 格匯出，編輯作品保留原速度。`);
  if(TIMES.some(t=>project.backgrounds[t].some(c=>c===null)))messages.push('背景透明處會補上該時段的底色。');
  messages.push('圓形外側與介面底下的圖案會被遮住；預覽為版面與色彩模擬。');
  return messages;
}
export function drawDevice(canvas,project,time,frame,scene='exploration'){
  if(canvas.width!==466||canvas.height!==466){canvas.width=466;canvas.height=466;}
  const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;
  const pixels=project.backgrounds[time];
  // ceil boundaries exactly match floor(displayCoordinate * 64 / 466).
  for(let y=0;y<64;y++)for(let x=0;x<64;){const color=pixels[y*64+x]||color565(rgb565(FALLBACK[time]));let end=x+1;while(end<64&&pixels[y*64+end]===pixels[y*64+x])end++;const x0=Math.ceil(x*466/64),y0=Math.ceil(y*466/64);c.fillStyle=color;c.fillRect(x0,y0,Math.ceil(end*466/64)-x0,Math.ceil((y+1)*466/64)-y0);x=end;}
  const place=spritePlacement(project,scene);if(!place)return;
  const sprite=project.frames[frame];for(let y=0;y<project.height;y++)for(let x=0;x<project.width;){const color=sprite[y*project.width+x];let end=x+1;while(end<project.width&&sprite[y*project.width+end]===color)end++;if(color!==null){c.fillStyle=color;c.fillRect(place.x+x*place.scale,place.y+y*place.scale,(end-x)*place.scale,place.scale);}x=end;}
}

function drawPixelsScaled(c,pixels,w,h,dx,dy,dw,dh){
  const sx=dw/w,sy=dh/h;
  for(let y=0;y<h;y++)for(let x=0;x<w;){
    const col=pixels[y*w+x];let end=x+1;
    while(end<w&&pixels[y*w+end]===col)end++;
    if(col!==null&&col!==undefined){
      c.fillStyle=col;
      c.fillRect(Math.floor(dx+x*sx),Math.floor(dy+y*sy),Math.ceil((end-x)*sx),Math.ceil(sy));
    }
    x=end;
  }
}

function drawRoundedRect(c,x,y,w,h,r){
  c.beginPath();c.roundRect(x,y,w,h,r);
}

function drawStatusGem(c,cx,cy,kind,pct){
  const accents=['#ff9238','#f4567e','#f8c024','#40bcf8'];
  const rad=22;
  c.fillStyle='rgba(40,26,16,0.34)';c.beginPath();c.arc(cx,cy+3,rad,0,Math.PI*2);c.fill();
  c.fillStyle='#fffbf2';c.beginPath();c.arc(cx,cy,rad,0,Math.PI*2);c.fill();
  c.strokeStyle='#ffffff';c.lineWidth=1.5;c.stroke();
  c.strokeStyle='#e0d6c6';c.lineWidth=4;c.beginPath();c.arc(cx,cy,rad-3,0,Math.PI*2);c.stroke();
  c.strokeStyle=accents[kind];c.lineWidth=4;c.lineCap='round';
  c.beginPath();c.arc(cx,cy,rad-3,-Math.PI/2,-Math.PI/2+Math.PI*2*pct);c.stroke();
  c.lineCap='butt';
  if(kind===0){
    // Onigiri
    c.fillStyle='#ffffff';c.strokeStyle='#443024';c.lineWidth=1.5;
    c.beginPath();c.moveTo(cx,cy-10);c.lineTo(cx-10,cy+8);c.lineTo(cx+10,cy+8);c.closePath();c.fill();c.stroke();
    c.fillStyle='#2c343a';drawRoundedRect(c,cx-5,cy+1,10,8,2);c.fill();
    c.fillStyle='#f27660';c.beginPath();c.arc(cx,cy-1,2,0,Math.PI*2);c.fill();
  }else if(kind===1){
    // Heart
    c.fillStyle='#f45678';
    c.beginPath();c.arc(cx-4,cy-2,5,0,Math.PI*2);c.arc(cx+4,cy-2,5,0,Math.PI*2);c.fill();
    c.beginPath();c.moveTo(cx-9,cy-1);c.lineTo(cx+9,cy-1);c.lineTo(cx,cy+9);c.closePath();c.fill();
  }else if(kind===2){
    // Lightning bolt
    c.fillStyle='#ffc424';c.strokeStyle='#92560c';c.lineWidth=1.2;
    c.beginPath();c.moveTo(cx+2,cy-10);c.lineTo(cx-7,cy+1);c.lineTo(cx-1,cy+1);c.lineTo(cx-3,cy+10);c.lineTo(cx+7,cy-1);c.lineTo(cx+1,cy-1);c.closePath();c.fill();c.stroke();
  }else{
    // Clean bubble + sparkle
    c.fillStyle='#78daff';c.strokeStyle='#3492d4';c.lineWidth=1.2;
    c.beginPath();c.arc(cx-3,cy+1,6,0,Math.PI*2);c.fill();c.stroke();
    c.fillStyle='#ffffff';c.beginPath();c.arc(cx-5,cy-1,2,0,Math.PI*2);c.fill();
    c.fillStyle='#b0ecff';c.beginPath();c.arc(cx+5,cy+6,4,0,Math.PI*2);c.fill();
    c.fillStyle='#ffd440';c.fillRect(cx+5,cy-10,2,8);c.fillRect(cx+2,cy-7,8,2);
  }
}

function drawCandyButton(c,cx,cy,r,topCol,botCol,label,iconKind){
  c.fillStyle='rgba(42,24,14,0.4)';c.beginPath();c.arc(cx,cy+6,r,0,Math.PI*2);c.fill();
  c.fillStyle=botCol;c.beginPath();c.arc(cx,cy+4,r,0,Math.PI*2);c.fill();
  c.fillStyle=topCol;c.beginPath();c.arc(cx,cy,r,0,Math.PI*2);c.fill();
  c.strokeStyle='#ffffff';c.lineWidth=2;c.stroke();
  c.fillStyle='rgba(255,255,255,0.32)';
  c.beginPath();c.ellipse(cx,cy-r/2,r-10,r/3,0,0,Math.PI*2);c.fill();
  const iy=cy-9;
  c.fillStyle='#ffffff';
  if(iconKind===0){
    c.beginPath();c.arc(cx-5,iy-1,6,0,Math.PI*2);c.arc(cx+5,iy-1,6,0,Math.PI*2);c.fill();
    c.beginPath();c.moveTo(cx-10,iy);c.lineTo(cx+10,iy);c.lineTo(cx,iy+10);c.closePath();c.fill();
  }else if(iconKind===1){
    c.beginPath();c.ellipse(cx,iy+5,9,7,0,0,Math.PI*2);c.fill();
    [[-11,-5],[-4,-10],[4,-10],[11,-5]].forEach(([ox,oy])=>{c.beginPath();c.arc(cx+ox,iy+oy,4,0,Math.PI*2);c.fill();});
  }else{
    c.beginPath();c.moveTo(cx-14,iy);c.lineTo(cx+14,iy);c.lineTo(cx+11,iy-10);c.lineTo(cx-11,iy-10);c.closePath();c.fill();
    drawRoundedRect(c,cx-11,iy+1,22,12,3);c.fill();
    c.fillStyle=botCol;c.fillRect(cx-4,iy+5,8,8);
  }
  c.font=`bold ${r>=40?16:14}px "PingFang TC",sans-serif`;c.textAlign='center';
  c.fillStyle='#382216';c.fillText(label,cx+1,cy+22);
  c.fillStyle='#ffffff';c.fillText(label,cx,cy+21);
}

export function drawCozyHome(canvas,project,trainer,time,frame,bgMode='window',hour=12){
  if(canvas.width!==466||canvas.height!==466){canvas.width=466;canvas.height=466;}
  const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;
  const night=time==='night';
  const bgPixels=project.backgrounds[time].map(col=>col||FALLBACK[time]);

  if(bgMode==='full'){
    drawPixelsScaled(c,bgPixels,64,64,0,0,466,466);
    c.fillStyle='rgba(20,16,24,0.25)';c.fillRect(0,0,466,94);
    c.fillStyle='rgba(20,16,24,0.30)';c.fillRect(0,324,466,142);
  }else{
    // Exact 1:1 BlockPoke 1.75G Pure-Pillow Cozy Wooden Cabin (matches SCENE_HOME_DAY / HOME_EVENING!)
    c.fillStyle=night?'#4e3424':'#7c4e2e';c.fillRect(0,0,466,58);
    // Cream / Dusk Wallpaper
    c.fillStyle=night?'#9a8378':'#ebd9be';c.fillRect(0,58,466,174);
    // Vertical cabin posts + ceiling rafters
    c.fillStyle=night?'#6c4a34':'#9c6438';
    [98,186,276,368].forEach(x=>c.fillRect(x,0,14,58));
    c.fillRect(72,58,20,174);c.fillRect(374,58,20,174);
    // Left bookshelf + colorful books & plant
    c.fillStyle='#6c4427';c.fillRect(14,158,64,10);
    c.fillStyle='#d9463e';c.fillRect(20,122,12,36);
    c.fillStyle='#3e84d9';c.fillRect(34,128,11,30);
    c.fillStyle='#f2bd38';c.fillRect(47,124,11,34);
    c.fillStyle='#4aa348';c.beginPath();c.arc(68,132,12,0,Math.PI*2);c.fill();
    // Right framed Pokeball wall painting
    c.fillStyle='#6c4427';c.fillRect(392,122,52,46);
    c.fillStyle='#96d2ff';c.fillRect(398,128,40,34);
    c.fillStyle='#e84a48';c.beginPath();c.arc(418,145,13,0,Math.PI*2);c.fill();
    // Wood wainscoting & warm hardwood floor
    c.fillStyle=night?'#68452e':'#9a6338';c.fillRect(0,232,466,76);
    c.fillStyle=night?'#4a301e':'#5e3b20';c.fillRect(0,230,466,4);
    for(let x=20;x<466;x+=36)c.fillRect(x,234,3,74);
    c.fillStyle=night?'#593824':'#8a542d';c.fillRect(0,308,466,158);
    c.fillStyle=night?'#3f2617':'#5c351a';
    for(let y=308;y<466;y+=24)c.fillRect(0,y,466,3);
    // Oval pastel woven rug matching SCENE_HOME_DAY
    [['#734c31',158,62],['#e8d8b0',138,52],['#8ebf96',118,43],['#f2d89f',94,34],['#e69676',62,22]].forEach(([col,rx,ry])=>{
      c.fillStyle=col;c.beginPath();c.ellipse(233,392,rx,ry,0,0,Math.PI*2);c.fill();
    });
    // Exact Arched Wooden Window (x=144..321, y=96..250) with child's custom Morning/Day/Night landscape!
    const x0=144,y0=96,x1=321,y1=250,ww=x1-x0,wh=y1-y0,cx=232.5,archR=ww/2,archCY=y0+archR;
    const archPath=()=>{c.beginPath();c.moveTo(x0,y1);c.lineTo(x0,archCY);c.arc(cx,archCY,archR,Math.PI,0,false);c.lineTo(x1,y1);c.closePath();};
    // Outer wooden arch frame
    c.save();c.lineWidth=14;c.strokeStyle='#5a361e';archPath();c.stroke();c.restore();
    // Clip & project child's 64x64 web scene strictly inside arched glass
    c.save();archPath();c.clip();
    drawPixelsScaled(c,bgPixels,64,64,x0,y0,ww,wh);
    // Subtle sunlit glass reflection
    c.fillStyle='rgba(255,255,255,0.16)';
    c.beginPath();c.moveTo(x0+24,y0);c.lineTo(x0+42,y0);c.lineTo(x0,y0+42);c.lineTo(x0,y0+24);c.closePath();c.fill();
    // Wooden window mullions aligned to firmware (cx=232, hBar1=158, hBar2=210)
    c.fillStyle='#4a2c16';c.fillRect(228,y0,9,wh);c.fillRect(x0,154,ww,9);c.fillRect(x0,206,ww,9);
    c.fillStyle='#9b6438';c.fillRect(230,y0,5,wh);c.fillRect(x0,156,ww,5);c.fillRect(x0,208,ww,5);
    c.restore();
    // Green pixel-art ivy garland draped along upper arch (matches SCENE_HOME_DAY!)
    for(let i=0;i<=12;i++){
      const a=Math.PI+(i/12)*Math.PI;
      const lx=cx+Math.cos(a)*(archR+6),ly=archCY+Math.sin(a)*(archR+6);
      c.fillStyle='#245c2a';c.beginPath();c.arc(lx,ly,10,0,Math.PI*2);c.fill();
      c.fillStyle='#4aa844';c.beginPath();c.arc(lx-1,ly-1,7,0,Math.PI*2);c.fill();
    }
    // Wooden windowsill ledge
    c.fillStyle='#4a2c16';c.fillRect(x0-10,y1-1,ww+20,10);
    c.fillStyle='#b87c44';c.fillRect(x0-8,y1+1,ww+16,6);
  }

  // Rainbow Daily Step Ring around circular bezel (matches WorldUI::drawRainbowStepRing!)
  const ringCols=['#4cd97b','#8ae460','#f6d43e','#ffa040','#ff6c84','#bc7cff','#52c6ff'];
  c.lineWidth=5;
  for(let i=0;i<21;i++){
    const a0=-Math.PI/2+(i/28)*Math.PI*2,a1=-Math.PI/2+((i+1.06)/28)*Math.PI*2;
    c.strokeStyle=ringCols[Math.floor((i*6)/27)];
    c.beginPath();c.arc(233,233,230,a0,a1);c.stroke();
  }

  // Top-arc 4 Graphical Status Gems (EXACT firmware coords: (112,78), (188,64), (278,64), (354,78)!)
  [[112,78,0,0.88],[188,64,1,0.92],[278,64,2,0.84],[354,78,3,0.96]].forEach(([gx,gy,k,v])=>drawStatusGem(c,gx,gy,k,v));

  // Side-by-side Trainer (cx=148) & Partner (cx=302) with soft contact shadows!
  const sprite=project.frames[frame]||project.frames[0];
  if(trainer?.pixels?.some(Boolean)){
    c.fillStyle='rgba(24,18,16,0.34)';c.beginPath();c.ellipse(148,296,42,10,0,0,Math.PI*2);c.fill();
    drawPixelsScaled(c,trainer.pixels,32,32,90,180,116,116);
  }
  if(sprite?.some(Boolean)){
    c.fillStyle='rgba(24,18,16,0.34)';c.beginPath();c.ellipse(302,298,46,11,0,0,Math.PI*2);c.fill();
    drawPixelsScaled(c,sprite,project.width,project.height,238,170,128,128);
  }

  // Compact neat name pill on sunlit rug (EXACT firmware coords: x=138..328, y=302..327!)
  c.fillStyle='#fffcf4';drawRoundedRect(c,138,302,190,25,12);c.fill();
  c.strokeStyle='#e0a860';c.lineWidth=2;c.stroke();
  c.fillStyle='#4a3020';c.font='bold 13px "PingFang TC",sans-serif';c.textAlign='center';
  const displayName=(project.name||'小布').replace(/（範例）/,'').slice(0,7);
  c.fillText(`${displayName} Lv.5 ★玩丟球`,233,319,178);

  // Scheme A: 3 Glossy Smiley-Arc Candy Circle Buttons (EXACT firmware coords!)
  drawCandyButton(c,128,372,36,'#ff9244','#d65e22','照顧',0);
  drawCandyButton(c,233,384,42,'#48ca72','#24944a','冒險',1);
  drawCandyButton(c,338,372,36,'#f6b82e','#c48212','小鎮',2);
}

export function drawFeedPreview(canvas,project,foodKind,progress=0){
  if(canvas.width!==466||canvas.height!==466){canvas.width=466;canvas.height=466;}
  const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;
  // Warm dining backdrop
  c.fillStyle='#fff6df';c.fillRect(0,0,466,466);
  c.fillStyle='#f3d8a3';c.fillRect(0,292,466,174);
  c.fillStyle='#e85c60';drawRoundedRect(c,92,306,282,42,20);c.fill();

  const sprite=project.frames[0];
  const eating=progress>0.52;
  const bounce=eating?Math.round(Math.abs(Math.sin((progress-0.52)*Math.PI*6))*28):0;
  if(sprite?.some(Boolean)){
    drawPixelsScaled(c,sprite,project.width,project.height,169,162-bounce,128,128);
  }
  const food=project.foods?.[foodKind];
  if(food&&progress<0.58){
    const t=Math.min(1,progress/0.55);
    const fx=Math.round(78+t*126),fy=Math.round(258-Math.sin(t*Math.PI)*145-t*42);
    const sz=Math.round(84*(1-t*0.32));
    drawPixelsScaled(c,food,16,16,fx,fy,sz,sz);
  }
  if(eating){
    const ht=(progress-0.52)/0.48;
    c.font='bold 34px sans-serif';c.textAlign='center';
    c.fillStyle='#ff4f7b';
    c.fillText('♥',170,150-ht*50);c.fillText('♥',296,144-ht*62);
    c.fillStyle='#f5b822';c.font='bold 28px sans-serif';
    c.fillText('★',233,124-ht*45);
  }
  c.fillStyle='#1f3c5c';c.font='bold 18px "PingFang TC",sans-serif';c.textAlign='center';
  c.fillText(eating?'好好吃！開心值 +15 ♥':'點「試餵夥伴」搶先看吃飯動畫！',233,390,290);
}

export function drawPosterCard(project,trainer,companionBase=133,bgMode='window'){
  const out=document.createElement('canvas');out.width=900;out.height=1200;
  const c=out.getContext('2d');c.imageSmoothingEnabled=false;
  const proto=COMPANION_PROTOTYPES.find(x=>x.id===Number(companionBase))||COMPANION_PROTOTYPES[4];
  // Card frame with tasteful Pokemon Research Lab styling
  c.fillStyle='#edf7ff';c.fillRect(0,0,900,1200);
  c.fillStyle='#ffffff';drawRoundedRect(c,36,36,828,1128,44);c.fill();
  c.strokeStyle='#1d3b5c';c.lineWidth=10;c.stroke();
  // Top crimson header ribbon
  c.save();drawRoundedRect(c,36,36,828,1128,44);c.clip();
  c.fillStyle='#ee4f5a';c.fillRect(36,36,828,146);
  c.fillStyle='#1d3b5c';c.fillRect(36,174,828,14);
  c.restore();
  // Pokeball emblem + title
  c.fillStyle='#ffffff';c.font='900 40px "PingFang TC",sans-serif';c.textAlign='left';
  c.fillText('BLOCKPOKE 1.75G',84,108);
  c.fillStyle='#ffe88a';c.font='bold 24px "PingFang TC",sans-serif';
  c.fillText('布拉克星球・訓練家創作認證海報卡',84,148);
  // Element badge
  c.fillStyle=proto.bg;drawRoundedRect(c,620,76,204,64,32);c.fill();
  c.strokeStyle=proto.color;c.lineWidth=4;c.stroke();
  c.fillStyle=proto.color;c.font='bold 26px "PingFang TC",sans-serif';c.textAlign='center';
  c.fillText(`${proto.emoji} ${proto.type}`,722,118);

  // Round BlockPoke 1.75G screen preview in center!
  const screen=document.createElement('canvas');screen.width=466;screen.height=466;
  drawCozyHome(screen,project,trainer,'day',0,bgMode,12);
  c.fillStyle='#1d3b5c';c.beginPath();c.arc(450,494,254,0,Math.PI*2);c.fill();
  c.fillStyle='#ffffff';c.beginPath();c.arc(450,494,242,0,Math.PI*2);c.fill();
  c.save();c.beginPath();c.arc(450,494,230,0,Math.PI*2);c.clip();
  c.drawImage(screen,450-230,494-230,460,460);
  c.restore();

  // Partner & Trainer info card
  c.fillStyle='#f6fbff';drawRoundedRect(c,76,784,748,184,26);c.fill();
  c.strokeStyle='#c5def0';c.lineWidth=4;c.stroke();
  c.fillStyle='#1d3b5c';c.font='900 44px "PingFang TC",sans-serif';c.textAlign='left';
  c.fillText(project.name||'小布',110,852,680);
  c.fillStyle='#4e6f8c';c.font='bold 24px "PingFang TC",sans-serif';
  c.fillText(`訓練家：${trainer?.name||'小小訓練家'}　｜　原創屬性：${proto.type}`,110,900,680);
  const st=project.stats||{hp:3,atk:3,def:3,spd:3};
  c.fillStyle=proto.color;c.font='bold 22px "PingFang TC",sans-serif';
  c.fillText(`基礎能力（總計 ${st.hp+st.atk+st.def+st.spd}/12）：體力 ${st.hp} · 攻擊 ${st.atk} · 防禦 ${st.def} · 速度 ${st.spd}`,110,942,680);

  // 4 Custom Foods strip
  c.fillStyle='#1d3b5c';c.font='bold 22px "PingFang TC",sans-serif';c.textAlign='left';
  c.fillText('自繪專屬點心',84,1012);
  const fNames=['紅莓','藍莓','綠莓','糖果'];
  for(let i=0;i<4;i++){
    const bx=84+i*186;
    c.fillStyle='#fffdf5';drawRoundedRect(c,bx,1028,166,94,18);c.fill();
    c.strokeStyle='#e8d8ad';c.lineWidth=3;c.stroke();
    if(project.foods?.[i])drawPixelsScaled(c,project.foods[i],16,16,bx+16,1042,64,64);
    c.fillStyle='#4c3b19';c.font='bold 20px "PingFang TC",sans-serif';c.textAlign='center';
    c.fillText(fNames[i],bx+122,1084);
  }
  return out;
}
