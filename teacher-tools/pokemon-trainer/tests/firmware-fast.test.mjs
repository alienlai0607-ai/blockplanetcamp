import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {loadFirmware,FirmwareInstaller,FLASH_BYTES} from '../firmware.js';

const localFetch=async url=>{
  const bytes=await readFile(url);
  return {
    ok:true,
    json:async()=>JSON.parse(bytes.toString()),
    arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),
  };
};

const waveshareRelease=await loadFirmware(localFetch,'waveshare-175g');

function makeFixture({board='waveshare-175g',corruptMd5AfterWrite=false,factoryPartition=false,wrongBoard=false}={}){
  const flash=new Uint8Array(FLASH_BYTES).fill(255);
  if(!factoryPartition)flash.set(waveshareRelease.images[1].data,0x8000);
  flash.set(new TextEncoder().encode(wrongBoard?'1.18-SWdev18-custom':'1.18-WSdev25-questbook'),0x10700);
  flash.fill(0x5a,0x9000,0xe000);
  flash.fill(0x7c,0x610000,0x633000);

  let readBytesTotal=0,disconnected=false;
  const writes=[],phases=[],signals=[];
  const transport={
    async disconnect(){disconnected=true;},
    async setDTR(v){signals.push(['DTR',v]);},
    async setRTS(v){signals.push(['RTS',v]);},
  };
  const loader={
    IS_STUB:true,
    secureDownloadMode:false,
    chip:{CHIP_NAME:'ESP32-S3',readMac:async()=>'aa:bb:cc:11:22:33'},
    async detectChip(){},
    async getSecurityInfo(){return {flashCryptCnt:0,parsedFlags:{}};},
    async runStub(){},
    async detectFlashSize(){return '16MB';},
    async readFlash(address,size){
      readBytesTotal+=size;
      return flash.slice(address,address+size);
    },
    async flashMd5sum(address,size){
      if(corruptMd5AfterWrite&&writes.length&&address===0x10000)return '0'.repeat(32);
      return createHash('md5').update(flash.subarray(address,address+size)).digest('hex');
    },
    async writeFlash(options){
      writes.push(options);
      if(options.eraseAll)flash.fill(255);
      for(const f of options.fileArray){
        assert.equal(options.calculateMD5Hash(f.data),createHash('md5').update(f.data).digest('hex'));
        flash.set(f.data,f.address);
      }
    },
    async after(){signals.push(['AFTER_HARD_RESET',true]);},
  };
  const installer=new FirmwareInstaller({
    board,
    load:async()=>waveshareRelease,
    loaderFactory:async()=>({loader,transport}),
    persist:async()=>{},
    progress:(phase,p)=>phases.push([phase,p]),
  });
  return {installer,flash,writes,phases,signals,readBytesTotal:()=>readBytesTotal,disconnected:()=>disconnected};
}

test('fast update skips 16 MB readback, writes all 4 binaries, verifies MD5 + NVS/art preservation, and pulses ESP32-S3 RTS hard reset',async()=>{
  const f=makeFixture();
  const nvsBefore=f.flash.slice(0x9000,0xe000);
  const artBefore=f.flash.slice(0x610000,0x633000);

  const rec=await f.installer.connect({},{mode:'update',boardConfirmed:true,fast:true});
  assert.equal(rec.fast,true);
  assert.equal(rec.board,'waveshare-175g');
  assert(f.readBytesTotal()<20000,`expected <20KB read in fast mode, got ${f.readBytesTotal()}`);

  const result=await f.installer.install();
  assert.equal(result.version,waveshareRelease.manifest.version);
  assert.equal(result.md5Verified,true);
  assert.equal(result.fast,true);
  assert.equal(f.writes.length,1);
  assert.equal(f.writes[0].eraseAll,false);
  assert.deepEqual(f.flash.subarray(0x9000,0xe000),nvsBefore);
  assert.deepEqual(f.flash.subarray(0x610000,0x633000),artBefore);
  assert.deepEqual(f.flash.subarray(0x10000,0x10000+waveshareRelease.images[3].data.length),waveshareRelease.images[3].data);
  assert.deepEqual(f.signals,[['DTR',false],['RTS',true],['RTS',false]]);
  assert(f.disconnected());
});

test('fast update detects factory partition mismatch with PARTITION_MISMATCH code and refuses StopWatch boards',async()=>{
  const factory=makeFixture({factoryPartition:true});
  await assert.rejects(
    factory.installer.connect({},{mode:'update',boardConfirmed:true,fast:true}),
    err=>err.code==='PARTITION_MISMATCH'&&/首次安裝/.test(err.message)
  );
  assert.equal(factory.writes.length,0);
  assert(factory.disconnected());

  const wrong=makeFixture({wrongBoard:true});
  await assert.rejects(
    wrong.installer.connect({},{mode:'update',boardConfirmed:true,fast:true}),
    /另一款板型/
  );
  assert.equal(wrong.writes.length,0);
});

test('fast install mode erases factory board only after eraseConfirmed and verifies all 4 images',async()=>{
  const f=makeFixture({factoryPartition:true});
  await f.installer.connect({},{mode:'install',boardConfirmed:true,fast:true});
  await assert.rejects(f.installer.install({eraseConfirmed:false}),/確認/);
  assert.equal(f.writes.length,0);

  const res=await f.installer.install({eraseConfirmed:true});
  assert.equal(res.version,waveshareRelease.manifest.version);
  assert.equal(f.writes[0].eraseAll,true);
  assert(f.flash.subarray(0x9000,0xe000).every(x=>x===255));
  assert.deepEqual(f.signals,[['DTR',false],['RTS',true],['RTS',false]]);
});

test('fast mode refuses to report success if post-write MD5 verification fails',async()=>{
  const f=makeFixture({corruptMd5AfterWrite:true});
  await f.installer.connect({},{mode:'update',boardConfirmed:true,fast:true});
  await assert.rejects(f.installer.install(),/校驗碼/);
  assert(!f.phases.some(([phase])=>phase==='verified'));
  assert(f.disconnected());
});
