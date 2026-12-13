import {boardProfile} from './boards.js?v=20261211-blockpoke1';
import {ArtworkConnection} from './usb.js?v=10';
import {FirmwareInstaller,latestBackup} from './firmware.js?v=5';

const DEFAULT_OTA_URL='https://blockplanetcamp.com/teacher-tools/pokemon-trainer/firmware/waveshare-175g/ota.json';

export function mountDevicePanel({getArtwork,download,toast}){
  const $=id=>document.getElementById(id),supported=globalThis.isSecureContext&&!!navigator.serial;
  let connection=null,info=null,busy=false,controller=null,installer=null,firmwareBusy=false,backup=null,downloaded=false;
  let diagnosticLines=[];
  try{
    const requested=new URLSearchParams(window.location.search).get('board');
    if(requested){
      const prof=boardProfile(requested);
      if(!$('firmwareBoard').querySelector(`option[value="${prof.id}"]`)){
        const opt=document.createElement('option');opt.value=prof.id;opt.textContent=prof.name;$('firmwareBoard').append(opt);
      }
      $('firmwareBoard').value=prof.id;
    }
  }catch{}

  const selectedBoard=()=>boardProfile($('firmwareBoard').value||'waveshare-175g');
  function showBoard(){
    const board=selectedBoard();
    const isPokki=board.id==='waveshare-175g';
    $('boardConfirmation').textContent=`我確認手上的設備是 ${board.name}。`;
    $('firmwareVersion').textContent=isPokki
      ?'BlockPoke 1.75G 最新旗艦版（75 招獨立特效・六大玩法・Wi-Fi 無線更新）'
      :`${board.name} 專用更新`;
    if($('waveshareHighlights'))$('waveshareHighlights').hidden=!isPokki;
    $('boardDownloadHelp').textContent=board.help;
    $('firmwareSource').href=`./firmware/${board.directory}/source.zip`;
    $('firmwareCredits').href=`./firmware/${board.directory}/TamaPoke-CREDITS.md`;
    if($('firmwareOtaBin'))$('firmwareOtaBin').href=`./firmware/${board.directory}/game.bin`;
  }
  showBoard();
  $('firmwareBoard').addEventListener('change',()=>{if(firmwareBusy||installer?.ready)return;$('confirmStopWatch').checked=false;backup=null;downloaded=false;$('confirmBackup').checked=false;$('confirmErase').checked=false;$('firmwareProgress').hidden=true;firmwareStatus('請勾選確認設備，連接後會先備份與校驗。');showBoard();flashControls();});
  function diagnostic(message){diagnosticLines.push(`${new Date().toISOString()} ${String(message).slice(0,600)}`);diagnosticLines=diagnosticLines.slice(-120);$('firmwareLog').textContent=diagnosticLines.join('\n');$('firmwareDownloadLog').disabled=firmwareBusy||!diagnosticLines.length;}
  const status=(text,error=false)=>{$('usbStatus').textContent=text;$('usbStatus').classList.toggle('error',error);};
  const storageHelp=detail=>/^1\.18-SWdev11-/.test(detail?.fw||'')?'作品尚未寫入。請按左側「安裝／更新 BlockPoke 1.75G 系統」更新到最新版再重新傳送。':'作品儲存區未通過安全檢查，已停止寫入。請保留完整 USB 備份供檢查。';
  const firmwareStatus=(text,error=false)=>{$('firmwareStatus').textContent=text;$('firmwareStatus').classList.toggle('error',error);};
  function controls(){
    const caps=info?.capabilities?.split(',')||[];
    $('usbConnect').disabled=!supported||busy||!!connection||firmwareBusy;
    $('usbSend').disabled=!connection||!info||info.storage==='blocked'||busy||firmwareBusy;
    if($('usbSaveWifi'))$('usbSaveWifi').disabled=!connection||!info||busy||firmwareBusy;
    if($('usbSyncTime'))$('usbSyncTime').disabled=!connection||!info||busy||firmwareBusy||!caps.includes('time-v1');
    $('usbDisconnect').hidden=!connection;$('usbDisconnect').disabled=busy;
    $('usbCancel').hidden=!busy;$('openFirmware').disabled=busy||firmwareBusy;
  }
  function flashControls(){
    $('firmwareConnect').disabled=!supported||firmwareBusy||!!installer?.ready||!$('confirmStopWatch').checked;
    $('firmwareInstall').disabled=firmwareBusy||!installer?.ready||!downloaded||!$('confirmBackup').checked||($('firmwareMode').value==='install'&&!$('confirmErase').checked);
    $('firmwareBackup').disabled=!backup||firmwareBusy;
    $('firmwarePreviousBackup').disabled=firmwareBusy;
    $('firmwareDownloadLog').disabled=firmwareBusy||!diagnosticLines.length;
    $('firmwareClose').disabled=firmwareBusy;
    $('firmwareBoard').disabled=firmwareBusy||!!installer?.ready;
    $('firmwareMode').disabled=firmwareBusy||!!installer?.ready;
    $('confirmStopWatch').disabled=firmwareBusy||!!installer?.ready;
    $('confirmBackup').disabled=firmwareBusy||!downloaded;
    $('confirmErase').disabled=firmwareBusy;
    $('firstInstallNotice').hidden=$('firmwareMode').value!=='install';
  }
  $('usbConnect').addEventListener('click',async()=>{
    if(busy||connection||firmwareBusy||!supported)return;
    busy=true;controls();status('請在瀏覽器視窗選擇你的 BlockPoke 1.75G（USB Serial）。');
    let candidate;
    try{
      const port=await navigator.serial.requestPort();
      candidate=new ArtworkConnection(port,{onDisconnect:()=>{connection=null;info=null;controls();status('BlockPoke 1.75G 已離線，重新接上後可再連接。');}});
      info=await candidate.open();connection=candidate;
      if($('homeBgMode')&&(info.bgmode==='window'||info.bgmode==='full')){
        $('homeBgMode').value=info.bgmode;
        $('homeBgMode').dispatchEvent(new Event('sync'));
      }
      let timeSynced=false;
      if(info.capabilities?.split(',').includes('time-v1')){
        try{await candidate.syncTime(new Date());timeSynced=true;}catch{}
      }
      status(info.storage==='blocked'?storageHelp(info):`已連接 ${boardProfile(info.board).shortName}${timeSynced?' · 已自動校準台灣時間':''}${info.size?' · 已有自繪作品':''}${info.bgmode?` · ${info.bgmode==='full'?'全螢幕基地':'窗景融合'}`:''}`,info.storage==='blocked');
    }catch(error){if(candidate)await candidate.close();connection=null;info=null;status(error.name==='NotFoundError'?'已取消選擇設備。':error.message,true);}
    finally{busy=false;controls();}
  });
  $('usbDisconnect').addEventListener('click',async()=>{if(busy)return;const old=connection;connection=null;info=null;await old?.close();controls();status('已中斷連接，可以拔下 BlockPoke 1.75G。');});
  $('usbSend').addEventListener('click',async()=>{
    if(busy||!connection||!info)return;
    let bytes;try{bytes=getArtwork();}catch(error){toast(error.message);return;}
    if(!bytes)return;const current=connection;controller=new AbortController();busy=true;$('usbCancel').disabled=false;controls();
    try{
      info=await current.upload(bytes,{signal:controller.signal,onProgress:({phase,done,total})=>{
        $('usbProgress').hidden=false;$('usbProgress').value=done/total;
        if(phase==='sending')status(`正在傳送作品到 BlockPoke 1.75G… ${Math.floor(done/total*100)}%`);
        if(phase==='committing'){$('usbProgress').removeAttribute('value');$('usbCancel').disabled=true;status('正在儲存與校驗，請保持連線。');}
      }});
      const wantMode=$('homeBgMode')?.value==='full'?'full':'window';
      if(info.capabilities?.split(',').includes('bgmode-v1')){
        try{info.bgmode=await current.setBgMode(wantMode);}catch{}
      }
      const modeName=(info.bgmode||wantMode)==='full'?'全螢幕基地':'窗景融合';
      status(`作品已寫入並校驗成功！家裡背景已套用「${modeName}」，點窗戶或小鎮可隨時切換。原有進度完整保留。`);toast(`作品已同步到 BlockPoke 1.75G（${modeName}）！`);
    }catch(error){$('usbProgress').hidden=true;if(error.code==='storage_blocked'){if(info)info.storage='blocked';status(storageHelp(info),true);}else status(error.message,true);}
    finally{busy=false;controller=null;controls();}
  });
  $('usbCancel').addEventListener('click',()=>{controller?.abort();$('usbCancel').disabled=true;status('正在取消傳送…');});
  $('homeBgMode')?.addEventListener('change',async()=>{
    if(!connection||!info||busy||firmwareBusy||!info.capabilities?.split(',').includes('bgmode-v1'))return;
    const mode=$('homeBgMode').value==='full'?'full':'window';
    try{info.bgmode=await connection.setBgMode(mode);toast(`BlockPoke 1.75G 已切換為「${info.bgmode==='full'?'全螢幕基地':'窗景融合'}」！`);}
    catch(error){status(error.message,true);}
  });
  $('usbSyncTime')?.addEventListener('click',async()=>{
    if(!connection||!info||busy||firmwareBusy)return;
    busy=true;controls();
    try{
      await connection.syncTime(new Date());
      toast('台灣真實時間已同步到 BlockPoke 1.75G！');
      status('已將目前台灣真實時間寫入 BlockPoke 1.75G 硬體時鐘。');
    }catch(error){status(error.message,true);}
    finally{busy=false;controls();}
  });
  $('usbSaveWifi')?.addEventListener('click',async()=>{
    if(!connection||!info||busy||firmwareBusy)return;
    const ssid=$('wifiSsid')?.value.trim()||'',pass=$('wifiPass')?.value||'',otaUrl=($('wifiOtaUrl')?.value.trim()||DEFAULT_OTA_URL);
    if(!ssid){toast('請先輸入 2.4GHz Wi-Fi 名稱');return;}
    busy=true;controls();
    try{
      await connection.setWifiConfig({ssid,pass,otaUrl});
      toast('Wi-Fi 與無線更新設定已存進 BlockPoke 1.75G！');
      status(`已寫入 Wi-Fi「${ssid}」！現在可在掌機點「秘密基地 → 好友作客 → Wi-Fi 更新」使用。`);
    }catch(error){status(error.message,true);}
    finally{busy=false;controls();}
  });
  $('openFirmware').addEventListener('click',async()=>{
    if(busy||firmwareBusy)return;
    if(info?.board){
      if(!$('firmwareBoard').querySelector(`option[value="${info.board}"]`)){
        const opt=document.createElement('option');opt.value=info.board;opt.textContent=boardProfile(info.board).name;$('firmwareBoard').append(opt);
      }
      $('firmwareBoard').value=info.board;$('confirmStopWatch').checked=false;showBoard();
    }
    const old=connection;connection=null;info=null;await old?.close();controls();
    $('firmwareDialog').showModal();flashControls();
  });
  async function closeFirmware(){if(firmwareBusy)return;await installer?.close();installer=null;backup=null;downloaded=false;$('confirmBackup').checked=false;$('firmwareDialog').close();controls();flashControls();}
  $('firmwareClose').addEventListener('click',closeFirmware);
  $('firmwareDialog').addEventListener('cancel',event=>{event.preventDefault();if(!firmwareBusy)closeFirmware();});
  for(const id of ['confirmStopWatch','confirmBackup','confirmErase','firmwareMode'])$(id).addEventListener('change',flashControls);
  const phases={connecting:'正在辨識 BlockPoke 1.75G…',backup:'正在讀取並備份原系統…',recovering:'USB 讀取中斷，正在重新連接並校驗已讀資料，請保持接線…',checkingBackup:'16 MB 已讀完，正在校驗備份…',ready:'備份已校驗並保存。請下載備份，確認後開始寫入。',writing:'正在寫入最新系統，請勿拔線或關閉分頁…',verifying:'正在讀回校驗系統…',verified:'系統寫入與讀回校驗完成！',failed:'更新未完成。請保留備份，重新進入下載模式後再試。'};
  $('firmwareConnect').addEventListener('click',async()=>{
    if(firmwareBusy||installer?.ready||!supported||!$('confirmStopWatch').checked)return;
    firmwareBusy=true;downloaded=false;backup=null;$('confirmBackup').checked=false;diagnosticLines=[];diagnostic('USB installer read-fix 3 · '+$('firmwareMode').value);$('firmwareProgress').hidden=true;$('firmwareProgress').value=0;flashControls();controls();
    try{
      const port=await navigator.serial.requestPort();
      let lastStep='';
      installer=new FirmwareInstaller({board:selectedBoard().id,log:diagnostic,progress:(phase,p)=>{firmwareStatus(phases[phase]+(['backup','writing','verifying'].includes(phase)?` ${Math.floor(p*100)}%`:''));$('firmwareProgress').hidden=false;$('firmwareProgress').value=p;const step=`${phase} ${Math.floor(p*10)*10}%`;if(step!==lastStep){diagnostic(step);lastStep=step;}}});
      backup=await installer.connect(port,{mode:$('firmwareMode').value,boardConfirmed:$('confirmStopWatch').checked});
      $('firmwareVersion').textContent=`已就緒 · 即將寫入 ${selectedBoard().name} 最新旗艦版`;
    }catch(error){diagnostic(error.message);await installer?.close();installer=null;firmwareStatus(error.name==='NotFoundError'?'已取消選擇設備。':error.message,true);}
    finally{firmwareBusy=false;flashControls();controls();}
  });
  function downloadBackup(record){
    const stamp=record.createdAt.replace(/[^0-9]/g,'').slice(0,14),name=`${boardProfile(record.board).backupName}-backup-${stamp}`;
    download(new Blob([record.bytes],{type:'application/octet-stream'}),name+'.bin');
    firmwareStatus(`已開始下載 ${name}.bin（16 MB）。請確認檔案已存好，再勾選下方確認。`);
  }
  $('firmwareBackup').addEventListener('click',()=>{if(!backup||firmwareBusy)return;downloadBackup(backup);downloaded=true;flashControls();});
  $('firmwarePreviousBackup').addEventListener('click',async()=>{
    try{const previous=await latestBackup();if(!previous){firmwareStatus('這個瀏覽器尚無設備備份。');return;}downloadBackup(previous);}
    catch{firmwareStatus('無法讀取瀏覽器備份，請使用先前下載的備份檔。',true);}
  });
  $('firmwareDownloadLog').addEventListener('click',()=>{if(firmwareBusy||!diagnosticLines.length)return;download(new Blob([diagnosticLines.join('\n')],{type:'text/plain;charset=utf-8'}),selectedBoard().backupName+'-USB-diagnostic.txt');});
  $('firmwareInstall').addEventListener('click',async()=>{
    if($('firmwareInstall').disabled)return;firmwareBusy=true;flashControls();controls();
    try{const result=await installer.install({backupSaved:downloaded&&$('confirmBackup').checked,eraseConfirmed:$('confirmErase').checked});firmwareStatus(`${selectedBoard().name} 最新系統已寫入並通過校驗！請待重新開機後，關閉視窗按「連接 BlockPoke 1.75G」驗證。`);}
    catch(error){diagnostic(error.message);firmwareStatus(error.message+' 若停在黑畫面，請依下方說明重新進入下載模式再試。',true);}
    finally{firmwareBusy=false;flashControls();controls();}
  });
  window.addEventListener('beforeunload',event=>{if(busy||firmwareBusy){event.preventDefault();event.returnValue='';}});
  if(!supported)status('繪圖與積木仍可使用；USB 寫入請用電腦版 Chrome 或 Edge 開啟本網站。');
  controls();flashControls();
}
