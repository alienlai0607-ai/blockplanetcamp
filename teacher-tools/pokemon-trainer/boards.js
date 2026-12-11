export const BOARDS=Object.freeze({
  'stopwatch-c152':Object.freeze({id:'stopwatch-c152',name:'M5Stack StopWatch C152',shortName:'StopWatch',directory:'stopwatch',version:/^1\.18-SWdev\d+-[a-z]+$/,prefix:'1.18-SWdev',backupName:'StopWatch',help:'用可傳資料的 USB 線連接舊版裝置，長按電源／重置鍵約 2 秒，直到綠燈亮起後放開。'}),
  // BlockPokki 1.75G runs on Waveshare 1.75G hardware (board ID 'waveshare-175g' preserved for firmware handshake).
  'waveshare-175g':Object.freeze({id:'waveshare-175g',name:'BlockPokki 1.75G',shortName:'BlockPokki 1.75G',directory:'waveshare-175g',version:/^1\.18-WSdev\d+-[a-z0-9]+(?:-[a-z0-9]+)*$/,prefix:'1.18-WSdev',backupName:'BlockPokki-1.75G',help:'BlockPokki 1.75G：先拔下 USB，按住機身側邊 BOOT 鍵再接上 USB，約 1 秒後放開 BOOT；若已裝電池，先關機再按住 BOOT 開機。'}),
});
export function boardProfile(id='waveshare-175g'){
  if(!Object.hasOwn(BOARDS,id))throw new Error('尚未支援這個型號，已停止。');
  return BOARDS[id];
}
export function existingBoard(bytes){
  const text=new TextDecoder('latin1').decode(bytes.subarray(0x10000,0x310000));
  const matches=Object.values(BOARDS).filter(board=>text.includes(board.prefix));
  if(matches.length>1)throw new Error('設備韌體型號資訊不一致，請保留備份供檢查。');
  return matches[0]?.id||null;
}
