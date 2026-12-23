import {boardProfile} from './boards.js?v=20261223-flashfix1';
import {ArtworkConnection} from './usb.js?v=20261223-flashfix1';
import {FirmwareInstaller,latestBackup} from './firmware.js?v=20261223-flashfix1';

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
  const isFastMode=()=>!!$('fastFlashMode')?.checked;
  function showBoard(){
    const board=selectedBoard();
    const isPokki=board.id==='waveshare-175g';
    $('boardConfirmation').textContent=`我確認手上的設備是 ${board.name}。`;
    $('firmwareVersion').textContent=isPokki
      ?'BlockPoke 1.75G 最新旗艦版（任務書・iPhone 老師台・雙晶片 NFC・75 招獨立特效）'
      :`${board.name} 專用更新`;
    if($('waveshareHighlights'))$('waveshareHighlights').hidden=!isPokki;
    $('boardDownloadHelp').textContent=board.help;
    $('firmwareSource').href=`./firmware/${board.directory}/source.zip`;
    $('firmwareCredits').href=`./firmware/${board.directory}/TamaPoke-CREDITS.md`;
    if($('firmwareOtaBin'))$('firmwareOtaBin').href=`./firmware/${board.directory}/game.bin`;
  }
  showBoard();

  function pulseAttention(el){
    if(!el)return;
    el.classList.remove('attention');
    void el.offsetWidth;
    el.classList.add('attention');
    el.scrollIntoView?.({behavior:'smooth',block:'center'});
    setTimeout(()=>el.classList.remove('attention'),1600);
  }

  function clearRecovery(){
    const box=$('firmwareRecoveryBox');
    if(box){box.hidden=true;box.replaceChildren();}
  }

  function diagnostic(message){
    diagnosticLines.push(`${new Date().toISOString()} ${String(message).slice(0,600)}`);
    diagnosticLines=diagnosticLines.slice(-120);
    $('firmwareLog').textContent=diagnosticLines.join('\n');
    $('firmwareDownloadLog').disabled=firmwareBusy||!diagnosticLines.length;
  }

  const status=(text,state=false)=>{
    const el=$('usbStatus');
    el.textContent=text;
    el.classList.toggle('error',state===true||state==='error');
    el.classList.toggle('success',state==='success');
  };
  const storageHelp=detail=>/^1\.18-SWdev11-/.test(detail?.fw||'')?'作品尚未寫入。請按左側「安裝／更新 BlockPoke 1.75G 系統」更新到最新版再重新傳送。':'作品儲存區未通過安全檢查，已停止寫入。請保留完整 USB 備份供檢查。';
  const firmwareStatus=(text,state=false)=>{
    const el=$('firmwareStatus');
    el.textContent=text;
    el.classList.toggle('error',state===true||state==='error');
    el.classList.toggle('success',state==='success');
    if(state!==true&&state!=='error')clearRecovery();
  };

  function showFirmwareSuccess({version,mode,boardName}){
    const summary=`🎉 寫入成功！${boardName} 最新系統（${version}）已寫入並通過校驗！`;
    firmwareStatus(summary,'success');
    toast(`🎉 ${boardName} 系統寫入成功！`);
    const dlg=$('firmwareSuccessDialog');
    if(dlg){
      if($('firmwareSuccessTitle'))$('firmwareSuccessTitle').textContent='寫入成功！';
      if($('firmwareSuccessVersion'))$('firmwareSuccessVersion').textContent=`${boardName} · ${version}`;
      const list=$('firmwareSuccessChecks');
      if(list){
        list.replaceChildren();
        const items=[
          '✔ 韌體寫入與 MD5 安全校驗全部通過',
          mode==='install'?'✔ 全新系統初始化完成':'✔ 遊戲存檔與自繪作品完整保留',
        ];
        for(const text of items){
          const li=document.createElement('li');li.textContent=text;list.append(li);
        }
      }
      if(!dlg.open)dlg.showModal();
    }
  }

  function showFirmwareError(error){
    if(error?.name==='NotFoundError'){
      firmwareStatus('已取消選擇 USB 裝置。如果選單沒看到裝置，請確認使用的是「可傳資料的 USB-C 傳輸線」且已接上電腦。',true);
      return;
    }
    diagnostic(error?.message||String(error));
    if($('firmwareLogDetails'))$('firmwareLogDetails').open=true;
    firmwareStatus(error?.message||'寫入未完成，請確認連線後再試。',true);
    if(error?.code==='PARTITION_MISMATCH'&&$('firmwareRecoveryBox')){
      const box=$('firmwareRecoveryBox');
      box.replaceChildren();
      const btn=document.createElement('button');
      btn.type='button';
      btn.className='button primary full';
      btn.textContent='一鍵切換為「首次安裝（清除並初始化）」模式';
      btn.addEventListener('click',()=>{
        $('firmwareMode').value='install';
        clearRecovery();
        flashControls();
        pulseAttention($('firstInstallNotice'));
        firmwareStatus('已切換為「首次安裝」模式！請勾選確認清除原機資料後，再點一次寫入按鈕。');
      });
      box.append(btn);
      box.hidden=false;
    }
  }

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
    const fast=isFastMode(),isInstall=$('firmwareMode').value==='install';
    const boardChecked=$('confirmStopWatch').checked;
    $('firmwareConnect').disabled=!supported||firmwareBusy||!!installer?.ready||!boardChecked;
    $('firmwareInstall').disabled=firmwareBusy||!installer?.ready||!downloaded||!$('confirmBackup').checked||(isInstall&&!$('confirmErase').checked);
    $('firmwareBackup').disabled=!backup||firmwareBusy;
    $('firmwarePreviousBackup').disabled=firmwareBusy;
    $('firmwareDownloadLog').disabled=firmwareBusy||!diagnosticLines.length;
    $('firmwareClose').disabled=firmwareBusy;
    $('firmwareBoard').disabled=firmwareBusy||!!installer?.ready;
    $('firmwareMode').disabled=firmwareBusy||!!installer?.ready;
    $('confirmStopWatch').disabled=firmwareBusy||!!installer?.ready;
    $('confirmBackup').disabled=firmwareBusy||!downloaded;
    $('confirmErase').disabled=firmwareBusy;
    $('firstInstallNotice').hidden=!isInstall;
    if($('confirmBoardBox'))$('confirmBoardBox').classList.toggle('checked',boardChecked);
    if($('fastFlashMode'))$('fastFlashMode').disabled=firmwareBusy||!!installer?.ready;
    if($('quickFlashSection'))$('quickFlashSection').hidden=!fast;
    if($('fullBackupSection'))$('fullBackupSection').hidden=fast;
    if($('firmwareQuickFlash')){
      $('firmwareQuickFlash').disabled=!supported||firmwareBusy;
      $('firmwareQuickFlash').textContent=firmwareBusy
        ?'正在寫入系統，請勿拔線…'
        :(isInstall?'🚀 一鍵連接並首次安裝系統':'🚀 一鍵連接並寫入系統（保留存檔）');
    }
  }

  $('firmwareBoard').addEventListener('change',()=>{
    if(firmwareBusy||installer?.ready)return;
    $('confirmStopWatch').checked=false;backup=null;downloaded=false;
    $('confirmBackup').checked=false;$('confirmErase').checked=false;
    $('firmwareProgress').hidden=true;
    firmwareStatus('請勾選確認設備後開始寫入系統。');
    showBoard();flashControls();
  });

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
      status(`🎉 作品已寫入並校驗成功！家裡背景已套用「${modeName}」，點窗戶或小鎮可隨時切換。原有進度完整保留。`,'success');toast(`作品已同步到 BlockPoke 1.75G（${modeName}）！`);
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
      status('已將目前台灣真實時間寫入 BlockPoke 1.75G 硬體時鐘。','success');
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
      status(`已寫入 Wi-Fi「${ssid}」！現在可在掌機點「秘密基地 → 好友作客 → Wi-Fi 更新」使用。`,'success');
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
    clearRecovery();
    $('firmwareDialog').showModal();flashControls();
  });
  async function closeFirmware(){
    if(firmwareBusy)return;
    await installer?.close();installer=null;backup=null;downloaded=false;
    $('confirmBackup').checked=false;clearRecovery();
    $('firmwareDialog').close();controls();flashControls();
  }
  $('firmwareClose').addEventListener('click',closeFirmware);
  $('firmwareDialog').addEventListener('cancel',event=>{event.preventDefault();if(!firmwareBusy)closeFirmware();});
  $('firmwareSuccessOk')?.addEventListener('click',()=>$('firmwareSuccessDialog')?.close());
  for(const id of ['confirmStopWatch','confirmBackup','confirmErase','firmwareMode','fastFlashMode'])$(id)?.addEventListener('change',()=>{
    flashControls();
    if(id==='confirmStopWatch'&&$('confirmStopWatch').checked&&$('firmwareStatus').classList.contains('error')&&$('firmwareStatus').textContent.includes('請先勾選')){
      firmwareStatus('✅ 已確認設備為 BlockPoke 1.75G！現在點擊上方綠色按鈕即可開始寫入。','success');
    }
    if(id==='confirmErase'&&$('confirmErase').checked&&$('firmwareStatus').classList.contains('error')&&$('firmwareStatus').textContent.includes('首次安裝')){
      firmwareStatus('✅ 已確認首次安裝！現在點擊上方綠色按鈕即可開始寫入。','success');
    }
  });

  const phases={
    connecting:'正在辨識 BlockPoke 1.75G（自動進入下載模式）…',
    checking:'正在檢查晶片型號與分割設定…',
    backup:'正在讀取並備份原系統…',
    recovering:'USB 讀取中斷，正在重新連接並校驗已讀資料，請保持接線…',
    checkingBackup:'16 MB 已讀完，正在校驗備份…',
    ready:'設備已檢查完成，準備寫入最新系統…',
    writing:'正在寫入最新系統，請勿拔線或關閉分頁…',
    verifying:'正在進行 MD5 安全校驗…',
    verified:'🎉 寫入成功！系統校驗全部通過！',
    failed:'寫入未完成。請查看下方診斷訊息，依說明進入下載模式後再試。'
  };

  function makeProgressHandler(){
    let lastStep='';
    return (phase,p)=>{
      const pct=Math.floor(Math.max(0,Math.min(1,p))*100);
      const showPct=['backup','writing','verifying'].includes(phase);
      firmwareStatus((phases[phase]||phase)+(showPct?` ${pct}%`:''),phase==='verified'?'success':false);
      $('firmwareProgress').hidden=false;$('firmwareProgress').value=p;
      const step=`${phase} ${Math.floor(p*10)*10}%`;
      if(step!==lastStep){diagnostic(step);lastStep=step;}
    };
  }

  // Fast 1-click connect + verify + flash + MD5 verify + hard reset + 「寫入成功！」 popup
  $('firmwareQuickFlash')?.addEventListener('click',async()=>{
    if(firmwareBusy)return;
    if(!supported){firmwareStatus('請使用電腦版 Chrome 或 Edge 開啟本網站進行 USB 寫入。',true);return;}
    if(!$('confirmStopWatch').checked){
      pulseAttention($('confirmBoardBox'));
      firmwareStatus('👉 請先勾選上方「我確認手上的設備是 BlockPoke 1.75G」，再按一次寫入按鈕！',true);
      return;
    }
    const mode=$('firmwareMode').value;
    if(mode==='install'&&!$('confirmErase').checked){
      pulseAttention($('firstInstallNotice'));
      firmwareStatus('👉 首次安裝會清除原機資料，請先勾選「確認進行首次安裝並清除原有資料」！',true);
      return;
    }
    firmwareBusy=true;downloaded=false;backup=null;clearRecovery();
    diagnosticLines=[];diagnostic('USB quick-flash 4 · '+mode);
    $('firmwareProgress').hidden=true;$('firmwareProgress').value=0;
    flashControls();controls();
    try{
      firmwareStatus('請在瀏覽器上方視窗選擇你的 BlockPoke 1.75G（USB Serial）…');
      const port=await navigator.serial.requestPort();
      installer=new FirmwareInstaller({board:selectedBoard().id,log:diagnostic,progress:makeProgressHandler()});
      await installer.connect(port,{mode,boardConfirmed:true,fast:true});
      const result=await installer.install({eraseConfirmed:$('confirmErase').checked});
      $('firmwareProgress').value=1;
      showFirmwareSuccess({version:result.version,mode,boardName:selectedBoard().name});
    }catch(error){
      await installer?.close();
      showFirmwareError(error);
    }finally{
      installer=null;firmwareBusy=false;flashControls();controls();
    }
  });

  // Full 16 MB backup mode (advanced / factory recovery)
  $('firmwareConnect').addEventListener('click',async()=>{
    if(firmwareBusy||installer?.ready||!supported||!$('confirmStopWatch').checked)return;
    firmwareBusy=true;downloaded=false;backup=null;$('confirmBackup').checked=false;clearRecovery();
    diagnosticLines=[];diagnostic('USB installer full-backup 4 · '+$('firmwareMode').value);
    $('firmwareProgress').hidden=true;$('firmwareProgress').value=0;
    flashControls();controls();
    try{
      const port=await navigator.serial.requestPort();
      installer=new FirmwareInstaller({board:selectedBoard().id,log:diagnostic,progress:makeProgressHandler()});
      backup=await installer.connect(port,{mode:$('firmwareMode').value,boardConfirmed:$('confirmStopWatch').checked,fast:false});
      $('firmwareVersion').textContent=`已就緒 · 即將寫入 ${selectedBoard().name} 最新旗艦版`;
      firmwareStatus('16 MB 備份已校驗完成！請依序點擊「下載 16 MB 還原備份」、勾選確認，再按「寫入系統」。');
    }catch(error){
      await installer?.close();installer=null;
      showFirmwareError(error);
    }finally{firmwareBusy=false;flashControls();controls();}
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
    if($('firmwareInstall').disabled)return;
    const mode=$('firmwareMode').value;
    firmwareBusy=true;clearRecovery();flashControls();controls();
    try{
      const result=await installer.install({backupSaved:downloaded&&$('confirmBackup').checked,eraseConfirmed:$('confirmErase').checked});
      $('firmwareProgress').value=1;
      showFirmwareSuccess({version:result.version,mode,boardName:selectedBoard().name});
    }catch(error){
      showFirmwareError(error);
    }finally{installer=null;firmwareBusy=false;flashControls();controls();}
  });
  window.addEventListener('beforeunload',event=>{if(busy||firmwareBusy){event.preventDefault();event.returnValue='';}});
  if(!supported)status('繪圖與積木仍可使用；USB 寫入請用電腦版 Chrome 或 Edge 開啟本網站。');
  controls();flashControls();
}
