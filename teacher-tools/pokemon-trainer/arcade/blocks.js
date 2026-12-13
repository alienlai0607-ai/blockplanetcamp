import {categories as spriteCategories,roleCategory,legacyPairs,prepareRoles} from './roles.js';
import {actions, action, effectKinds, events, guards, kinds, origins, props, sayBadges, sfxKinds, skins} from './projects.js';

const B=window.Blockly;
const colors={actor:'#4C97FF',input:'#FFAB19',game:'#FFBF00',scene:'#3373CC',info:'#CF63CF',fx:'#9966FF',loop:'#FFAB19',logic:'#59C059',variable:'#FF8C1A',event:'#FFBF00'};
const categories=[
  ['actor','角色','●',['createActor','spawn','actorShoot','actorSet','actorAdd','actorBounce','actorFollow','actorRandomPos','actorSay','skin','jump','actorRemove']],
  ['input','控制','✥',['@down','@drag','dragActor','@up','@leftSide','@rightSide','walkActor','@jump','@shake','touchX','touchY']],
  ['game','遊戲','✦',['@start','@collision','@timeUp','@pass','@edge','@floor','win','lose']],
  ['scene','場景','▲',['moveTo','set','add','gate','next','number']],
  ['info','資訊','ⓘ',['scoreSet','score','lifeSet','life','countdown']],
  ['fx','超能力','★',['magnet','shield','dash','clearDanger','effect','playSfx']],
  ['loop','迴圈','↻',['@timer','repeat']],
  ['logic','邏輯','⑂',['condition']],
  ['variable','變數','≡',['variable','increment','function','call']]
];
const colour=key=>colors[categories.find(c=>c[3].includes(key))?.[0]]||colors.game;
const type=key=>'bp_'+key.replace('@','on_');
const opts=object=>Object.entries(object).map(([key,text])=>[text,key]);
const nums=new Set(['value','times','vx','vy','count','follow','bonus','threshold','ms','x','y']);
const menu=(input,key,options)=>input.appendField(new B.FieldDropdown(opts(options)),key);
const number=(input,key,value,min=-2000,max=2000)=>input.appendField(new B.FieldNumber(value,min,max,1),key);
const textField=(input,key,text)=>input.appendField(new B.FieldTextInput(text,v=>v.trim().slice(0,20)||null),key);
const statement=block=>{block.setPreviousStatement(true,'Step');block.setNextStatement(true,'Step');};
const body=block=>block.appendStatementInput('DO').setCheck('Step');
const registered=new Map();
function register(key,init){
  const name=type(key);registered.set(name,key);
  B.Blocks[name]={init(){this.setColour(key.startsWith('@')?colors.event:colour(key));init(this);}};
}
let projectRoles=[],projectVars=['能量','金幣','速度'],artEditor;
function varDropdown(input,key){
  const options=()=>{
    const list=[...new Set(['能量','金幣','速度',...projectVars])];
    return list.map(v=>[v,v]);
  };
  return input.appendField(new B.FieldDropdown(options),key);
}
function thumbnail(line,b,roleId,fallback=null){
  const id=()=>typeof roleId==='function'?roleId():roleId;
  const field=new B.FieldImage(artEditor.preview(id(),fallback?.()),32,32,'點圖編輯造型',()=>artEditor.open(id(),fallback?.()));
  line.appendField(field);
  let syncing=false;
  const kind=new B.FieldDropdown(opts(spriteCategories),value=>{
    if(!syncing&&b.rendered&&!b.isInFlyout&&B.Events.isEnabled())artEditor.setCategory(id(),value);
    return value;
  });
  line.appendField('類別').appendField(kind);
  const update=()=>{
    const src=artEditor.preview(id(),fallback?.());
    if(field.getValue()!==src)field.setValue(src);
    const role=projectRoles.find(r=>r.id===id());
    if(role&&kind.getValue()!==roleCategory(role)){syncing=true;try{kind.setValue(roleCategory(role));}finally{syncing=false;}}
  };
  b.setOnChange(update);b.updateArt=update;update();
}
function roleField(input,key,{objects=false,contact=false,second=false,groups=false}={}){
  const options=()=>{
    const roles=projectRoles.filter(r=>!objects||r.id!=='player').map(r=>[r.name,r.id]);
    if(second&&roles.length>1)roles.push(roles.shift());
    if(groups)roles.push(...Object.entries(spriteCategories).map(([id,label])=>[label+'（類別）','#'+id]));
    if(contact)roles.unshift(['碰撞的第一個角色','@first'],['碰撞的第二個角色','@second']);
    return roles.length?roles:[['道具','item']];
  };
  return input.appendField(new B.FieldDropdown(options),key);
}
const eventNames={...events,start:'當啟動時',down:'當手指按下時',up:'當手指放開時',shake:'當搖晃掌機時',timeUp:'當倒數計時歸零',timer:'每隔',bottle:'當小布碰到寶特瓶'};
for(const [key,label] of Object.entries(eventNames)){
  register('@'+key,b=>{const line=b.appendDummyInput();
    if(key==='collision'){
      roleField(line.appendField('當'),'first',{groups:true});roleField(line.appendField('碰到'),'second',{second:true,groups:true});line.appendField('時');
    }else line.appendField(label);

    if(key==='timer'){number(line,'ms',1000,40,60000);line.appendField('毫秒');}body(b);});
}
for(const key of ['touchX','touchY','number']){
  register(key,b=>{const row=b.appendDummyInput();if(key==='number')number(row,'value',0);else row.appendField(key==='touchX'?'觸控 X':'觸控 Y');b.setOutput(true,'Coordinate');});
}
register('heroDesign',b=>{
  b.setColour(colors.variable);b.setDeletable(false);
  const role=projectRoles.find(r=>r.id==='player');
  const line=b.appendDummyInput().appendField('變數').appendField(role?.name||'主角').appendField('設為角色');
  thumbnail(line,b,'player');
});
register('function',b=>{textField(b.appendDummyInput().appendField('定義積木'),'name','我的動作');body(b);});
for(const op of Object.keys(actions)){
  register(op,b=>{
    statement(b);b.setInputsInline(true);
    if(op==='moveTo'){
      b.appendValueInput('X').setCheck('Coordinate').appendField('將主角移到　x');
      b.appendValueInput('Y').setCheck('Coordinate').appendField('y');return;
    }
    const l=b.appendDummyInput(),d=action(op);
    switch(op){
      case 'dragActor':roleField(l.appendField('讓'),'role');menu(l.appendField('跟著手指移動'),'axes',{xy:'上下左右',x:'只移左右',y:'只移上下'});break;
      case 'walkActor':roleField(l.appendField('讓'),'role');number(l.appendField('以水平速度'),'value',80);l.appendField('移動');break;
      case 'createActor':
        roleField(l.appendField('變數'),'role',{objects:true});l.appendField('設為角色');thumbnail(l,b,()=>b.getFieldValue('role'));number(l.appendField('在 X'),'x',80,0,1920);number(l.appendField('Y'),'y',60,0,1280);break;
      case 'actorSet':case 'actorAdd':
        roleField(l.appendField('將'),'role',{contact:true});menu(l.appendField('的'),'prop',props);number(l.appendField(op==='actorSet'?'設為':'增加'),'value',d.value);break;
      case 'actorBounce':
        roleField(l.appendField('讓'),'role',{contact:true});l.appendField('碰牆反彈').appendField(new B.FieldDropdown([['開啟','1'],['關閉','0']]),'value');break;
      case 'actorFollow':
        roleField(l.appendField('讓'),'role',{contact:true});number(l.appendField('追蹤主角 速度'),'value',45,0,300);break;
      case 'actorRandomPos':
        roleField(l.appendField('將'),'role',{contact:true});l.appendField('移到畫面隨機位置');break;
      case 'actorSay':
        roleField(l.appendField('讓'),'role',{contact:true});menu(l.appendField('顯示氣泡'),'name',sayBadges);break;
      case 'actorShoot':{
        roleField(l.appendField('從'),'role',{contact:true});roleField(l.appendField('發射'),'kind',{objects:true});
        menu(l,'art',skins);b.getField('art').setVisible(false);
        b.getField('kind').setValidator(id=>{
          const art=projectRoles.find(r=>r.id===id)?.art;
          if(art&&skins[art]&&b.rendered&&B.Events.isEnabled())b.setFieldValue(art,'art');
          return id;
        });
        const v=b.appendDummyInput();number(v.appendField('速度 x'),'vx',0);number(v.appendField('y'),'vy',-140);b.setInputsInline(false);break;
      }
      case 'actorRemove':roleField(l.appendField('移除'),'role',{contact:true});break;
      case 'skin':{
        l.appendField('主角換成').appendField(new B.FieldDropdown(()=>opts(artEditor.poses())),'art');
        const id=()=>b.getFieldValue('art');
        const field=new B.FieldImage(artEditor.posePreview(id()),32,32,'點圖編輯動作造型',()=>artEditor.pose(id()));
        l.appendField(field);
        b.updateArt=()=>{const src=artEditor.posePreview(id());if(field.getValue()!==src)field.setValue(src);};
        b.setOnChange(b.updateArt);break;
      }
      case 'scoreSet':number(l.appendField('分數設為'),'value',0);break;
      case 'score':number(l.appendField('分數增加'),'value',1);break;
      case 'lifeSet':number(l.appendField('生命設為'),'value',3,1,99);break;
      case 'life':number(l.appendField('生命增加'),'value',-1);break;
      case 'countdown':number(l.appendField('倒數計時設為'),'value',30,0,999);l.appendField('秒');break;
      case 'effect':
        roleField(l.appendField('在'),'role',{contact:true});menu(l.appendField('觸發'),'kind',effectKinds);break;
      case 'playSfx':menu(l.appendField('播放'),'kind',sfxKinds);break;
      case 'magnet':l.appendField('🧲 開啟磁鐵吸寶物');number(l,'value',5,1,60);l.appendField('秒');break;
      case 'shield':l.appendField('🛡️ 開啟無敵護盾');number(l,'value',5,1,60);l.appendField('秒');break;
      case 'dash':l.appendField('⚡ 閃電衝刺 速度');number(l,'value',160,-600,600);break;
      case 'clearDanger':l.appendField('💥 釋放全螢幕震波（清除敵人）');break;
      case 'remove':l.appendField('銷毀　碰到的物件');break;
      case 'set':case 'add':
        menu(l.appendField('將主角的'),'prop',props);number(l.appendField(op==='set'?'設為':'增加'),'value',d.value);break;
      case 'jump':number(l.appendField('跳躍　速度'),'value',d.value);number(l.appendField('最多'),'count',1,1,8);number(l.appendField('跳　加成'),'bonus',0);break;
      case 'variable':case 'increment':varDropdown(l.appendField('變數'),'name');number(l.appendField(op==='variable'?'設為':'增加'),'value',d.value);break;
      case 'gate':number(l.appendField('建立缺口　寬度'),'value',50);number(l.appendField('水平速度'),'vx',-45);break;
      case 'spawn':{
        roleField(l.appendField('產生'),'kind',{objects:true});menu(l,'art',skins);b.getField('art').setVisible(false);thumbnail(l,b,()=>b.getFieldValue('kind'),()=>b.getFieldValue('art'));menu(l.appendField('在'),'origin',origins);
        b.getField('kind').setValidator(id=>{
          const art=projectRoles.find(r=>r.id===id)?.art;
          if(art&&skins[art]&&b.rendered&&B.Events.isEnabled())b.setFieldValue(art,'art');
          return id;
        });
        const v=b.appendDummyInput();number(v.appendField('速度 x'),'vx',0);number(v.appendField('y'),'vy',-140);number(v.appendField('追蹤速度'),'follow',0);b.setInputsInline(false);break;
      }
      case 'repeat':number(l.appendField('重複'),'times',2,1,24);l.appendField('次');body(b);break;
      case 'condition':{
        menu(l.appendField('如果'),'when',guards);
        const detail=b.appendDummyInput('DETAIL');varDropdown(detail,'name');number(detail.appendField('數值'),'threshold',1);
        b.setInputsInline(false);body(b);
        const update=()=>{
          const when=b.getFieldValue('when');
          const shown=['scoreAt','scoreEq','scoreLt','lifeAt','varAt','varEq','varLt','chance'].includes(when);
          const showVar=['varAt','varEq','varLt'].includes(when);
          const nf=b.getField('name');
          const changed=(nf&&nf.isVisible()!==showVar)||detail.isVisible()!==shown;
          if(nf)nf.setVisible(showVar);
          if(detail.isVisible()!==shown)detail.setVisible(shown);
          if(changed&&b.rendered)b.render();
        };
        b.setOnChange(update);update();break;
      }
      case 'call':{
        l.appendField('執行積木').appendField(new B.FieldDropdown(function(){
          const ws=this.getSourceBlock()?.workspace;const main=ws?.targetWorkspace||ws;
          const defs=main?.getBlocksByType(type('function'),false)||[];
          return defs.length?defs.map(f=>[f.getFieldValue('name')||'我的動作',f.id]):[['先定義積木','none']];
        }),'fn');break;
      }
      default:l.appendField(actions[op]);
    }
  });
}
const block=(key,fields={})=>({type:type(key),fields});
const connected=b=>({block:b});
const coord=v=>typeof v==='number'?block('number',{value:v}):block(v);
function chain(list,defs){
  let next;
  for(const a of [...list].reverse()){
    const {op,steps,x,y,...fields}=a;
    if(op==='call')fields.fn=defs[a.fn]?.id||'none';
    if(op==='createActor')Object.assign(fields,{x,y});
    if(op==='actorBounce')fields.value=String(fields.value?1:0);
    const n=block(op,fields);
    if(op==='moveTo')n.inputs={X:connected(coord(x)),Y:connected(coord(y))};
    if(steps?.length)n.inputs={DO:connected(chain(steps,defs))};
    if(next)n.next=connected(next);next=n;
  }
  return next;
}
function fromProject(p){
  const defs=p.functions.map((f,i)=>({...block('function',{name:f.name}),id:'def-'+i}));
  const roots=p.rules.map(r=>{
    const n=block('@'+r.on,r.on==='timer'?{ms:r.ms}:r.on==='collision'?{first:r.first,second:r.second}:{});
    const steps=r.when==='always'?r.steps:[{...action('condition'),when:r.when,name:r.name||'能量',threshold:r.threshold??1,steps:r.steps}];
    if(steps.length)n.inputs={DO:connected(chain(steps,defs))};return n;
  });
  defs.forEach((d,i)=>{if(p.functions[i].steps.length)d.inputs={DO:connected(chain(p.functions[i].steps,defs))};});
  return {languageVersion:0,blocks:[...defs,...roots]};
}
function readSteps(first,defs){
  const list=[];
  for(let b=first;b;b=b.getNextBlock()){
    const op=registered.get(b.type),a=action(op);
    for(const k of Object.keys(a)){
      if(k==='op')continue;
      if(k==='steps'){a.steps=readSteps(b.getInputTargetBlock('DO'),defs);continue;}
      if(op==='moveTo'){
        const v=b.getInputTargetBlock(k.toUpperCase());if(!v)throw Error('「移到座標」需要接上 X 和 Y。');
        const key=registered.get(v.type);a[k]=key==='number'?Number(v.getFieldValue('value')):key;continue;
      }
      const value=b.getFieldValue(k);
      if(k==='fn'){a.fn=defs.findIndex(d=>d.id===value);if(a.fn<0)throw Error('請為「執行積木」選擇一個已定義的積木。');}
      else a[k]=nums.has(k)?Number(value):value;
    }
    list.push(a);
  }
  return list;
}
function collisionFields(b){
  const first=b.getFieldValue('first'),second=b.getFieldValue('second');
  const previous=legacyPairs[b.data];
  if(previous&&previous[0]===first&&previous[1]===second)return {on:b.data};
  return {first,second};
}
function upgradeEvent(root){
  const old=registered.get(root.type)?.slice(1),pair=legacyPairs[old];
  if(!pair||old==='stomp')return root;
  return {...root,type:type('@collision'),data:old,fields:{first:pair[0],second:pair[1]}};
}
function readProgram(ws){
  const top=ws.getTopBlocks(true),defs=top.filter(b=>b.type===type('function'));
  const rules=top.filter(b=>registered.get(b.type)?.startsWith('@')).map(b=>({on:registered.get(b.type).slice(1),when:'always',...(b.type===type('@collision')?collisionFields(b):{}),ms:Number(b.getFieldValue('ms')||1000),steps:readSteps(b.getInputTargetBlock('DO'),defs)}));
  const functions=defs.map(b=>({name:b.getFieldValue('name'),steps:readSteps(b.getInputTargetBlock('DO'),defs)}));
  return {rules,functions};
}
function toolEntry(key){
  const entry={kind:'block',type:type(key)};
  if(key==='moveTo')entry.inputs={X:{shadow:coord('touchX')},Y:{shadow:coord('touchY')}};
  return entry;
}
export function createEditor(host,changed,art){
  artEditor=art;
  const toolbox={kind:'categoryToolbox',contents:categories.map(([id,name,icon,keys])=>({kind:'category',name,colour:colors[id],cssConfig:{icon:'bp-icon bp-'+id},contents:keys.map(toolEntry)}))};
  toolbox.contents[0].contents.unshift({kind:'button',text:'＋ 畫新角色',callbackKey:'DRAW_ROLE'},{kind:'button',text:'＋ 畫動作造型',callbackKey:'DRAW_POSE'});
  toolbox.contents.find(c=>c.name==='場景').contents.unshift({kind:'button',text:'畫場景',callbackKey:'DRAW_SCENE'});
  toolbox.contents.find(c=>c.name==='變數').contents.unshift({kind:'button',text:'＋ 建立新變數',callbackKey:'NEW_VAR'});
  const scratchTheme=B.Theme.defineTheme('blockpoke_scratch',{
    base:B.Themes.Zelos,
    startHats:true,
    componentStyles:{
      workspaceBackgroundColour:'#fffdf9',
      toolboxBackgroundColour:'#fcf7ec',
      toolboxForegroundColour:'#3a2b1f',
      flyoutBackgroundColour:'#f8f2e4',
      flyoutForegroundColour:'#3a2b1f',
      flyoutOpacity:0.98,
      scrollbarColour:'#d4c1a1',
      insertionMarkerColour:'#3a2b1f',
      insertionMarkerOpacity:0.25
    }
  });
  const ws=B.inject(host,{renderer:'zelos',theme:scratchTheme,toolbox,toolboxPosition:'start',media:'./vendor/blockly/media/',sounds:false,trashcan:true,comments:false,disable:false,
    grid:{spacing:20,length:2,colour:'#dfd1b7',snap:false},move:{scrollbars:true,drag:true,wheel:true},zoom:{controls:false,wheel:false,startScale:0.96,maxScale:1.6,minScale:.48,scaleSpeed:1.15}});
  ws.registerButtonCallback('DRAW_ROLE',()=>art.open(null));
  ws.registerButtonCallback('DRAW_POSE',()=>art.pose(null));
  ws.registerButtonCallback('DRAW_SCENE',()=>art.scene());
  ws.registerButtonCallback('NEW_VAR',()=>{
    const name=(art.addVar?art.addVar():window.prompt('輸入新變數名稱（例如：連擊、速度、關卡）',''))?.trim().slice(0,20);
    if(!name)return;
    if(!projectVars.includes(name)){
      if(projectVars.length>=32)return;
      projectVars.push(name);
    }
    if(current){current.variables=[...new Set([...(current.variables||[]),name])].slice(0,32);}
    ws.getToolbox()?.refreshSelection();
    previous=undefined;
    commit();
  });
  function placeRole(id,x,y){
    let start=ws.getBlocksByType(type('@start'),false)[0];
    if(!start){start=ws.newBlock(type('@start'));start.initSvg();start.render();const bounds=ws.getBlocksBoundingBox();start.moveBy(16,bounds.bottom+18);}
    let tail=start.getInput('DO').connection;
    while(tail.targetBlock())tail=tail.targetBlock().nextConnection;
    const actor=ws.newBlock(type('createActor'));actor.setFieldValue(id,'role');actor.setFieldValue(x,'x');actor.setFieldValue(y,'y');
    actor.initSvg();tail.connect(actor.previousConnection);actor.render();commit();
  }
  let current,previous,enabled=false;
  function commit(){
    if(!enabled||!current)return;
    const layout=B.serialization.workspaces.save(ws).blocks||{languageVersion:0,blocks:[]};
    const serialized=JSON.stringify(layout);if(serialized===previous)return;
    previous=serialized;
    try{changed(layout,readProgram(ws));}catch(e){changed(layout,null,e.message);}
  }
  ws.addChangeListener(e=>{if(e.type===B.Events.VIEWPORT_CHANGE)document.getElementById('zoomLabel').textContent=Math.round(ws.scale*100)+'%';if(!e.isUiEvent&&!ws.isDragging())commit();});
  function open(p){
    const viewport=current===p?{x:ws.scrollX,y:ws.scrollY}:null;
    enabled=false;current=p;prepareRoles(p);projectRoles=p.roles;
    const usedVars=[];
    const collect=list=>{for(const a of list||[]){if(a.name&&['variable','increment','condition'].includes(a.op))usedVars.push(a.name);if(a.steps)collect(a.steps);}};
    for(const r of p.rules||[]){if(r.name)usedVars.push(r.name);collect(r.steps);}
    for(const f of p.functions||[])collect(f.steps);
    const collectLayout=b=>{
      if(!b)return;
      if(b.fields?.name&&['bp_variable','bp_increment','bp_condition'].includes(b.type))usedVars.push(b.fields.name);
      for(const c of [...Object.values(b.inputs||{}),b.next].filter(Boolean)){collectLayout(c.block);collectLayout(c.shadow);}
    };
    for(const b of p.blockLayout?.blocks||[])collectLayout(b);
    projectVars=[...new Set(['能量','金幣','速度',...(p.variables||[]),...usedVars])].slice(0,32);
    B.Events.disable();
    try{
      ws.clear();const saved=p.blockLayout;
      const source=saved||fromProject(p);
      let states=source.blocks||[];
      if(!states.some(b=>b.type===type('heroDesign'))){
        states=[{type:type('heroDesign'),x:16,y:18},...states.map(b=>saved?{...b,y:(b.y||0)+68}:b)];
      }
      const ordered=[...states].sort((a,b)=>Number(b.type===type('function'))-Number(b.type===type('function')));
      for(const state of ordered)B.serialization.blocks.append(upgradeEvent(state),ws);
      B.renderManagement.finishQueuedRenders();
      const stacks=ws.getTopBlocks(true);
      const oldColumn=stacks.every((block,i)=>{
        const {x,y}=block.getRelativeToSurfaceXY();
        if(Math.abs(x-26)>=1)return false;
        if(!i)return Math.abs(y-28)<2;
        const previous=stacks[i-1],gap=y-previous.getRelativeToSurfaceXY().y;
        const migratedGesture=['drag','leftSide','rightSide','up'].some(event=>previous.type===type('@'+event));
        return Math.abs(gap-previous.getHeightWidth().height-26)<2||(migratedGesture&&gap===145);
      });
      if(!saved||oldColumn){
        if(!saved){const rank=b=>b.type===type('heroDesign')?-1:Number(b.type===type('function'));stacks.sort((a,b)=>rank(a)-rank(b));}
        const width=ws.getMetrics().viewWidth/ws.scale;
        let x=16,y=18,rowHeight=0;
        for(const b of stacks){
          const size=b.getHeightWidth();
          if(x>16&&x+size.width+16>width){x=16;y+=rowHeight+18;rowHeight=0;}
          const pos=b.getRelativeToSurfaceXY();
          b.moveBy(x-pos.x,y-pos.y);
          rowHeight=Math.max(rowHeight,size.height);
          x+=size.width+18;
        }
      }
      ws.clearUndo();ws.scroll(viewport?.x||0,viewport?.y||0);ws.getToolbox()?.clearSelection();
      previous=undefined;
    }finally{B.Events.enable();enabled=true;}
  }
  new ResizeObserver(()=>B.svgResize(ws)).observe(host);
  return {open,commit,placeRole,updateArt:()=>ws.getAllBlocks(false).forEach(b=>b.updateArt?.()),undo:redo=>ws.undo(redo),zoom:delta=>ws.zoomCenter(delta),resize:()=>B.svgResize(ws),percent:()=>Math.round(ws.scale*100)};
}
