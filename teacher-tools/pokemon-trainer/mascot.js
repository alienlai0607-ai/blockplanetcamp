// 小布：以使用者提供的「小布(3).JPEG」為參考製作的去背像素範例。
// Fixed palette and editable pixels; 0 is transparent.
const colors=[null,"#762d0b","#ff3035","#cc0900","#ffe347","#d1ae00","#ffb99f","#ffffff"];
const rows=[
  "0000000000000000000000000000000000000000000000000000000000000000",
  "0000000000000000000000000000000000000000000000000000000000000000",
  "0000000000000000000000000000000000000000000000000000000000000000",
  "0000000000000000000000000000000000000000000000000000000000000000",
  "0000000000000000000000000000000000000000000000000000000000000000",
  "0000000000000000000000000000000000000000000000000000000000000000",
  "0000000000000000000000000000000000000000000000000000000000000000",
  "0000000000000000000000000000000000000000000000000000000000000000",
  "0000000000000000000000000000000000000000000000000000000000000000",
  "0000000001000000000000000000000000000000000000000000000000000000",
  "0000000001100000111000000001111101111000000011111000001100000000",
  "0000000011110011111110001111222211221111101112221110117100000000",
  "0000000012211112227711111122222233222211111222222211167100000000",
  "0000000112227722222711122222222222222222211122222772222110000000",
  "0000000132277222222212222222222222222222222112226777223310000000",
  "0000000133222722221112222221112222222222226211222772223310000000",
  "0000000133227222211272222221222222222222227721122222223310000000",
  "0000000133322222112722227212222222222222272772112222233310000000",
  "0000000013332222122227722112722222221112676772671222333110000000",
  "0000000011333331322222221122222222222111222222271133333110000000",
  "0000000001333313322222214122222222222141122222271113333100000000",
  "0000000001333113222222111122222222222214112222227113331100000000",
  "0000000000133112222221111122222222222214412222227713311000000000",
  "0000000000111132222221141122222222222214441333327771110000000000",
  "0000000000001333333311441333333333333314441111113771000000000000",
  "0000000000001331111114441111111111111114445111111171000000000000",
  "0000000000001111444444444444444444444444444444411111000000000000",
  "0000000000000115444411455544444444444455541444441100000000000000",
  "0000000000000114444441177714444444444177111444444110000000000000",
  "0000000000001144444441777714444444445677711444444411000000000000",
  "0000000000001744444411677714441114445677771444444411000000000000",
  "0000000000011744444417111114441111445111111144444471100000000000",
  "0000000000017444666117717114411441144111117146644461100000000000",
  "0000000000117446666117177114411551144117711166664441100000000000",
  "0000000000114466766611111144444554444411111166676441110000000000",
  "0000000000114466767661111111111111111111111667676447110000000000",
  "0000000000174466666666444166617777716614446666666447110000000000",
  "0000000000174446666664444166617777166614446666666444110000000000",
  "0000000000144444666644444166661111666614444666664444410000000000",
  "0000000000144444444114114416676666766144441444444444410000000000",
  "0000000000144444441111411111766666661151411144444444410000000000",
  "0000000000144444441741411141166666611411117144444444410000000000",
  "0000000000114444444144414114411111144114417144444444110000000000",
  "0000000000114444441144441111444444441411447114444444100000000000",
  "0000000000114444411744444414444444411144444114444441100000000000",
  "0000000000014444416444455514444444411444444711544441100000000000",
  "0000000000015444117444551144444444441115444471144451100000000000",
  "0000000000001444174445114444444444445111544444144411000000000000",
  "0000000000001144444551144444444444444441154444444111000000000000",
  "0000000000000114445511444444444444444444115444444110000000000000",
  "0000000000000115444444444444444444444444444444445100000000000000",
  "0000000000000011144444444444444444444444444444451000000000000000",
  "0000000000000001144444444444444444444444444444110000000000000000",
  "0000000000000000114444444444444444444444444441100000000000000000",
  "0000000000000000011114444444444444444444444111000000000000000000",
  "0000000000000000000011144444444444444444111100000000000000000000",
  "0000000000000000000001111444444444444411110000000000000000000000",
  "0000000000000000000000011111114444411111000000000000000000000000",
  "0000000000000000000000000001111111111100000000000000000000000000",
  "0000000000000000000000000000000000000000000000000000000000000000",
  "0000000000000000000000000000000000000000000000000000000000000000",
  "0000000000000000000000000000000000000000000000000000000000000000",
  "0000000000000000000000000000000000000000000000000000000000000000",
  "0000000000000000000000000000000000000000000000000000000000000000"
];
function legacyXiaobu(size=32){
 if(![16,32,64].includes(size))throw new Error('畫布大小不支援');
 return Array.from({length:size*size},(_,i)=>colors[Number(rows[Math.floor(Math.floor(i/size)*64/size)][Math.floor((i%size)*64/size)])]);
}
// Official waving 32x32 小布 sprite faithful to the BlockPlanet turnaround sheet
// (glossy red twin buns, notched bangs, sparkly starry eyes, button nose, wide smile, waving hand & tummy paw!)
const oldInk = {'.':null, o:'#502c36', r:'#ff3035', d:'#be2845', h:'#ff9380',
 y:'#ffdf48', s:'#f2a83c', l:'#fff28c', w:'#ffffff', p:'#ff9888', m:'#973d46'};
const oldSprite32 = [
'................','................','...oo......ooooo','..oroooo.oorrrrr',
'..orhhroorrrhhrr','..odrrorrrrhhrrr','..odddorrrrrrrrr','...oodorrrrorrrr',
'.....orrrroorrrr','.....odddoyodddd','.....ooooyyyoooo','......oyyyyyyyyy',
'.....oyllyyyyyyy','....oyllyyyyyyyy','....olyyyyowoyyy','...olyyyyyoooyyy',
'...olyyyyyoooyyy','...oyyppyyyyyyyo','...oyppppyyyyyom','...oyyppyyyyyyom',
'...oyyyyyyyyyyyo','...osyyyyoyyyyyy','....oyyoylyoyyyy','....osyyolyoyyyy',
'.....osyyoooyyyy','.....osyyyyyyyyy','......osyyyyyyyy','.......ossyyyyyy',
'........oosssyyy','..........ooosss','.............ooo','................'
];
function previousSymmetricXiaobu(size=32){
 const grid=oldSprite32.map(half=>half+[...half].reverse().join(''));
 const scale=size/grid.length;
 return Array.from({length:size*size},(_,i)=>oldInk[grid[Math.floor(Math.floor(i/size)/scale)][Math.floor(i%size/scale)]]);
}

const ink32 = { ".":null, o:"#5f1d04", r:"#ff3035", d:"#d10101", y:"#fde337", s:"#dcb402", p:"#fca58e", l:"#fcd2c9", w:"#fcfcfc", b:"#67e8f9" };
const kawaiiFront32  = ["................................", "..o..........................o..", ".oro.......oooooooooo.......oro.", ".orroooo.oorrrrrrrrrroo.oooorro.", ".orrwwrrorrrrrrrrrrrrrrorrwwrro.", ".odrwrrorrwrrrrrrrrrrwrrorrwrdo.", ".oddddorrwwrorrrrrrorwwrroddddo.", "..oddorrrrroorrrrrroorrrrroddo..", "...oorrrrroyorrrrrroyorrrrroo...", "...orrrrroyyorrrrrroyyorrrrro...", "...odddddoyyoddddddoyyodddddo...", "...oooooooyyooooooooyyooooooo...", "....oyyoyyyyssssssssyyyyoyyo....", "....oyyyooooyyyyyyyyooooyyyo....", "...oyyyoowwooyooooyoowwooyyyo...", "...oyyyooooooyoyyoyooooooyyyo...", "..oyyppoowowoysyysyowowooppyyo..", "..oypppowwwooyyyyyyoowwwopppyo..", "..oypwppowoyyooooooyyowoppwpyo..", "..oyppppoooyopwwwwpoyoooppppyo..", "..oyyppyyyyyoppllppoyyyyyppyyo..", "..oyyyyyoyoyyoppppoyyoyoyyyyyo..", "..oyyyooyoyoyyooooyyoyoyooyyyo..", "..oyyyoyyyyooyyyyyyooyyyyoyyyo..", "..osyyyoyyyyoyyyyyyoyyyyoyyyso..", "...oyyoyyyoosyyyyyysooyyyoyyo...", "...osoyyoosyyyyyyyyyysooyyoso...", "....oosssyyyyyyyyyyyyyysssoo....", "......oosssyyyyyyyyyysssoo......", "........oyyooooooooooyyo........", ".........oo..........oo.........", "................................"];
const kawaiiIdle2_32 = ["..o..........................o..", ".oro.......oooooooooo.......oro.", ".orroooo.oorrrrrrrrrroo.oooorro.", ".orrwwrrorrrrrrrrrrrrrrorrwwrro.", ".odrwrrorrwrrrrrrrrrrwrrorrwrdo.", ".oddddorrwwrorrrrrrorwwrroddddo.", "..oddorrrrroorrrrrroorrrrroddo..", "...oorrrrroyorrrrrroyorrrrroo...", "...orrrrroyyorrrrrroyyorrrrro...", "...odddddoyyoddddddoyyodddddo...", "...oooooooyyooooooooyyooooooo...", "....oyyoyyyyssssssssyyyyoyyo....", "....oyyyooooyyyyyyyyooooyyyo....", "...oyyyoowwooyooooyoowwooyyyo...", "...oyyyoowoooyoyyoyooowooyyyo...", "..oyyppoowowoysyysyowowooppyyo..", "..oypppowwwooyyyyyyoowwwopppyo..", "..oypwppowoyyooooooyyowoppwpyo..", "..oyppppoooyopwwwwpoyoooppppyo..", "..oyyppyyyyyoppllppoyyyyyppyyo..", "..oyyyyyoyoyyoppppoyyoyoyyyyyo..", "..oyyyooyoyoyyooooyyoyoyooyyyo..", "..oyyyoyyyyooyyyyyyooyyyyoyyyo..", "..osyyyoyyyyoyyyyyyoyyyyoyyyso..", "...oyyoyyyoosyyyyyysooyyyoyyo...", "...osoyyoosyyyyyyyyyysooyyoso...", "....oosssyyyyyyyyyyyyyysssoo....", "......oosssyyyyyyyyyysssoo......", "........oyyooooooooooyyo........", ".........oo..........oo.........", "................................", "................................"];
const kawaiiHappy32  = ["................................", "..o..........................o..", ".oro.......oooooooooo.......oro.", ".orroooo.oorrrrrrrrrroo.oooorro.", ".orrwwrrorrrrrrrrrrrrrrorrwwrro.", ".odrwrrorrwrrrrrrrrrrwrrorrwrdo.", ".oddddorrwwrorrrrrrorwwrroddddo.", "..oddorrrrroorrrrrroorrrrroddo..", "...oorrrrroyorrrrrroyorrrrroo...", "...orrrrroyyorrrrrroyyorrrrro...", "...odddddoyyoddddddoyyodddddo...", "...oooooooyyooooooooyyooooooo...", "....oyyoyyyyssssssssyyyyoyyo....", "oo..oyyyyyyyyyyyyyyyyyyyyyyo..oo", "oyooyyyyyyyyyyooooyyyyyyyyyyooyo", "oyyoyyyyyooyyyoyyoyyyooyyyyyoyyo", ".oyyyppyoyyoyysyysyyoyyoyppyyyyo", "..oypppoyyyyoyyyyyyoyyyyopppyo..", "..oypwpyyyyyyooooooyyyyyypwpyo..", "..oypppyyyyyopwwwwpoyyyyypppyo..", "..oyyppyyyyyopllllpoyyyyyppyyo..", "..oyyyyyyyyyyoppppoyyyyyyyyyyo..", "..oyyyyyyyyyyyooooyyyyyyyyyyyo..", "..oyyyyyyyyyyyyyyyyyyyyyyyyyyo..", "..osyyyyyyyyyyyyyyyyyyyyyyyyso..", "...oyyyyyyyyyyyyyyyyyyyyyyyyo...", "...osyyyyyyyyyyyyyyyyyyyyyyso...", "....oosssyyyyyyyyyyyyyysssoo....", "......oosssyyyyyyyyyysssoo......", "........oyyooooooooooyyo........", ".........oo..........oo.........", "................................"];
const kawaiiJump32   = ["..o..........................o..", ".oro.......oooooooooo.......oro.", ".orroooo.oorrrrrrrrrroo.oooorro.", ".orrwwrrorrrrrrrrrrrrrrorrwwrro.", ".odrwrrorrwrrrrrrrrrrwrrorrwrdo.", ".oddddorrwwrorrrrrrorwwrroddddo.", "..oddorrrrroorrrrrroorrrrroddo..", "...oorrrrroyorrrrrroyorrrrroo...", "...orrrrroyyorrrrrroyyorrrrro...", "...odddddoyyoddddddoyyodddddo...", "...oooooooyyooooooooyyooooooo...", "....oyyoyyyyssssssssyyyyoyyo....", "oo..oyyyyyyyyyyyyyyyyyyyyyyo..oo", "oyooyyyyyyyyyyooooyyyyyyyyyyooyo", "oyyoyyyyyooyyyoyyoyyyooyyyyyoyyo", ".oyyyppyoyyoyysyysyyoyyoyppyyyyo", "..oypppoyyyyoyyyyyyoyyyyopppyo..", "..oypwpyyyyyyooooooyyyyyypwpyo..", "..oypppyyyyyopwwwwpoyyyyypppyo..", "..oyyppyyyyyopllllpoyyyyyppyyo..", "..oyyyyyyyyyyoppppoyyyyyyyyyyo..", "..oyyyyyyyyyyyooooyyyyyyyyyyyo..", "..oyyyyyyyyyyyyyyyyyyyyyyyyyyo..", "..osyyyyyyyyyyyyyyyyyyyyyyyyso..", "...oyyyyyyyyyyyyyyyyyyyyyyyyo...", "...osyyyyyyyyyyyyyyyyyyyyyyso...", "....oosssyyyyyyyyyyyyyysssoo....", "......oyyssyyyyyyyyyyssyyo......", ".......oooooooooooooooooo.......", "................................", "................................", "................................"];
const kawaiiWalkL32  = ["................................", "..o..........................o..", ".oro.......oooooooooo.......oro.", ".orroooo.oorrrrrrrrrroo.oooorro.", ".orrwwrrorrrrrrrrrrrrrrorrwwrro.", ".odrwrrorrwrrrrrrrrrrwrrorrwrdo.", ".oddddorrwwrorrrrrrorwwrroddddo.", "..oddorrrrroorrrrrroorrrrroddo..", "...oorrrrroyorrrrrroyorrrrroo...", "...orrrrroyyorrrrrroyyorrrrro...", "...odddddoyyoddddddoyyodddddo...", "...oooooooyyooooooooyyooooooo...", "....oyyoyyyyssssssssyyyyoyyo....", "....oyyyooooyyyyyyyyooooyyyo....", "...oyyyoowwooyooooyoowwooyyyo...", "...oyyyooooooyoyyoyooooooyyyo...", "..oyyppoowowoysyysyowowooppyyo..", "..oypppowwwooyyyyyyoowwwopppyo..", "..oypwppowoyyooooooyyowoppwpyo..", "..oyppppoooyopwwwwpoyoooppppyo..", "..oyyppyyyyyoppllppoyyyyyppyyo..", "..oyyyyyoyoyyoppppoyyoyoyyyyyo..", "..oyyyooyoyoyyooooyyoyoyooyyyo..", "..oyyyoyyyyooyyyyyyooyyyyoyyyo..", "..osyyyoyyyyoyyyyyyoyyyyoyyyso..", "...oyyoyyyoosyyyyyysooyyyoyyo...", "...osoyyoosyyyyyyyyyysooyyoso...", "....oosssyyyyyyyyyyyyyysssoo....", "......oosssyyyyyyyyyysssoo......", "........ooooooooooooyyoo........", "....................ooo.........", "................................"];
const kawaiiWalkR32  = ["................................", "..o..........................o..", ".oro.......oooooooooo.......oro.", ".orroooo.oorrrrrrrrrroo.oooorro.", ".orrwwrrorrrrrrrrrrrrrrorrwwrro.", ".odrwrrorrwrrrrrrrrrrwrrorrwrdo.", ".oddddorrwwrorrrrrrorwwrroddddo.", "..oddorrrrroorrrrrroorrrrroddo..", "...oorrrrroyorrrrrroyorrrrroo...", "...orrrrroyyorrrrrroyyorrrrro...", "...odddddoyyoddddddoyyodddddo...", "...oooooooyyooooooooyyooooooo...", "....oyyoyyyyssssssssyyyyoyyo....", "....oyyyooooyyyyyyyyooooyyyo....", "...oyyyoowwooyooooyoowwooyyyo...", "...oyyyooooooyoyyoyooooooyyyo...", "..oyyppoowowoysyysyowowooppyyo..", "..oypppowwwooyyyyyyoowwwopppyo..", "..oypwppowoyyooooooyyowoppwpyo..", "..oyppppoooyopwwwwpoyoooppppyo..", "..oyyppyyyyyoppllppoyyyyyppyyo..", "..oyyyyyoyoyyoppppoyyoyoyyyyyo..", "..oyyyooyoyoyyooooyyoyoyooyyyo..", "..oyyyoyyyyooyyyyyyooyyyyoyyyo..", "..osyyyoyyyyoyyyyyyoyyyyoyyyso..", "...oyyoyyyoosyyyyyysooyyyoyyo...", "...osoyyoosyyyyyyyyyysooyyoso...", "....oosssyyyyyyyyyyyyyysssoo....", "......oosssyyyyyyyyyysssoo......", "........oyyooooooooooooo........", ".........oo.....................", "................................"];
const kawaiiCharge32 = ["................................", "................................", "..o..........................o..", ".oro.......oooooooooo.......oro.", ".orroooo.oorrrrrrrrrroo.oooorro.", ".orrwwrrorrrrrrrrrrrrrrorrwwrro.", ".odrwrrorrwrrrrrrrrrrwrrorrwrdo.", ".oddddorrwwrorrrrrrorwwrroddddo.", "..oddorrrrroorrrrrroorrrrroddo..", "...oorrrrroyorrrrrroyorrrrroo...", "...orrrrroyyorrrrrroyyorrrrro...", "...odddddoyyoddddddoyyodddddo...", "...oooooooyyooooooooyyooooooo...", "....oyyoyyyyssssssssyyyyoyyo....", "....oyyoooooyyyyyyyyoooooyyo....", "...oyyyooooooyooooyooooooyyyo...", "...oyyyooooooyoyyoyooooooyyyo...", "..oyyppoowowoysyysyowowooppyyo..", "..oypppowwwooyyyyyyoowwwopppyo..", "..oypwppowoyyyooooyyyowoppwpyo..", "..oyppppoooyyoppppoyyoooppppyo..", "..oyyppyyyyyyopllpoyyyyyyppyyo..", "..oyyyyyyyyyyyooooyyyyyyyyyyyo..", "..oyyyyoooyyyyyyyyyyyyoooyyyyo..", "..oyyyoyyyoyyyyyyyyyyoyyyoyyyo..", "..osyyosyyoyyyyyyyyyyoyysoyyso..", "...oyyyoooyyyyyyyyyyyyoooyyyo...", "...osyyyyyyyyyyyyyyyyyyyyyyso...", "....oosssyyyyyyyyyyyyyysssoo....", "........oyyooooooooooyyo........", ".........oo..........oo.........", ".........oo..........oo........."];
const kawaiiSide32   = ["................................", "..o..........................o..", ".oro.......oooooooooo.......oro.", ".orroooo.oorrrrrrrrrroo.oooorro.", ".orrwwrrorrrrrrrrrrrrrrorrwwrro.", ".odrwrrorrwrrrrrrrrrrwrrorrwrdo.", ".oddddorrwwrorrrrrrorwwrroddddo.", "..oddorrrrroorrrrrroorrrrroddo..", "...oorrrrroyorrrrrroyorrrrroo...", "...orrrrroyyorrrrrroyyorrrrro...", "...odddddoyyoddddddoyyodddddo...", "...oooooooyyooooooooyyooooooo...", "....oyyoyyyyssssssssyyyyoyyo....", "....oyyyooooyyyyyyyyooooyyyo....", "...oyyyoowwooyooooyoowwooyyyo...", "...oyyyooooooyoyyoyooooooyyyo...", "..oyyppoowowoysyysyowowooppyyo..", "..oypppowwwooyyyyyyoowwwopppyo..", "..oypwppowoyyyooooyyyowoppwooo..", "..oyppppoooyyowwwwoyyoooppoyyyo.", "..oyyppyyyyyyopllpoyyyyyyoyyyyo.", "..oyyyyyyyyyyoppppoyyyyyyyoyyo..", "..oyyyoooyyyyyooooyyyyyyyyyooo..", "..oyyoyyyoyyyyyyyyyyyyyyyyyyyo..", "..osyosyyoyyyyyyyyyyyyyyyyyyso..", "...oyyoooyyyyyyyyyyyyyyyyyyyo...", "...osyyyyyyyyyyyyyyyyyyyyyyso...", "....oosssyyyyyyyyyyyyyysssoo....", "......oosssyyyyyyyyyysssoo......", "........oyyooooooooooyyo........", ".........oo..........oo.........", "................................"];
const kawaiiHurt32   = ["................................", "..o..........................o..", ".oro.......oooooooooo.......oro.", ".orroooo.oorrrrrrrrrroo.oooorro.", ".orrwwrrorrrrrrrrrrrrrrorrwwrro.", ".odrwrrorrwrrrrrrrrrrwrrorrwrdo.", ".oddddorrwwrorrrrrrorwwrroddddo.", "..oddorrrrroorrrrrroorrrrroddo..", "...oorrrrroyorrrrrroyorrrrroo...", "...orrrrroyyorrrrrroyyorrrroo...", "...odddddoyyoddddddoyyodddobo...", "...oooooooyyooooooooyyooooobo...", "....oyyoyyyyssssssssyyyyoyyo....", "....oyyyyyyyyyyyyyyyyyyyyyyo....", "...oyyyyooyyyyooooyyyyooyyyyo...", "...oyyyyyyooyyoyyoyyooyyyyyyo...", "..oyyppyyyyyoysyysyoyyyyyppyyo..", "..oypppyyyooyyyyyyyyooyyypppyo..", "..oypwpyooyyyyyyyyyyyyooypwpyo..", "..oypppyyyyyyyyyyyyyyyyyypppyo..", "..oyyppyyyyyyoyyooyyyyyyyppyyo..", "..oyyyoooyyyoyooyyoyyyyoooyyyo..", "..oyyoyyyoyyyyyyyyyyyyoyyyoyyo..", "..oyyoyyyoyyyyyyyyyyyyoyyyoyyo..", "..osyyoooyyyyyyyyyyyyyyoooyyso..", "...oyyyyyyyyyyyyyyyyyyyyyyyyo...", "...osyyyyyyyyyyyyyyyyyyyyyyso...", "....oosssyyyyyyyyyyyyyysssoo....", "......oosssyyyyyyyyyysssoo......", "........oyyooooooooooyyo........", ".........oo..........oo.........", "................................"];
const kawaiiBack32   = ["................................", "..o..........................o..", ".oro.......oooooooooo.......oro.", ".orroooo.oorrrrrrrrrroo.oooorro.", ".orrwwrrorrrrrrrrrrrrrrorrwwrro.", ".odrwrrorrwrrrrrrrrrrwrrorrwrdo.", ".odddrrrrwwwrrrrrrrrwwwrrrrdddo.", "..oddrrrrrrrrrrrrrrrrrrrrrrddo..", "...oorrrrrrrrrrrrrrrrrrrrrroo...", "...orrrrrrrrrrrrrrrrrrrrrrrro...", "...oddddddddddddddddddddddddo...", "...oooooooooooooooooooooooooo...", "....oyyyyyyyyyyyyyyyyyyyyyyo....", "....oyyyyyyyyyyyyyyyyyyyyyyo....", "oo.oyyyyyyyyyyyyyyyyyyyyyyyyo...", "oyooyyyyyyyyyyyyyyyyyyyyyyyyo...", "oyyyyyyyyyyyyyyyyyyyyyyyyyyyyo..", ".oyyyyyyyyyyyyyyyyyyyyyyyyyyyo..", "..oyyyyyyyyyyyyyyyyyyyyyyyyyyo..", "..oyyyyyyyyyyyyyyyyyyyyyyyyyyo..", "..oyyyyyyyyyyyyyyyyyyyyyyyyyyo..", "..oyyyyyyyyyyyyyyyyyyyyyyyyyyo..", "..oyyyyyyyyyyyyyyyyyyyyyyyyyyo..", "..oyyyyyyyyyyyyyyyyyyyyyyyyyyo..", "..oyyyyyyyyyyyyyyyyyyyyyyyyyyo..", "...osyyyyyyyyyyyyyyyyyyyyyyso...", "...osossooyyyyyyyyyyyyoossoso...", "....oosssyyyyyyyyyyyyyysssoo....", "......oosssyyyyyyyyyysssoo......", "........oyyooooooooooyyo........", ".........oo..........oo.........", "................................"];

function decodeGrid32(grid, size=32){
 if(![16,32,64].includes(size))throw new Error("畫布大小不支援");
 if(size===32)return Array.from({length:1024},(_,i)=>ink32[grid[Math.floor(i/32)][i%32]]);
 const scale=size/32;
 return Array.from({length:size*size},(_,i)=>ink32[grid[Math.floor(Math.floor(i/size)/scale)][Math.floor((i%size)/scale)]]);
}

export function xiaobu(size=32){
 return decodeGrid32(kawaiiFront32, size);
}
export function xiaobuPose32(pose="front", size=32){
 const map={
  front:kawaiiFront32, idle2:kawaiiIdle2_32, happy:kawaiiHappy32, jump:kawaiiJump32,
  walkL:kawaiiWalkL32, walkR:kawaiiWalkR32, charge:kawaiiCharge32,
  attack:kawaiiSide32, side:kawaiiSide32, hurt:kawaiiHurt32, back:kawaiiBack32
 };
 return decodeGrid32(map[pose]||kawaiiFront32, size);
}
export function isKawaiiXiaobu(pixels, size){
 if(size!==32||!pixels||pixels.length!==1024)return false;
 const ref=decodeGrid32(kawaiiFront32,32);
 let same=0;
 for(let i=0;i<1024;i++)if(pixels[i]===ref[i])same++;
 return same/1024>=0.90;
}
export function simplifyXiaobuExample(project){
 const size=project.width;
 if(![32,64].includes(size)||size!==project.height||project.frames.length!==1||
    !["小布（練習）","小布（範例）"].includes(project.name))return false;
 const pixels=project.frames[0];
 const matches=sample=>pixels.length===sample.length&&sample.every((color,i)=>color===pixels[i]);
 if(!matches(legacyXiaobu(size))&&!matches(previousSymmetricXiaobu(size))&&!(size===64&&matches(xiaobu(64))))return false;
 project.width=project.height=32;project.frames=[xiaobu(32)];project.activeFrame=0;
 project.name="小布（範例）";return true;
}
const OLD_EXAMPLE_COLORS=new Set([
 "#502c36","#ff3035","#be2845","#ff9380","#ffdf48","#f2a83c","#fff28c","#ffffff","#ff9888","#973d46",
 "#5e220a","#c41410","#c81612","#cc1612","#ffe56b","#ffe66d","#ffe86e","#f2b632","#f2b830","#f3bd3a",
 "#ffaba0","#ffb3a8","#ffaeb0","#df645e","#d85b56","#e05c58","#762d0b","#cc0900","#ffe347","#d1ae00","#ffb99f",
 "#5c2008","#cc1410","#ffe975","#f5bd3c","#ffb8b2","#de7268",
 "#60240e","#d2161a","#ffec76","#f7c044","#fffcd4","#ffb2b2","#de5c5c",
 "#ffe45c","#7be6ff","#fff49c","#fff39c","#ff9ec4","#ff8fb8","#ff98b8","#b694ee","#e6dec8","#dfd6c5","#c8bfb0"
]);
export function upgradeXiaobuExample32(project){
 if(!["小布（範例）","小布（練習）"].includes(project.name)||![32,64].includes(project.width)||project.width!==project.height||project.frames.length<1||project.frames.length>4)return false;
 const pixels=project.frames[0];
 if(!pixels.some(Boolean))return false;
 if(project.width===32&&isKawaiiXiaobu(pixels,32))return false;
 const onlyExamplePalette=pixels.every(c=>c===null||OLD_EXAMPLE_COLORS.has(c.toLowerCase()));
 if(!onlyExamplePalette)return false;
 project.width=project.height=32;project.frames=[xiaobu(32)];project.activeFrame=0;
 project.name="小布（範例）";
 return true;
}
