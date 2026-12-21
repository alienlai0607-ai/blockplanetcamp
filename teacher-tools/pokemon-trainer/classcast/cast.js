// BlockPoke 課堂廣播：老師端邏輯（不碰畫面，可在 Node 測試）。
// 線索文字由瀏覽器畫成 200×80 的 1-bit 點陣圖，經 USB 交給發射台，再由發射台用 ESP-NOW 廣播。
import {ArtworkConnection,DeviceError,newToken} from '../usb.js?v=10';

export const PAGE_W=200,PAGE_H=80,PAGE_BYTES=PAGE_W*PAGE_H/8,MAX_PAGES=3;
export const MIN_SECONDS=5,MAX_SECONDS=600;

const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const hex8=n=>(n>>>0).toString(16).padStart(8,'0');
const TABLE=(()=>{const t=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[i]=c>>>0;}return t;})();
export function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=TABLE[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}

// RGBA（白底深字）→ 一頁點陣。位元順序與掌機一致：第 i 個像素在 bytes[i>>3] 的第 (i&7) 位元。
export function packPage(rgba,width=PAGE_W,height=PAGE_H,threshold=140){
  if(width!==PAGE_W||height!==PAGE_H||rgba.length!==width*height*4)throw new RangeError('線索圖必須是 200×80。');
  const out=new Uint8Array(PAGE_BYTES);
  for(let i=0;i<width*height;i++){
    const r=rgba[i*4],g=rgba[i*4+1],b=rgba[i*4+2],a=rgba[i*4+3];
    const light=(r*299+g*587+b*114)/1000*(a/255)+255*(1-a/255); // 透明視為白底
    if(light<threshold)out[i>>3]|=1<<(i&7);
  }
  return out;
}
export function unpackPage(bits){
  if(bits.length!==PAGE_BYTES)throw new RangeError('頁面長度不符。');
  const out=new Uint8Array(PAGE_W*PAGE_H);
  for(let i=0;i<out.length;i++)out[i]=bits[i>>3]>>(i&7)&1;
  return out;
}
export const inkCount=bits=>{let n=0;for(const b of bits)for(let v=b;v;v&=v-1)n++;return n;};

const CLOSERS=/^[，。、！？；：」』）》〉】…,.!?;:)\]]$/u,OPENERS=/^[「『（《〈【(\[]$/u;
// 依量測函式斷行。保留老師自己按的換行；中文逐字斷、英文數字盡量整個詞不拆。
export function wrapText(text,measure,maxWidth){
  const lines=[];
  for(const raw of String(text).replace(/\r/g,'').split('\n')){
    const units=raw.trim().match(/[A-Za-z0-9]+|\s+|[\s\S]/gu)||[];
    let line='';
    for(const unit of units){
      if(measure(line+unit)<=maxWidth||!line.trim()){line+=unit;continue;}
      // 避頭尾：句讀與下引號不放行首，上引號不留行尾，改帶著前一個字一起換行。
      let carry='';
      const chars=[...line.trimEnd()];
      if(CLOSERS.test(unit)&&chars.length>1)carry=chars.pop();
      while(chars.length>1&&OPENERS.test(chars[chars.length-1]))carry=chars.pop()+carry;
      lines.push(chars.join('').trimEnd());line=carry+(/^\s+$/.test(unit)?'':unit);
    }
    lines.push(line.trimEnd());
  }
  while(lines.length&&!lines[lines.length-1])lines.pop();
  while(lines.length&&!lines[0])lines.shift();
  return lines;
}
// 從大到小找出放得下的字級；都放不下時回報 fits:false（畫面會提醒老師縮短）。
export function fitText(text,measureAt,{sizes=[30,26,22,19,16,14],width=PAGE_W-8,height=PAGE_H-4}={}){
  let last=null;
  for(const size of sizes){
    const lineHeight=Math.round(size*1.12),lines=wrapText(text,s=>measureAt(s,size),width);
    last={size,lineHeight,lines,fits:lines.length*lineHeight<=height&&lines.every(l=>measureAt(l,size)<=width)};
    if(last.fits)return last;
  }
  return last;
}

export function makeCard(pages,{day=0,now=Date.now(),castId}={}){
  if(!Array.isArray(pages)||pages.length<1||pages.length>MAX_PAGES)throw new RangeError('線索要有 1 到 3 頁。');
  if(!Number.isInteger(day)||day<0||day>9)throw new RangeError('天數要在 0 到 9 之間。');
  const bytes=new Uint8Array(pages.length*PAGE_BYTES);
  pages.forEach((p,i)=>{if(!(p instanceof Uint8Array)||p.length!==PAGE_BYTES)throw new RangeError('頁面長度不符。');bytes.set(p,i*PAGE_BYTES);});
  let id=castId;
  while(!id)id=crypto.getRandomValues(new Uint32Array(1))[0]; // 0 代表「沒有卡片」
  return {bytes,pages:pages.length,day,castId:id>>>0,issued:Math.floor(now/1000)>>>0,crc:crc32(bytes)};
}

export function decodeName(nameHex){
  if(!nameHex||nameHex==='-')return '';
  if(!/^(?:[0-9a-f]{2}){1,32}$/i.test(nameHex))return '';
  const bytes=Uint8Array.from(nameHex.match(/../g),h=>parseInt(h,16));
  try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f]/g,'').trim();}
  catch{return '';}
}
// 名單比對：全形半形、大小寫、前後空白不影響。
export const normalizeName=s=>String(s).normalize('NFKC').trim().toLowerCase();
export function parseRoster(text){
  const seen=new Set(),out=[];
  for(const part of String(text).split(/[\n,，、;；\t]+/)){const name=part.trim(),key=normalizeName(name);if(key&&!seen.has(key)){seen.add(key);out.push(name);}}
  return out;
}
export function missingFrom(expected,received){
  const got=new Set(received.map(r=>normalizeName(r.name)));
  return expected.filter(name=>!got.has(normalizeName(name)));
}

const castMessages={
  game_busy:'發射台正在其他畫面。請先回到首頁，再按一次發布。',
  radio:'發射台的無線沒有啟動，請重新開機後再試。',
  memory:'發射台記憶體不足，請重新開機後再試。',
  invalid_cast:'線索格式不被這台發射台接受，請更新遊戲系統。',
  invalid_package:'線索在傳到發射台的途中損壞，請再發布一次。',
  incomplete:'線索還沒傳完整，請再發布一次。',
  no_session:'發射台已經忘記這次傳送，請再發布一次。',
  invalid_time:'廣播時間要在 5 到 600 秒之間。',
  invalid_command:'這台發射台還不支援課堂廣播，請先更新遊戲系統。',
};
const explain=error=>error instanceof DeviceError&&castMessages[error.code]?new DeviceError(error.code,castMessages[error.code]):error;

export class CastConnection extends ArtworkConnection {
  async open(){
    const info=await super.open();
    this.castReady=Boolean(info.capabilities?.split(',').includes('classcast-v1'));
    return info;
  }
  async cast(command,accept,options){
    try{return await this.request(`CAST ${command}`,(kind,body)=>kind==='CAST'&&accept(body),options);}
    catch(error){throw explain(error);}
  }
  // 上傳線索並開始廣播。回傳發射台確認的 castId（8 位十六進位）。
  async publish(card,{seconds=90,onProgress=()=>{}}={}){
    if(!this.castReady)throw new DeviceError('incompatible',castMessages.invalid_command);
    if(!Number.isInteger(seconds)||seconds<MIN_SECONDS||seconds>MAX_SECONDS)throw new DeviceError('invalid_time',castMessages.invalid_time);
    if(this.uploading)throw new DeviceError('busy','正在傳送線索。');
    this.uploading=true;this.token=newToken();
    try{
      const begin=await this.cast(`BEGIN ${hex8(card.castId)} ${card.issued} ${card.day} ${card.pages} ${hex8(card.crc)}`,body=>/^ready \d+$/.test(body),{retries:2});
      let offset=Number(begin.body.slice(6));
      if(offset>card.bytes.length)throw new DeviceError('protocol','發射台回應不符，請重新連接。');
      onProgress({phase:'sending',done:offset,total:card.bytes.length});
      while(offset<card.bytes.length){
        const chunk=card.bytes.subarray(offset,offset+256),next=offset+chunk.length;
        await this.cast(`DATA ${offset} ${hex(chunk)}`,body=>body===`ack ${next}`,{retries:2});
        offset=next;onProgress({phase:'sending',done:offset,total:card.bytes.length});
      }
      const started=await this.cast(`START ${seconds}`,body=>body===`on ${hex8(card.castId)}`,{retries:1});
      onProgress({phase:'broadcasting',done:card.bytes.length,total:card.bytes.length});
      return started.body.slice(3);
    }finally{this.uploading=false;}
  }
  async castStatus(){
    const r=await this.cast('STATUS',body=>/^status on=[01] seen=\d+ left=\d+ cast=[0-9a-f]{8}$/.test(body),{retries:1});
    const f=Object.fromEntries(r.body.split(' ').slice(1).map(x=>x.split('=')));
    return {on:f.on==='1',seen:Number(f.seen),left:Number(f.left),castId:f.cast};
  }
  async who(index){
    const r=await this.cast(`WHO ${index}`,body=>new RegExp(`^who ${index} [0-9a-f]{12} (?:-|[0-9a-f]+)$`).test(body),{retries:1});
    const [, ,mac,nameHex]=r.body.split(' ');
    return {mac,name:decodeName(nameHex)};
  }
  // 讀回已回報的掌機。known 是先前讀過的筆數，只補讀新的。
  async roster(known=[]){
    const status=await this.castStatus(),list=known.slice(0,status.seen);
    for(let i=list.length;i<status.seen;i++)list.push(await this.who(i));
    return {...status,list};
  }
  async stopCast(){
    const r=await this.cast('STOP',body=>/^off \d+$/.test(body),{retries:1});
    return Number(r.body.slice(4));
  }
}
