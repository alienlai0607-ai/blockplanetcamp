import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync,spawn} from 'node:child_process';
import {PAGE_W,PAGE_H,PAGE_BYTES,crc32,packPage,unpackPage,inkCount,wrapText,fitText,makeCard,decodeName,parseRoster,missingFrom,CastConnection} from '../classcast/cast.js';

test('CRC-32 matches the IEEE check value used by the handheld',()=>{
 assert.equal(crc32(new TextEncoder().encode('123456789')),0xcbf43926);
 assert.equal(crc32(new Uint8Array(0)),0);
});

test('a clue picture packs LSB-first, row-major, and treats transparent as paper',()=>{
 const rgba=new Uint8ClampedArray(PAGE_W*PAGE_H*4).fill(255);
 const ink=(x,y,r=0,g=0,b=0,a=255)=>rgba.set([r,g,b,a],(y*PAGE_W+x)*4);
 ink(0,0);ink(7,0);ink(8,0);ink(199,79);ink(3,1,200,200,200);ink(4,1,0,0,0,0);ink(5,1,0,0,0,200);
 const bits=packPage(rgba);
 assert.equal(bits.length,PAGE_BYTES);assert.equal(bits[0],0b10000001);assert.equal(bits[1],1);assert.equal(bits[PAGE_BYTES-1],0x80);
 const dots=unpackPage(bits);
 assert.equal(dots[PAGE_W+3],0,'light grey stays paper');assert.equal(dots[PAGE_W+4],0,'transparent stays paper');assert.equal(dots[PAGE_W+5],1,'mostly opaque black is ink');
 assert.equal(inkCount(bits),5);
 assert.throws(()=>packPage(rgba,100,80),RangeError);assert.throws(()=>packPage(rgba.subarray(4)),RangeError);assert.throws(()=>unpackPage(new Uint8Array(10)),RangeError);
});

test('clue text wraps by measured width, keeps teacher line breaks, and reports what cannot fit',()=>{
 const measure=s=>[...s].reduce((w,c)=>w+(c.charCodeAt(0)>255?10:5),0); // CJK 10, Latin 5
 assert.deepEqual(wrapText('有一棵樹把房子吃掉了',measure,50),['有一棵樹把','房子吃掉了']);
 assert.deepEqual(wrapText('第一行\n\n第三行',measure,100),['第一行','','第三行']);
 assert.deepEqual(wrapText('搭 Bus99 到安平',measure,45),['搭 Bus99','到安平'],'a Latin word is not split when it can move down');
 assert.deepEqual(wrapText('ABCDEFGHIJKLMNOP',measure,40),['ABCDEFGHIJKLMNOP'],'an unbreakable word stays whole and is reported by fitText');
 assert.deepEqual(wrapText('  \n線索\n  ',measure,100),['線索']);
 assert.deepEqual(wrapText('它的根沿著磚牆，往海',measure,70),['它的根沿著磚','牆，往海'],'a comma never starts a line');
 assert.deepEqual(wrapText('搭公車到「安平」附近',measure,50),['搭公車到','「安平」附','近'],'an opening quote never ends a line');
 assert.deepEqual(wrapText('好。。',measure,10),['好','。','。'],'degenerate widths still terminate');
 const at=(s,size)=>measure(s)*size/10;
 const short=fitText('安平',at);assert.equal(short.size,30);assert.equal(short.fits,true);assert.deepEqual(short.lines,['安平']);
 const medium=fitText('有一棵樹把房子吃掉了它在哪裡呢請抬頭找找看',at);assert.equal(medium.fits,true);assert.ok(medium.size<30&&medium.lines.length*medium.lineHeight<=PAGE_H-4);
 const long=fitText('字'.repeat(120),at);assert.equal(long.fits,false);assert.equal(long.size,14);
 assert.equal(fitText('ABCDEFGHIJKLMNOPQRSTUVWXYZABCDEFGHIJKLMNOPQRSTUVWXYZ',at).fits,false);
});

test('cards, trainer names and class lists are validated before anything is sent',()=>{
 const page=new Uint8Array(PAGE_BYTES);page[5]=9;
 const card=makeCard([page,page],{day:3,now:1800000000123});
 assert.equal(card.pages,2);assert.equal(card.bytes.length,4000);assert.equal(card.issued,1800000000);assert.equal(card.crc,crc32(card.bytes));assert.ok(card.castId>0&&card.castId<=0xffffffff);
 assert.notEqual(makeCard([page]).castId,makeCard([page]).castId);
 for(const bad of [[],[page,page,page,page],[new Uint8Array(10)],[[1,2,3]]])assert.throws(()=>makeCard(bad),RangeError);
 assert.throws(()=>makeCard([page],{day:10}),RangeError);assert.throws(()=>makeCard([page],{day:1.5}),RangeError);
 assert.equal(decodeName('e5b08fe6988e'),'小明');assert.equal(decodeName('-'),'');assert.equal(decodeName('ff'),'','invalid UTF-8 becomes an unnamed handheld');
 assert.equal(decodeName('61e280ae62'),'ab','direction-override characters are removed');assert.equal(decodeName('zz'),'');assert.equal(decodeName('6'.repeat(66)),'');
 assert.deepEqual(parseRoster('小明\n 小華 ,小明，Ａmy\n\n'),['小明','小華','Ａmy']);
 assert.deepEqual(missingFrom(['小明','小華','Amy','Bob'],[{name:' 小華'},{name:'ａｍｙ'},{name:''}]),['小明','Bob']);
});

test('browser publishes through the real C++ command parser: resume, roster, busy screen, corruption',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'classcast-'));let child,client;
 try{
  const device=new URL('../device/classcast/',import.meta.url).pathname;
  await writeFile(join(dir,'host.cpp'),`#include "class_cast_usb.h"
#include <iostream>
#include <string>
using namespace ClassCast;
struct Host:UsbHost{bool free=true,on=false;uint8_t scratch[MAX_BYTES],image[MAX_BYTES];Card card;uint32_t seconds=0;Sender tx;
 bool screenFree()override{return free;}uint8_t*uploadBuffer()override{return scratch;}
 bool startBroadcast(const Card&c,const uint8_t*img,uint32_t s)override{memcpy(image,img,c.bytes);card=c;seconds=s;on=tx.start(image,c,0,s*1000);return on;}
 void stopBroadcast()override{on=false;tx.stop();}bool broadcasting()override{return on;}uint32_t broadcastCast()override{return card.castId;}uint32_t leftSeconds()override{return on?seconds:0;}
 unsigned seenCount()override{return tx.seen();}bool seenAt(unsigned i,Sender::Seen&o)override{if(i>=tx.seen())return false;o=tx.seenAt(i);return true;}};
int main(){Host host;Usb usb;std::string line;char out[200];while(std::getline(std::cin,line)){
 std::string head=line.substr(0,11);
 if(line.find(" HELLO")!=std::string::npos)std::cout<<head<<" INFO protocol=1 board=waveshare-175g fw=1.18-WSdev23-classcast max=65536 chunk=256 storage=ready size=0 crc=00000000 generation=0 bgmode=window capabilities=backgrounds,"<<(line.find("OLD")==std::string::npos?"classcast-v1":"time-v1")<<std::endl;
 else if(line.find(" TESTBUSY")!=std::string::npos){host.free=false;std::cout<<head<<" TEST ok"<<std::endl;}
 else if(line.find(" TESTIDLE")!=std::string::npos){host.free=true;std::cout<<head<<" TEST ok"<<std::endl;}
 else if(line.find(" TESTEND")!=std::string::npos){host.on=false;std::cout<<head<<" TEST ok"<<std::endl;}
 else if(line.find(" TESTSUM")!=std::string::npos){std::cout<<head<<" TEST "<<crc32(host.image,host.card.bytes)<<" "<<unsigned(host.card.pages)<<" "<<unsigned(host.card.day)<<" "<<host.card.issued<<" "<<host.seconds<<std::endl;}
 else if(line.find(" TESTACK ")!=std::string::npos){ // TESTACK <last mac byte> <name>
  std::string rest=line.substr(line.find(" TESTACK ")+9);uint8_t mac[6]={2,0,0,0,0,uint8_t(std::stoi(rest))};std::string name=rest.find(' ')==std::string::npos?"":rest.substr(rest.find(' ')+1);
  Packet a;a.type=Ack;a.castId=host.card.castId;a.dataLen=uint8_t(name.size());memcpy(a.data,name.data(),name.size());host.tx.receive(mac,a);std::cout<<head<<" TEST ok"<<std::endl;}
 else if(usb.handle(line.c_str(),host,out,sizeof out)){if(out[0])std::cout<<out<<std::endl;}
 else std::cout<<head<<" ERR invalid_command"<<std::endl;
 }return 0;}
`);
  execFileSync('c++',['-std=c++17','-O1','-fsanitize=address,undefined','-fno-omit-frame-pointer','-I'+device,join(dir,'host.cpp'),'-o',join(dir,'host')],{timeout:60000});
  child=spawn(join(dir,'host'),[],{stdio:['pipe','pipe','pipe']});let errors='';child.stderr.on('data',b=>{errors+=b;});
  let stream,closed=false,output='',dropAck=1,dropReady=1,sentLines=[];
  const port={async open(){},async setSignals(){},async close(){closed=true;child.stdin.end();},readable:new ReadableStream({start(c){stream=c;},cancel(){closed=true;}}),writable:new WritableStream({write(bytes){sentLines.push(new TextDecoder().decode(bytes));child.stdin.write(bytes);}})};
  child.stdout.on('data',bytes=>{output+=bytes.toString();let at;while((at=output.indexOf('\n'))>=0){const line=output.slice(0,at+1);output=output.slice(at+1);
   if(dropAck&&line.includes(' CAST ack 512')){dropAck--;continue;}           // a lost reply mid-upload
   if(dropReady&&line.includes(' CAST ready ')){dropReady--;continue;}        // and at the very start
   if(!closed)stream.enqueue(new TextEncoder().encode(line));}});
  client=new CastConnection(port,{timeout:3000});const info=await client.open();client.timeout=400;
  assert.equal(info.board,'waveshare-175g');assert.equal(client.castReady,true);
  assert.deepEqual(await client.castStatus(),{on:false,seen:0,left:0,castId:'00000000'});

  const pages=[0,1,2].map(n=>{const p=new Uint8Array(PAGE_BYTES);for(let i=0;i<p.length;i++)p[i]=(i*31+n*7)&255;return p;});
  const card=makeCard(pages,{day:2,now:1800000000000});const progress=[];
  assert.equal(await client.publish(card,{seconds:120,onProgress:p=>progress.push(p.phase+':'+p.done)}),card.castId.toString(16).padStart(8,'0'));
  assert.equal(dropAck,0);assert.equal(dropReady,0);assert.equal(progress.at(-1),'broadcasting:6000');assert.ok(progress.includes('sending:6000'));
  // The handheld holds byte-for-byte what the browser drew, and both sides agree on the CRC.
  const sum=await client.request('TESTSUM',kind=>kind==='TEST');assert.equal(sum.body,`${card.crc} 3 2 1800000000 120`);
  assert.ok(sentLines.every(l=>l.length<=600),'every USB line fits the handheld line buffer');

  await client.request('TESTACK 1 \u5c0f\u660e',kind=>kind==='TEST');await client.request('TESTACK 2 Amy',kind=>kind==='TEST');await client.request('TESTACK 3',kind=>kind==='TEST');
  let roster=await client.roster();
  assert.equal(roster.on,true);assert.equal(roster.seen,3);assert.equal(roster.left,120);
  assert.deepEqual(roster.list,[{mac:'020000000001',name:'小明'},{mac:'020000000002',name:'Amy'},{mac:'020000000003',name:''}]);
  await client.request('TESTACK 4 Bob',kind=>kind==='TEST');const asked=sentLines.length;
  roster=await client.roster(roster.list);assert.equal(roster.list.length,4);assert.equal(roster.list[3].name,'Bob');
  assert.equal(sentLines.length-asked,2,'only the new handheld is read back');
  assert.deepEqual(missingFrom(['小明','Amy','Bob','小華'],roster.list),['小華']);
  await assert.rejects(client.who(9),{code:'invalid_index'});

  // Publishing again while on air replaces the card and clears the roll call.
  const second=makeCard([pages[1]],{day:3,now:1800000100000});
  await client.publish(second,{seconds:60});assert.equal((await client.roster()).seen,0);
  assert.equal(await client.stopCast(),0);assert.equal((await client.castStatus()).on,false);

  // Handheld is on another screen: the teacher gets a plain-language reason and nothing is broadcast.
  await client.request('TESTBUSY',kind=>kind==='TEST');
  await assert.rejects(client.publish(makeCard([pages[2]],{day:4}),{seconds:60}),e=>e.code==='game_busy'&&/首頁/.test(e.message));
  assert.equal((await client.castStatus()).on,false);
  await client.request('TESTIDLE',kind=>kind==='TEST');

  // A card whose bytes do not match its CRC is refused by the handheld itself.
  const forged=makeCard([pages[0]],{day:1});forged.crc^=1;
  await assert.rejects(client.publish(forged,{seconds:60}),e=>e.code==='invalid_package'&&/損壞/.test(e.message));
  assert.equal((await client.castStatus()).on,false);
  await assert.rejects(client.publish(card,{seconds:4}),{code:'invalid_time'});await assert.rejects(client.publish(card,{seconds:601}),{code:'invalid_time'});
  await client.publish(makeCard([pages[0]],{day:1}),{seconds:5});assert.equal((await client.castStatus()).left,5);
  assert.equal(errors,'');
 }finally{try{await client?.close();}catch{}child?.kill();await rm(dir,{recursive:true,force:true});}
});

test('a handheld without classcast-v1 is refused before any line is sent',async()=>{
 let stream;const sent=[];
 const port={async open(){},async setSignals(){},async close(){},readable:new ReadableStream({start(c){stream=c;}}),writable:new WritableStream({write(bytes){const line=new TextDecoder().decode(bytes);sent.push(line);
  if(line.includes('HELLO'))stream.enqueue(new TextEncoder().encode(line.slice(0,11)+' INFO protocol=1 board=waveshare-175g fw=1.18-WSdev22-arcade-round max=65536 chunk=256 storage=ready size=0 crc=00000000 generation=0 capabilities=backgrounds,time-v1\n'));}})};
 const client=new CastConnection(port,{timeout:500});await client.open();assert.equal(client.castReady,false);
 const before=sent.length;await assert.rejects(client.publish(makeCard([new Uint8Array(PAGE_BYTES).fill(1)]),{seconds:60}),{code:'incompatible'});
 assert.equal(sent.length,before);await client.close();
});
