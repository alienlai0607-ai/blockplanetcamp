// Preview uses the same 3 x 7 digit shapes and 466 px layout as the device.
const glyphs={"0": "111101101101101101111", "1": "010110010010010010111", "2": "111001001111100100111", "3": "111001001111001001111", "4": "101101101111001001001", "5": "111100100111001001111", "6": "111100100111101101111", "7": "111001001010010010010", "8": "111101101111101101111", "9": "111101101111001001111", ":": "000010010000010010000", "%": "101001001010100100101", "-": "000000000111000000000", "U": "101101101101101101111", "S": "111100100111001001111", "B": "110101101110101101110"};
export function drawStatusPreview(canvas,hour=12,minute=30,pct=85){
 const g=canvas.getContext('2d'),ink='#f8faff',paper='#1a1e2c',rim='#c0cade',green='#6ee084';
 const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
 const text=(s,x,y)=>{for(const c of s){const p=glyphs[c]||'0'.repeat(21);for(let j=0;j<7;j++)for(let i=0;i<3;i++)if(p[j*3+i]==='1')rect(x+i*2,y+j*2,2,2,ink);x+=8;}};
 g.fillStyle=paper;g.beginPath();g.roundRect(142,16,182,28,14);g.fill();
 g.strokeStyle=rim;g.lineWidth=1.5;g.stroke();
 text(String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0'),164,23);
 rect(216,22,2,16,'#58627c');
 g.strokeStyle=ink;g.lineWidth=1.5;g.strokeRect(228.5,23.5,21,13);
 rect(250,27,2,6,ink);rect(230,25,Math.floor(18*pct/100),10,green);text(pct+'%',258,23);
}
