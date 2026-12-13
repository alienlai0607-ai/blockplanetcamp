import {prepareTouch} from './touch.js';
import {roleCategory} from './roles.js';
export const W=160,H=120,TILE=16;
export const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const overlap=(a,b)=>Math.abs(a.x-b.x)*2<a.w+b.w && Math.abs(a.y-b.y)*2<a.h+b.h;
const tileEntities={B:['bottle','bottle'],o:['coin','coin'],f:['flower','flower'],w:['enemy','walker'],b:['enemy','flier'],'*':['fire','fire'],G:['goal','coin'],'!':['danger','fire']};
function entity(kind,art,x,y){
  return {kind,role:kind,art,x,y,ax:0,ay:0,homeY:y,w:12,h:12,vx:0,vy:0,follow:0,bounce:false,say:'',sayTimer:0};
}
export class Game {
  constructor(project,random=Math.random){
    this.p=prepareTouch(structuredClone(project));this.random=random;
    this.player={...entity('player',project.art,project.x,project.y),ax:0,ay:0};
    this.vars=new Map();this.life=project.life;this.score=0;this.time=0;this.state='playing';
    this.countdown=-1;this.shakeTimer=0;this.particles=[];this.sfxQueue=[];
    this.combo=0;this.comboTimer=0;this.maxCombo=0;this.fever=false;
    this.popups=[];this.trail=[];this.trailClock=0;this.hitFlash=0;this.shockwaves=[];
    this.magnetTimer=0;this.shieldTimer=0;this.dashTimer=0;
    this.level=0;this.held=false;this.direction=0;this.facing=1;this.grace=0;
    this.categories=new Map((project.roles||[]).map(r=>[r.id,roleCategory(r)]));
    this.collisionRules=project.rules.filter(r=>r.on==='collision');
    this.objectIds=new WeakMap();this.nextId=0;
    this.clocks=this.p.rules.map(()=>0);this.loadLevel();this.emit('start');
  }
  takeSfx(){const out=this.sfxQueue.slice();this.sfxQueue.length=0;return out;}
  sfx(kind){if(this.sfxQueue.length<8)this.sfxQueue.push(kind);}
  popup(text,x,y,color='#fff8b8'){
    if(this.popups.length>=16)this.popups.shift();
    this.popups.push({text:String(text),x,y,vy:-28,life:0.72,max:0.72,color});
  }
  burst(kind,x,y){
    if(kind==='shake'){this.shakeTimer=0.28;return;}
    if(kind==='confetti'){
      const colors=['#ff5e7e','#ffcf4d','#4cd97b','#4eb8ff','#bc7cff','#ffffff'];
      for(let i=0;i<26&&this.particles.length<120;i++){
        const ang=-Math.PI/2+(this.random()-0.5)*2.6,spd=36+this.random()*64;
        this.particles.push({x:x+(this.random()-0.5)*24,y:y+(this.random()-0.5)*16,vx:Math.cos(ang)*spd,vy:Math.sin(ang)*spd-24,ay:85,life:0.95+this.random()*0.55,max:1.5,color:colors[i%colors.length],kind:'confetti'});
      }
      return;
    }
    const palette={
      star:['#ffe047','#fff8b8','#63c8ff'],
      heart:['#ff5e8e','#ff9ab8','#ffffff'],
      fire:['#ff5733','#ffb347','#ffe87c'],
      rainbow:['#ff5a7a','#ffcf4d','#4cd97b','#4eb8ff','#c17cff']
    }[kind]||['#ffe047','#fff'];
    const count=kind==='rainbow'?14:10;
    for(let i=0;i<count&&this.particles.length<120;i++){
      const ang=(Math.PI*2*i)/count+this.random()*0.4,spd=(kind==='rainbow'?30:24)+this.random()*42;
      this.particles.push({x,y,vx:Math.cos(ang)*spd,vy:Math.sin(ang)*spd-(kind==='heart'?14:0),ay:0,life:0.45+this.random()*0.28,max:0.73,color:palette[i%palette.length],kind});
    }
  }
  loadLevel(){
    this.contacts=new Set();
    this.map=this.p.levels[this.level]||[];this.width=this.map.length?this.map[0].length*TILE:W;
    this.height=this.map.length?this.map.length*TILE:H;this.entities=[];this.jumps=0;
    this.grounded=false;this.wall=false;this.crouch=false;this.floorClock=0;
    Object.assign(this.player,{x:this.p.x,y:this.p.y,vx:0,vy:0,say:'',sayTimer:0});
    this.map.forEach((row,y)=>Array.from(row).forEach((ch,x)=>{
      const px=x*TILE+8,py=y*TILE+8;
      if(ch==='S') Object.assign(this.player,{x:px,y:py});
      if(!tileEntities[ch])return;
      const obj=entity(...tileEntities[ch],px,py);
      if(ch==='w') obj.vx=30;
      if(ch==='b') obj.follow=25;
      if(ch==='!') obj.w=obj.h=16;
      this.entities.push(obj);
    }));
    this.camera();
  }
  camera(){
    this.camX=clamp(this.player.x-W/2,0,Math.max(0,this.width-W));
    this.camY=clamp(this.player.y-H/2,0,Math.max(0,this.height-H));
  }
  resolveRole(role){
    const pair=this.collisionPair||[];
    if(role==='@first')return pair[0];
    if(role==='@second')return pair[1];
    return pair.find(o=>!o.dead&&o.role===role)||(role==='player'?this.player:this.entities.findLast(o=>!o.dead&&o.role===role));
  }
  rule(r,target,depth=0,budget={left:2000}){
    if(r.when==='clean'&&this.entities.some(o=>!o.dead&&o.kind==='bottle'))return;
    if(r.when==='held'&&!this.held || r.when==='air'&&this.grounded || r.when==='ground'&&!this.grounded)return;
    if(r.when==='scoreAt'&&this.score<r.threshold || r.when==='scoreEq'&&this.score!==r.threshold || r.when==='scoreLt'&&this.score>=r.threshold)return;
    if(r.when==='lifeAt'&&this.life>r.threshold)return;
    const vv=this.vars.get(r.name)??0;
    if(r.when==='varAt'&&vv<r.threshold || r.when==='varEq'&&vv!==r.threshold || r.when==='varLt'&&vv>=r.threshold)return;
    if(r.when==='chance'&&this.random()*100>=r.threshold)return;
    for(const a of r.steps){
      if(this.state!=='playing'||budget.left--<=0)break;
      const p=this.player;
      switch(a.op){
        case 'call':{
          const fn=this.p.functions[a.fn];if(fn&&depth<5)this.rule(fn,target,depth+1,budget);break;
        }
        case 'createActor':{
          const role=this.p.roles?.find(r=>r.id===a.role);
          if(role&&this.entities.length<320)this.entities.push({...entity('actor',role.art,a.x,a.y),role:role.id});
          break;
        }
        case 'dragActor':case 'walkActor':case 'actorSet':case 'actorAdd':case 'actorBounce':case 'actorFollow':case 'actorRandomPos':case 'actorSay':case 'actorRemove':{
          const obj=this.resolveRole(a.role);
          if(!obj||obj.dead)break;
          if(a.op==='dragActor'){
            if(a.axes!=='y')obj.x=clamp(obj.x+(this.dragX||0),obj.w/2,this.width-obj.w/2);
            if(a.axes!=='x')obj.y=clamp(obj.y+(this.dragY||0),obj.h/2,this.height-obj.h/2);
          }else if(a.op==='walkActor'){
            obj.drive=a.value||null;obj.vx=a.value;
            if(obj===p&&a.value)this.facing=Math.sign(a.value);
          }else if(a.op==='actorSet'){if(a.prop==='vx')obj.drive=null;obj[a.prop]=a.value;}
          else if(a.op==='actorAdd'){if(a.prop==='vx')obj.drive=null;obj[a.prop]=(obj[a.prop]||0)+a.value;}
          else if(a.op==='actorBounce'){obj.bounce=Boolean(a.value);}
          else if(a.op==='actorFollow'){obj.follow=a.value;}
          else if(a.op==='actorRandomPos'){
            obj.x=this.camX+14+this.random()*(W-28);
            obj.y=this.camY+14+this.random()*(H-28);
            obj.homeY=obj.y;
          }else if(a.op==='actorSay'){obj.say=String(a.name||'★');obj.sayTimer=1.2;}
          else if(obj===p){this.state='lost';this.sfx('lose');}else obj.dead=true;
          break;
        }
        case 'actorShoot':{
          const src=this.resolveRole(a.role)||p;
          if(src&&!src.dead&&this.entities.length<320){
            const role=this.p.roles?.find(r=>r.id===a.kind);
            const obj=Object.assign(entity(role?role.id:a.kind,role?role.art:a.art,src.x,src.y),{vx:a.vx,vy:a.vy,role:role?role.id:a.kind});
            if(a.kind==='bullet'||(role&&roleCategory(role)==='Projectile')){obj.kind='bullet';obj.w=5;obj.h=7;}
            this.entities.push(obj);
            this.sfx('shoot');
          }
          break;
        }
        case 'scoreSet':this.score=a.value;break;
        case 'lifeSet':this.life=Math.max(1,a.value);break;
        case 'countdown':this.countdown=a.value>0?a.value:-1;break;
        case 'effect':{
          const obj=this.resolveRole(a.role)||p;
          this.burst(a.kind||'star',obj.x,obj.y);
          break;
        }
        case 'playSfx':this.sfx(a.kind||'score');break;
        case 'magnet':{
          this.magnetTimer=Math.max(this.magnetTimer,Math.max(1,a.value||5));
          this.burst('star',p.x,p.y);this.popup('🧲 磁鐵!',p.x,p.y-10,'#7beeff');this.sfx('power');
          break;
        }
        case 'shield':{
          this.shieldTimer=Math.max(this.shieldTimer,Math.max(1,a.value||5));
          this.burst('star',p.x,p.y);this.popup('🛡️ 護盾!',p.x,p.y-10,'#98ffca');this.sfx('power');
          break;
        }
        case 'dash':{
          const spd=a.value||160,dir=this.facing||1;
          p.vx=dir*spd;if(!this.map.length&&p.vy>-40)p.vy=-45;
          this.dashTimer=0.28;this.burst('rainbow',p.x,p.y);this.popup('⚡ 衝刺!',p.x,p.y-10,'#ffe45c');this.sfx('jump');
          break;
        }
        case 'clearDanger':{
          let cleared=0;
          for(const o of this.entities){
            if(o.dead||(o.kind!=='enemy'&&o.kind!=='fire'))continue;
            if(o.x>=this.camX-16&&o.x<=this.camX+W+16&&o.y>=this.camY-16&&o.y<=this.camY+H+16){
              o.dead=true;cleared++;this.burst('fire',o.x,o.y);
            }
          }
          this.shockwaves.push({x:p.x,y:p.y,r:6,maxR:108,life:0.38,max:0.38});
          this.shakeTimer=Math.max(this.shakeTimer,0.26);
          if(cleared>0){
            this.score+=cleared;this.combo+=cleared;this.comboTimer=2.6;
            if(this.combo>this.maxCombo)this.maxCombo=this.combo;
            this.fever=this.combo>=3;
          }
          this.popup(cleared?`💥 +${cleared}`:'💥 震波!',p.x,p.y-12,'#ffcf4d');
          this.sfx('boom');
          break;
        }
        case 'moveTo':{
          const coordinate=v=>typeof v==='number'?v:(v==='touchX'?this.touchX:this.touchY)??0;
          p.x=clamp(coordinate(a.x),p.w/2,this.width-p.w/2);
          p.y=clamp(coordinate(a.y),p.h/2,this.height-p.h/2);break;
        }
        case 'condition':this.rule(a,target,depth,budget);break;
        case 'repeat':for(let i=0;i<a.times&&budget.left>0&&this.state==='playing';i++)this.rule(a,target,depth,budget);break;
        case 'variable':this.vars.set(a.name,a.value);break;
        case 'increment':this.vars.set(a.name,(this.vars.get(a.name)??0)+a.value);break;
        case 'set':if(a.prop==='vx')p.drive=null;p[a.prop]=a.value;break;
        case 'add':if(a.prop==='vx')p.drive=null;p[a.prop]+=a.value;break;
        case 'jump':
          if(this.grounded||this.wall&&this.p.wallGrip||this.jumps<a.count){
            const timed=this.jumps>0&&p.vy>=-40;
            p.vy=a.value-(timed?(a.bonus??0):0);this.jumps++;this.grounded=false;this.wall=false;
            this.burst('star',p.x,p.y+6);
            this.trail.push({x:p.x,y:p.y,life:0.22,max:0.22,color:'#7be6ff'});
            this.sfx('jump');
          }break;
        case 'life':{
          if(a.value<0&&this.shieldTimer>0){
            this.shieldTimer=0;this.grace=Math.max(this.grace,0.85);
            this.burst('star',p.x,p.y);this.popup('🛡️ 抵擋!',p.x,p.y-10,'#7beeff');this.sfx('power');
            break;
          }
          this.life+=a.value;
          if(a.value<0){
            this.combo=0;this.comboTimer=0;this.fever=false;this.hitFlash=0.22;
            this.shakeTimer=Math.max(this.shakeTimer,0.16);
            this.burst('heart',p.x,p.y);this.popup(`♥ ${a.value}`,p.x,p.y-10,'#ff6b8b');
            this.sfx('hurt');
          }else if(a.value>0){
            this.burst('heart',p.x,p.y);this.popup(`♥ +${a.value}`,p.x,p.y-10,'#98ffca');this.sfx('power');
          }
          if(this.life<=0){this.state='lost';this.sfx('lose');}
          break;
        }
        case 'score':{
          this.score+=a.value;
          if(a.value>0){
            this.combo++;this.comboTimer=2.5;
            if(this.combo>this.maxCombo)this.maxCombo=this.combo;
            this.fever=this.combo>=3;
            const px=target&&target!==p?target.x:p.x,py=target&&target!==p?target.y:p.y;
            this.burst(this.fever?'rainbow':'star',px,py);
            this.popup(this.combo>=3?`+${a.value} 🔥x${this.combo}`:`+${a.value}`,px,py-8,this.fever?'#ffcf4d':'#fff9c4');
            this.sfx(this.fever?'combo':'score');
          }
          break;
        }
        case 'skin':p.art=a.art;p.pose=a.art;break;
        case 'spawn':this.spawn(a);break;
        case 'gate':this.gate(a);break;
        case 'remove':if(target===p){this.state='lost';this.sfx('lose');}else if(target)target.dead=true;break;
        case 'next':
          if(this.level+1>=this.p.levels.length){this.state='won';this.burst('confetti',p.x,p.y);this.popup('🎉 過關!',p.x,p.y-14,'#ffe45c');this.sfx('win');}
          else {this.level++;this.loadLevel();this.grace=0.5;this.burst('rainbow',this.player.x,this.player.y);this.popup(`STAGE ${this.level+1}!`,this.player.x,this.player.y-14,'#ffe45c');this.sfx('power');}break;
        case 'win':this.state='won';this.burst('confetti',p.x,p.y);this.popup('🎉 過關!',p.x,p.y-14,'#ffe45c');this.sfx('win');break;
        case 'lose':this.state='lost';this.hitFlash=0.28;this.shakeTimer=Math.max(this.shakeTimer,0.22);this.sfx('lose');break;
      }
    }
  }
  emit(name,target,source=this.player){
    const previous=this.collisionPair;
    if(target)this.collisionPair=[source,target];
    for(const r of this.p.rules)if(r.on===name)this.rule(r,target);
    this.collisionPair=previous;
  }
  shake(){if(this.state==='playing'){this.shakeTimer=0.22;this.emit('shake');}}
  spawn(a){
    if(this.entities.length>=320)return;
    let {x,y}=this.player;
    if(a.origin==='top'){x=this.camX+10+this.random()*(W-20);y=this.camY-8;}
    if(a.origin==='bottom'){x=this.camX+10+this.random()*(W-20);y=this.camY+H+8;}
    if(a.origin==='left'){x=this.camX-8;y=this.camY+12+this.random()*(H-24);}
    if(a.origin==='right'){x=this.camX+W+8;y=this.camY+12+this.random()*(H-24);}
    if(a.origin==='random'){x=this.camX+14+this.random()*(W-28);y=this.camY+14+this.random()*(H-28);}
    if(a.origin==='near'){x+=64;y=clamp(y-48,8,this.height-8);}
    const obj=Object.assign(entity(a.kind,a.art,x,y),{vx:a.vx,vy:a.vy,follow:a.follow});
    if(a.kind==='bullet'){obj.w=4;obj.h=7;this.sfx('shoot');}
    this.entities.push(obj);
  }
  gate(a){
    if(this.entities.length>=318)return;
    const gap=clamp(a.value,18,H-16);
    const top=8+this.random()*(H-gap-16),bottom=top+gap;
    const x=this.camX+W+8;
    for(const [art,y,h] of [['pipe',top/2,top],['pipeBottom',(H+bottom)/2,H-bottom],['gap',(top+bottom)/2,gap]]){
      this.entities.push(Object.assign(entity(art==='gap'?'pass':'enemy',art,x,y),{w:art==='gap'?1:14,h,vx:a.vx}));
    }
  }
  solid(col,row){return ['#','='].includes(this.map[row]?.[col]);}
  hits(obj){
    const left=Math.floor((obj.x-obj.w/2+.01)/TILE),right=Math.floor((obj.x+obj.w/2-.01)/TILE);
    const top=Math.floor((obj.y-obj.h/2+.01)/TILE),bottom=Math.floor((obj.y+obj.h/2-.01)/TILE);
    for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++)if(this.solid(x,y))return {x,y};
  }
  movePlayer(dt){
    const p=this.player,oldBottom=p.y+p.h/2;
    if(p.drive!=null)p.vx=p.drive;
    p.vx+=p.ax*dt;p.vy+=p.ay*dt;
    if(this.p.vyLimit)p.vy=clamp(p.vy,-this.p.vyLimit,this.p.vyLimit);
    p.x+=p.vx*dt;
    let hit=this.hits(p);this.wall=Boolean(hit&&p.vx);
    if(this.wall){p.x=p.vx>0?hit.x*TILE-p.w/2:(hit.x+1)*TILE+p.w/2;p.vx=p.bounce?-p.vx:0;}
    if(this.wall&&this.p.wallGrip&&p.vy>=0){p.vy=0;this.jumps=0;}
    p.y+=p.vy*dt;hit=this.hits(p);this.grounded=false;
    if(hit&&p.vy){
      this.grounded=p.vy>0;p.y=this.grounded?hit.y*TILE-p.h/2:(hit.y+1)*TILE+p.h/2;p.vy=p.bounce?-p.vy:0;
      if(this.grounded)this.jumps=0;
    }
    if(p.bounce&&(p.x<p.w/2||p.x>this.width-p.w/2))p.vx=-p.vx;
    p.x=clamp(p.x,p.w/2,this.width-p.w/2);
    if(p.bounce&&!this.map.length&&(p.y<p.h/2||p.y>H-p.h/2)){p.vy=-p.vy;p.y=clamp(p.y,p.h/2,H-p.h/2);}
    else if(this.p.bounds==='clamp'&&!this.map.length){
      if(p.y>=H-p.h/2){
        this.floorClock+=dt;
        if(this.floorClock>=1){this.emit('floor');this.floorClock=0;}
      }else this.floorClock=0;
      p.y=clamp(p.y,p.h/2,H-p.h/2);
    }else if(p.y+p.h/2>this.height||(!this.map.length&&p.y-p.h/2<0)){
      if(this.map.length)this.emit('danger');else this.emit('edge');
    }
    return oldBottom;
  }
  tick(dt){
    if(this.state!=='playing')return;
    this.time+=dt;this.grace=Math.max(0,this.grace-dt);
    if(this.shakeTimer>0)this.shakeTimer=Math.max(0,this.shakeTimer-dt);
    if(this.hitFlash>0)this.hitFlash=Math.max(0,this.hitFlash-dt);
    if(this.magnetTimer>0)this.magnetTimer=Math.max(0,this.magnetTimer-dt);
    if(this.shieldTimer>0)this.shieldTimer=Math.max(0,this.shieldTimer-dt);
    if(this.dashTimer>0)this.dashTimer=Math.max(0,this.dashTimer-dt);
    if(this.comboTimer>0){
      this.comboTimer=Math.max(0,this.comboTimer-dt);
      if(this.comboTimer===0){this.combo=0;this.fever=false;}
    }
    if(this.player.sayTimer>0)this.player.sayTimer=Math.max(0,this.player.sayTimer-dt);
    for(const pt of this.particles){if(pt.ay)pt.vy+=pt.ay*dt;pt.x+=pt.vx*dt;pt.y+=pt.vy*dt;pt.life-=dt;}
    if(this.particles.length)this.particles=this.particles.filter(pt=>pt.life>0);
    for(const pp of this.popups){pp.y+=pp.vy*dt;pp.life-=dt;}
    if(this.popups.length)this.popups=this.popups.filter(pp=>pp.life>0);
    for(const tr of this.trail)tr.life-=dt;
    if(this.trail.length)this.trail=this.trail.filter(tr=>tr.life>0);
    for(const sw of this.shockwaves){sw.life-=dt;sw.r=sw.maxR*(1-sw.life/sw.max);}
    if(this.shockwaves.length)this.shockwaves=this.shockwaves.filter(sw=>sw.life>0);
    if(this.fever||this.dashTimer>0){
      this.trailClock+=dt;
      if(this.trailClock>=0.045){
        this.trailClock=0;
        const rcols=['#ff5a7a','#ffcf4d','#4cd97b','#4eb8ff','#c17cff'];
        this.trail.push({x:this.player.x,y:this.player.y,life:0.24,max:0.24,color:rcols[Math.floor(this.time*18)%rcols.length]});
      }
    }
    if(this.countdown>0){
      this.countdown=Math.max(0,this.countdown-dt);
      if(this.countdown===0){this.countdown=-1;this.emit('timeUp');if(this.state!=='playing')return;}
    }
    this.p.rules.forEach((r,i)=>{
      if(r.on!=='timer')return;
      this.clocks[i]+=dt*1000;
      if(this.clocks[i]>=r.ms){this.clocks[i]%=r.ms;this.rule(r);}
    });
    const oldBottom=this.movePlayer(dt);this.camera();
    const p=this.player,objects=this.entities;
    for(const o of objects){
      if(o.dead)continue;
      if(o.sayTimer>0)o.sayTimer=Math.max(0,o.sayTimer-dt);
      if(o.follow){
        const dx=p.x-o.x,dy=p.y-o.y,dist=Math.max(1,Math.hypot(dx,dy));
        if(o.art!=='flier'||dist<70){o.vx=o.follow*dx/dist;o.vy=o.follow*dy/dist;}
        else {o.vx=0;o.vy=0;}
      }
      if(this.magnetTimer>0&&(o.kind==='coin'||o.kind==='bottle'||o.kind==='flower')){
        const dx=p.x-o.x,dy=p.y-o.y,dist=Math.hypot(dx,dy);
        if(dist>1&&dist<98){const pull=135;o.x+=(dx/dist)*pull*dt;o.y+=(dy/dist)*pull*dt;}
      }
      if(o.art==='walker'){
        const ahead=Math.floor((o.x+Math.sign(o.vx)*8)/TILE),row=Math.floor(o.y/TILE);
        if(this.solid(ahead,row)||!this.solid(ahead,row+1))o.vx=-o.vx;
      }
      if(o.drive!=null)o.vx=o.drive;
      o.vx+=(o.ax||0)*dt;o.vy+=(o.ay||0)*dt;
      o.x+=o.vx*dt;o.y+=o.vy*dt;
      if(o.bounce){
        if(o.x<o.w/2){o.x=o.w/2;o.vx=Math.abs(o.vx);}
        else if(o.x>this.width-o.w/2){o.x=this.width-o.w/2;o.vx=-Math.abs(o.vx);}
        if(o.y<o.h/2){o.y=o.h/2;o.vy=Math.abs(o.vy);}
        else if(o.y>this.height-o.h/2){o.y=this.height-o.h/2;o.vy=-Math.abs(o.vy);}
      }
      if(o.kind==='fire')o.y=o.homeY-14*(1-Math.cos(this.time*3));
    }
    this.collisions(objects);
    for(const o of objects){
      if(objects!==this.entities||this.state!=='playing')break;
      if(o.dead)continue;
      if(o.kind==='bullet'){
        const enemy=objects.find(e=>e.kind==='enemy'&&!e.dead&&overlap(e,o));
        if(enemy){this.emit('hit',enemy,o);o.dead=true;}
      }
      if(o.kind==='pass'){
        if(o.x<p.x-p.w/2&&!o.dead){this.emit('pass');o.dead=true;}
      }else if(!o.dead&&o.kind!=='bullet'&&overlap(o,p)){
        if(o.kind==='enemy'||o.kind==='fire'){
          if(this.grace<=0){
            const canStomp=this.p.rules.some(r=>r.on==='stomp');
            const fromAbove=oldBottom<=o.y-o.h/2+2&&p.vy>0;
            this.emit(canStomp&&fromAbove?'stomp':o.kind,o);this.grace=.65;
          }
        }else this.emit(o.kind,o);
      }
      if(objects!==this.entities||this.state!=='playing')break;
    }
    this.entities=this.entities.filter(o=>!o.dead&&o.x>=-32&&o.y>=-96&&o.x<=this.width+48&&o.y<=this.height+32);
  }
  collisions(objects){
    if(!this.collisionRules.length||this.state!=='playing')return;
    const groups=new Map(), next=new Set();
    for(const obj of [this.player,...objects]){
      if(obj.dead||obj.kind==='pass')continue;
      const role=obj.role??obj.kind;
      for(const key of [role,'#'+(this.categories.get(role)||roleCategory({id:role}))]){
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push(obj);
      }
      if(!this.objectIds.has(obj))this.objectIds.set(obj,++this.nextId);
    }
    for(const [index,r] of this.collisionRules.entries()){
      for(const a of groups.get(r.first)||[])for(const b of groups.get(r.second)||[]){
        if(a===b||a.dead||b.dead||!overlap(a,b))continue;
        const left=this.objectIds.get(a),right=this.objectIds.get(b);
        if(r.first===r.second&&left>right)continue;
        const key=index+','+left+','+right;
        next.add(key);
        if(!this.contacts.has(key)){
          this.collisionPair=[a,b];this.rule(r,b);this.collisionPair=null;
          if(objects!==this.entities||this.state!=='playing')return;
        }
      }
    }
    this.contacts=next;
  }
  press(x,y){
    if(this.held||this.state!=='playing')return;
    this.held=true;this.touchX=x+this.camX;this.touchY=y+this.camY;this.anchorY=y;this.lastX=x;this.lastY=y;this.jumpArmed=true;
    this.direction=x<W/2?-1:1;this.emit(this.direction<0?'leftSide':'rightSide');
    this.emit('down');
  }
  move(x,y){
    if(!this.held)return;
    this.touchX=x+this.camX;this.touchY=y+this.camY;
    this.dragX=x-this.lastX;this.dragY=y-this.lastY;
    if(this.dragX||this.dragY)this.emit('drag');
    this.dragX=this.dragY=0;this.camera();
    if(Math.abs(x-W/2)>4){
      const side=x<W/2?-1:1;
      if(this.direction!==side){this.direction=side;this.emit(side<0?'leftSide':'rightSide');}
    }
      if(this.jumpArmed&&y<this.anchorY-7){this.emit('jump');this.jumpArmed=false;this.crestY=y;}
      if(!this.jumpArmed){
        this.crestY=Math.min(this.crestY,y);
        if(y>this.crestY+6){this.jumpArmed=true;this.anchorY=y;}
      }else this.anchorY=Math.max(this.anchorY,y);
    this.crouch=y>this.lastY+3&&this.grounded;
    this.lastX=x;this.lastY=y;
  }
  release(){
    if(!this.held)return;
    this.held=false;this.direction=0;this.crouch=false;this.emit('up');
  }
}
