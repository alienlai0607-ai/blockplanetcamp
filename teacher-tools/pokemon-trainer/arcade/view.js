import {W,H,clamp} from './engine.js';
export const images={};
const frames = {"meadow":[0,0,160,120],"hill":[0,120,160,120],"pipe":[160,120,24,48],"pipeBottom":[184,120,24,40],"sun":[0,240,160,37],"balloon":[160,240,19,33],"lit":[179,240,19,33],"mountain":[0,277,80,32],"duck":[80,277,16,16],"catJump":[96,277,16,16],"heroJump":[112,277,16,16],"groundCat":[128,277,16,16],"heroRun":[144,277,16,16],"hero":[160,277,16,16],"duck2":[176,277,16,16],"fire":[192,277,16,16],"walker":[208,277,16,16],"catFall":[224,277,16,16],"bird":[240,277,16,16],"heroCrouch":[0,309,16,16],"bee":[16,309,16,16],"cat":[32,309,16,16],"flower":[48,309,16,16],"flier":[64,309,16,16],"coin":[80,309,16,16],"groundHero":[96,309,16,16],"brick":[112,309,16,16],"cloud":[128,309,37,12],"ship":[165,309,16,10],"rock":[181,309,12,9],"shot":[193,309,8,8]};

let audioCtx=null;
function beep(ctx,type,f0,f1,start,dur,vol=0.06){
  const osc=ctx.createOscillator(),gain=ctx.createGain();
  osc.connect(gain);gain.connect(ctx.destination);
  osc.type=type;osc.frequency.setValueAtTime(f0,start);
  if(f1!==f0)osc.frequency.exponentialRampToValueAtTime(Math.max(30,f1),start+dur);
  gain.gain.setValueAtTime(vol,start);
  gain.gain.exponentialRampToValueAtTime(0.001,start+dur);
  osc.start(start);osc.stop(start+dur+0.02);
}
export function playWebSfx(kind){
  try{
    const Ctx=window.AudioContext||window.webkitAudioContext;
    if(!Ctx)return;
    audioCtx ||= new Ctx();
    if(audioCtx.state==='suspended')audioCtx.resume();
    const t=audioCtx.currentTime;
    if(kind==='score'){beep(audioCtx,'triangle',659,659,t,0.06,0.07);beep(audioCtx,'triangle',988,1046,t+0.055,0.09,0.07);return;}
    if(kind==='combo'){beep(audioCtx,'square',784,784,t,0.045,0.055);beep(audioCtx,'square',988,988,t+0.045,0.045,0.055);beep(audioCtx,'triangle',1318,1568,t+0.09,0.1,0.075);return;}
    if(kind==='power'){[523,659,784,1046].forEach((f,i)=>beep(audioCtx,'square',f,f*1.04,t+i*0.045,0.075,0.055));return;}
    if(kind==='boom'){beep(audioCtx,'sawtooth',190,42,t,0.22,0.09);beep(audioCtx,'triangle',340,65,t+0.02,0.16,0.06);return;}
    if(kind==='win'){[523,659,784,1046].forEach((f,i)=>beep(audioCtx,'triangle',f,f,t+i*0.075,i===3?0.24:0.08,0.08));return;}
    if(kind==='lose'){beep(audioCtx,'sawtooth',310,230,t,0.12,0.06);beep(audioCtx,'sawtooth',220,110,t+0.12,0.22,0.065);return;}
    const tones={
      jump:['square',310,680,0.095],
      shoot:['sawtooth',820,240,0.065],
      hurt:['sawtooth',230,90,0.15]
    }[kind]||['square',440,660,0.08];
    beep(audioCtx,tones[0],tones[1],tones[2],t,tones[3],0.06);
  }catch{}
}

export async function loadArt(){
  await Promise.all(['shore','xiaobu','bottle'].map(async key=>{const img=new Image();img.src='./art/'+key+'.png';await img.decode();images[key]=img;}));
  const atlas=new Image();atlas.src='./art/atlas.png';await atlas.decode();
  for(const [key,[x,y,w,h]] of Object.entries(frames)){
    const img=document.createElement('canvas');img.width=w;img.height=h;
    img.getContext('2d').drawImage(atlas,x,y,w,h,0,0,w,h);images[key]=img;
  }
}
export function pixelArt(pixels,size){
  const img=document.createElement('canvas');img.width=img.height=size;
  const c=img.getContext('2d');pixels.forEach((color,i)=>{if(color){c.fillStyle=color;c.fillRect(i%size,Math.floor(i/size),1,1);}});
  return img;
}
function stamp(c,key,x,y,w,h,flip=false){
  const im=images[key];if(!im)return;
  c.save();c.translate(Math.round(x),Math.round(y));if(flip)c.scale(-1,1);
  c.drawImage(im,-Math.floor(w/2),-Math.floor(h/2),Math.round(w),Math.round(h));c.restore();
}
function stars(c,time){
  for(let i=0;i<54;i++){
    const x=(i*71+7)%200,y=(i*37+time*(4+i%4))%200;
    c.fillStyle=i%4?'#798cb9':'#f3f3cc';c.fillRect(x,Math.floor(y),i%4?1:2,1);
  }
}
const themes={beach:['#ffe0a2','#32cabb'],sky:['#66c8eb','#b4eacb'],sunset:['#f8c688','#fce5a5'],space:['#18213e','#24355a'],hill:['#75c4da','#a2d699'],meadow:['#97dce7','#b7e6c5']};
function scenery(c,g,custom){
  const theme=g.p.theme,[sky,ground]=themes[theme];c.fillStyle=sky;c.fillRect(0,0,200,200);
  c.fillStyle=ground;c.fillRect(0,132,200,68);
  if(custom){c.drawImage(custom,0,0,200,200);return;}
  if(theme==='beach'){c.drawImage(images.shore,0,0);return;}
  if(theme==='space'){stars(c,g.time);return;}
  if(theme==='hill'||theme==='meadow'){c.drawImage(images[theme],0,7,200,166);return;}
  stamp(c,'sun',145,50,24,24);
  for(let i=0;i<4;i++)stamp(c,'cloud',((i*61+210-g.time*3)%245+245)%245-18,49+(i*13)%34,30,10);
  for(let i=0;i<5;i++)stamp(c,'mountain',i*49,147+(i%2)*5,70,47);
  if(theme==='sky'){
    c.fillStyle='#39a7bd';c.fillRect(0,155,200,17);c.fillStyle='#a6f0df';
    for(let i=0;i<24;i++)c.fillRect((19*i+g.time*5)%200,157+i%12,5,1);
  }
}
export function sceneSample(theme,custom=null){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=200;
  scenery(canvas.getContext('2d'),{p:{theme},time:0},custom);
  return canvas;
}
function drawBubble(c,text,x,y){
  c.save();
  c.font='bold 8px sans-serif';const w=Math.max(16,c.measureText(text).width+8);
  c.fillStyle='#fffef5';c.strokeStyle='#1c3556';c.lineWidth=1;
  c.fillRect(Math.round(x-w/2),Math.round(y-22),Math.round(w),12);
  c.strokeRect(Math.round(x-w/2),Math.round(y-22),Math.round(w),12);
  c.fillStyle='#1c3556';c.textAlign='center';c.fillText(text,Math.round(x),Math.round(y-13));
  c.restore();
}
function character(c,g,custom){
  const p=g.player;let art=p.art;
  if(art==='duck'&&p.vy<0)art='duck2';
  if(art==='cat'&&!g.grounded)art=p.vy<0?'catJump':'catFall';
  if(art==='hero')art=g.crouch?'heroCrouch':!g.grounded?'heroJump':p.vx&&Math.floor(g.time*9)%2?'heroRun':'hero';
  const x=p.x-g.camX,y=p.y-g.camY;
  c.globalAlpha=g.grace>0&&Math.floor(g.grace*12)%2?.55:1;
  if(custom){const img=custom.frames[Math.floor(g.time*custom.fps)%custom.frames.length];c.drawImage(img,Math.round(x)-9,Math.round(y)-9,18,18);}
  else {const size=['lit','balloon'].includes(art)?22:art==='xiaobu'?27:16;stamp(c,art,x,y,size,size,g.facing<0);}
  c.globalAlpha=1;
  if(p.sayTimer>0&&p.say)drawBubble(c,p.say,x,y);
}
export function draw(canvas,g,mode,custom){
  const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;
  c.clearRect(0,0,200,200);
  c.save();
  c.beginPath();c.arc(100,100,100,0,2*Math.PI);c.clip();
  const sx=g.shakeTimer>0?Math.round(Math.sin(g.time*95)*3):0;
  const sy=g.shakeTimer>0?Math.round(Math.cos(g.time*110)*2):0;
  c.translate(sx,sy);
  scenery(c,g,custom?.background);
  c.save();c.translate(20,40);
  const left=Math.max(0,Math.floor((g.camX-20)/16)),top=Math.max(0,Math.floor((g.camY-40)/16));
  for(let row=top;row<top+14;row++)for(let col=left;col<left+14;col++){
    const t=g.map[row]?.[col];if(t!=='#'&&t!=='=')continue;
    stamp(c,t==='='?'brick':g.p.theme==='meadow'?'groundCat':'groundHero',col*16+8-g.camX,row*16+8-g.camY,16,16);
  }
  for(const o of g.entities){
    const x=o.x-g.camX,y=o.y-g.camY;
    if(o.kind==='pass'||x<-40||x>W+40||y<-45||y>H+45)continue;
    const look=custom?.roles?.get(o.role);
    if(look){
      const frame=look.frames[Math.floor(g.time*look.fps)%look.frames.length];
      const w=o.art.startsWith('pipe')?o.w:o.kind==='bullet'?8:16,h=o.art.startsWith('pipe')?o.h:w;
      c.drawImage(frame,Math.round(x-w/2),Math.round(y-h/2),w,h);
    }else if(o.kind==='goal'){
      c.fillStyle='#284432';c.fillRect(x-4,y-8,2,15);c.fillStyle='#ffdd4c';c.fillRect(x-2,y-8,10,6);
    }else if(o.art.startsWith('pipe'))stamp(c,o.art,x,y,o.w,o.h);
    else stamp(c,o.art,x,y,o.kind==='bullet'?6:16,o.kind==='bullet'?8:16);
    if(o.sayTimer>0&&o.say)drawBubble(c,o.say,x,y);
  }
  // Rainbow speed afterimage trail
  for(const tr of g.trail||[]){
    c.globalAlpha=clamp(tr.life/tr.max,0,1)*0.55;
    c.fillStyle=tr.color;
    c.beginPath();c.arc(Math.round(tr.x-g.camX),Math.round(tr.y-g.camY),6,0,Math.PI*2);c.fill();
  }
  c.globalAlpha=1;
  // Expanding shockwave rings
  for(const sw of g.shockwaves||[]){
    c.save();
    c.globalAlpha=clamp(sw.life/sw.max,0,1)*0.9;
    c.strokeStyle='#ffe45c';c.lineWidth=3;
    c.beginPath();c.arc(Math.round(sw.x-g.camX),Math.round(sw.y-g.camY),sw.r,0,Math.PI*2);c.stroke();
    c.strokeStyle='#ffffff';c.lineWidth=1.5;
    c.beginPath();c.arc(Math.round(sw.x-g.camX),Math.round(sw.y-g.camY),Math.max(2,sw.r-4),0,Math.PI*2);c.stroke();
    c.restore();
  }
  // Fever / Magnet / Shield auras around player
  {
    const px=Math.round(g.player.x-g.camX),py=Math.round(g.player.y-g.camY);
    if(g.fever){
      c.save();
      c.strokeStyle=Math.floor(g.time*14)%2?'#ffcf4d':'#ff6b8b';
      c.lineWidth=2;c.globalAlpha=0.75;
      c.beginPath();c.arc(px,py,13+Math.sin(g.time*16)*2,0,Math.PI*2);c.stroke();
      c.restore();
    }
    if(g.magnetTimer>0){
      c.save();
      const pulse=((g.time*3)%1);
      c.strokeStyle='#54e2ff';c.lineWidth=1.5;c.globalAlpha=(1-pulse)*0.75;
      c.beginPath();c.arc(px,py,12+pulse*22,0,Math.PI*2);c.stroke();
      c.restore();
    }
    if(g.shieldTimer>0){
      c.save();
      c.fillStyle='rgba(120,242,255,0.22)';c.strokeStyle='#98ffca';c.lineWidth=2;
      c.beginPath();c.arc(px,py,13,0,Math.PI*2);c.fill();c.stroke();
      c.restore();
    }
  }
  character(c,g,custom?.poses?.get(g.player.pose)||(custom?.frames?custom:null));
  for(const pt of g.particles||[]){
    c.globalAlpha=clamp(pt.life/pt.max,0,1);
    c.fillStyle=pt.color;
    const px=Math.round(pt.x-g.camX),py=Math.round(pt.y-g.camY);
    if(pt.kind==='confetti'){
      c.fillRect(px-2,py-1,4,3);
    }else{
      c.fillRect(px-1,py-1,3,3);
      if(pt.kind==='star'||pt.kind==='rainbow'){c.fillRect(px,py-2,1,5);c.fillRect(px-2,py,5,1);}
    }
  }
  c.globalAlpha=1;
  // Floating score/combo/power-up popups
  for(const pp of g.popups||[]){
    const px=Math.round(pp.x-g.camX),py=Math.round(pp.y-g.camY);
    c.save();
    c.globalAlpha=clamp(pp.life/pp.max*1.4,0,1);
    c.font='900 9px "PingFang TC",sans-serif';c.textAlign='center';
    c.strokeStyle='#1d1424';c.lineWidth=2.5;c.strokeText(pp.text,px,py);
    c.fillStyle=pp.color;c.fillText(pp.text,px,py);
    c.restore();
  }
  c.restore();
  if(g.hitFlash>0){
    c.save();c.strokeStyle=`rgba(255,66,90,${clamp(g.hitFlash*3.2,0,0.75)})`;c.lineWidth=14;
    c.beginPath();c.arc(100,100,96,0,Math.PI*2);c.stroke();c.restore();
  }
  drawHud(c,g,mode);
  c.restore();
}
function drawHud(c,g,mode){
  if(g.p.theme==='beach'){
    c.fillStyle='#142849';c.fillRect(77,15,46,14);stamp(c,'bottle',85,22,10,12);
    c.fillStyle='white';c.textAlign='center';c.font='bold 10px monospace';c.fillText('× '+String(g.score).padStart(2,'0'),104,25);
    if(mode==='ready'||mode==='playing')return;
  }
  const hasTimer=g.countdown>0;
  const pillW=hasTimer?128:98,pillX=Math.round(100-pillW/2);
  c.fillStyle='rgba(20,34,48,.88)';
  c.beginPath();c.roundRect(pillX,16,pillW,17,8);c.fill();
  c.strokeStyle='rgba(255,224,116,.55)';c.lineWidth=1;c.stroke();
  c.textAlign='center';c.fillStyle='#fff8d1';c.font='bold 9px monospace';
  const timerTxt=hasTimer?` ⏱${Math.ceil(g.countdown)}`:'';
  c.fillText('♥'+Math.max(0,g.life)+' ★'+g.score+(g.map.length?' '+(g.level+1)+'/'+g.p.levels.length:'')+timerTxt,100,28);
  // Combo / Fever / Power-Up status pill
  const badges=[];
  if(g.combo>=2)badges.push(g.fever?`🔥x${g.combo}`:`x${g.combo}`);
  if(g.magnetTimer>0)badges.push(`🧲${Math.ceil(g.magnetTimer)}`);
  if(g.shieldTimer>0)badges.push(`🛡${Math.ceil(g.shieldTimer)}`);
  if(badges.length&&mode==='playing'){
    const txt=badges.join(' ');
    c.font='bold 8px sans-serif';const bw=Math.max(38,c.measureText(txt).width+12);
    c.fillStyle=g.fever?'rgba(235,84,66,.92)':'rgba(32,76,120,.88)';
    c.beginPath();c.roundRect(Math.round(100-bw/2),36,bw,13,6);c.fill();
    c.fillStyle='#fff9d6';c.fillText(txt,100,45);
  }
  if(mode==='playing'&&g.p.control==='run'){
    c.fillStyle='rgba(18,52,44,.82)';c.beginPath();c.roundRect(58,165,84,14,7);c.fill();c.fillStyle='#fff7d0';c.fillText('◀       ↑       ▶',100,175);
  }else if(mode!=='playing'){
    const label={ready:'點螢幕開始 ▶',paused:'已暫停',won:'🎉 過關成功！',lost:'再挑戰一次！'}[mode];
    c.fillStyle=mode==='won'?'#289458':mode==='lost'?'#b83a44':'#143f37';
    c.beginPath();c.roundRect(48,160,104,20,10);c.fill();
    c.strokeStyle='#ffe47a';c.lineWidth=1.5;c.stroke();
    c.font='bold 10px sans-serif';c.fillStyle='#fff9d6';c.fillText(label,100,174);
  }
}
export function point(e,screen){
  const r=screen.getBoundingClientRect();
  return {x:clamp((e.clientX-r.left)/r.width*200-20,-20,180),y:clamp((e.clientY-r.top)/r.height*200-40,-40,160)};
}
