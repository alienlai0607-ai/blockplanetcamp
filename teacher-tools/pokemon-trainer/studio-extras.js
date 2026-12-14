// BlockPoke 1.75G Studio Extras:
// 1. Magic Animator (1-click 4-frame animation generator)
// 2. 8-Bit Pocket Jingle Composer (Web Audio chiptune synthesizer + presets)
// 3. Original Game Cartridge Cover Sticker Generator (900x1050 PNG)
// 4. Classroom Pokédex Group Poster Generator (1600px wide PNG)

import {COMPANION_PROTOTYPES} from './device.js?v=20261214-clean2';
import {isOfficialXiaobu64, xiaobuView} from './mascot.js?v=20261214-xiaobu64b';

function getBounds(src, w, h) {
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (src[y * w + x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return {minX, minY, maxX, maxY, cx: Math.round((minX + maxX) / 2), bottom: maxY, height: Math.max(1, maxY - minY + 1)};
}

// Pure integer-pixel shift & mirror — ZERO warping, ZERO melting, 100% crisp pixel fidelity!
function shiftInt(src, w, h, dx = 0, dy = 0, flipX = false) {
  const b = getBounds(src, w, h);
  if (!b) return Array(w * h).fill(null);
  // Auto-clamp so the character NEVER gets cropped off any canvas edge
  if (b.minY + dy < 0) dy = -b.minY;
  if (b.maxY + dy >= h) dy = h - 1 - b.maxY;
  if (!flipX) {
    if (b.minX + dx < 0) dx = -b.minX;
    if (b.maxX + dx >= w) dx = w - 1 - b.maxX;
  }
  const out = Array(w * h).fill(null);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = src[y * w + x];
      if (!c) continue;
      const nx = (flipX ? (w - 1 - x) : x) + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < w && ny >= 0 && ny < h) out[ny * w + nx] = c;
    }
  }
  return out;
}

function drawGroundShadow(grid, w, h, cx, y, rx, col = '#c8bfb0') {
  if (y < 0 || y >= h) return;
  for (let x = cx - rx; x <= cx + rx; x++) {
    if (x >= 0 && x < w && !grid[y * w + x]) grid[y * w + x] = col;
  }
  if (y + 1 < h && rx >= 3) {
    for (let x = cx - rx + 2; x <= cx + rx - 2; x++) {
      if (x >= 0 && x < w && !grid[(y + 1) * w + x]) grid[(y + 1) * w + x] = col;
    }
  }
}

function addSparkle(grid, w, h, cx, cy, col = '#ffe45c', big = false) {
  const pts = big
    ? [[cx, cy], [cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1], [cx - 2, cy], [cx + 2, cy], [cx, cy - 2], [cx, cy + 2]]
    : [[cx, cy], [cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]];
  for (const [x, y] of pts) {
    if (x >= 0 && x < w && y >= 0 && y < h && !grid[y * w + x]) grid[y * w + x] = col;
  }
}

function addDust(grid, w, h, x, y, col = '#dfd6c5') {
  for (const [ox, oy] of [[0, 0], [1, 0], [0, -1]]) {
    const nx = x + ox, ny = y + oy;
    if (nx >= 0 && nx < w && ny >= 0 && ny < h && !grid[ny * w + nx]) grid[ny * w + nx] = col;
  }
}

export function magicAnimateFrames(basePixels, w, h, style = 'bounce') {
  const base = basePixels.slice();
  const b = getBounds(base, w, h);
  if (!b) return null;
  const u = Math.max(1, Math.round(w / 32));
  const big = w >= 32;
  const topY = Math.max(2, b.minY);
  const shadowY = Math.min(h - 2, b.bottom + 1);
  const shadowR = Math.max(3, Math.round((b.maxX - b.minX) * 0.28));
  const isOfficial = w === 64 && h === 64 && isOfficialXiaobu64(base);

  if (style === 'bounce') {
    // Crisp unwarped jump arc + shrinking shadow + takeoff dust (ZERO distortion!)
    const f0 = base.slice();
    const f1 = shiftInt(base, w, h, 0, -u * 2);
    const f2 = shiftInt(base, w, h, 0, -u * 4);
    const f3 = shiftInt(base, w, h, 0, -u * 2);
    drawGroundShadow(f0, w, h, b.cx, shadowY, shadowR);
    drawGroundShadow(f1, w, h, b.cx, shadowY, Math.max(2, shadowR - u));
    drawGroundShadow(f2, w, h, b.cx, shadowY, Math.max(2, shadowR - u * 2));
    drawGroundShadow(f3, w, h, b.cx, shadowY, Math.max(2, shadowR - u));
    addDust(f1, w, h, Math.max(1, b.minX + u), Math.min(h - 2, b.bottom));
    addDust(f1, w, h, Math.min(w - 2, b.maxX - u), Math.min(h - 2, b.bottom));
    return [f0, f1, f2, f3];
  }
  if (style === 'wiggle') {
    // Official 64x64 Xiaobu gets her REAL 360-degree 3-view turnaround (Front -> Side -> Back -> Flipped Side)!
    if (isOfficial) {
      const side = xiaobuView('side', 64);
      const back = xiaobuView('back', 64);
      const sideRight = shiftInt(side, 64, 64, 0, 0, true);
      return [base.slice(), side, back, sideRight];
    }
    // Any kid's drawing: crisp left-right turnaround & happy step (ZERO distortion!)
    const f0 = base.slice();
    const f1 = shiftInt(base, w, h, 0, -u);
    const f2 = shiftInt(base, w, h, 0, 0, true);
    const f3 = shiftInt(base, w, h, 0, -u, true);
    return [f0, f1, f2, f3];
  }
  if (style === 'float') {
    // Crisp gentle levitation + smooth 4-position orbiting stardust!
    const f0 = base.slice();
    const f1 = shiftInt(base, w, h, 0, -u * 2);
    const f2 = shiftInt(base, w, h, 0, -u * 3);
    const f3 = shiftInt(base, w, h, 0, -u);
    addSparkle(f0, w, h, Math.max(3, b.minX + u), topY + u * 2, '#7be6ff', big);
    addSparkle(f1, w, h, Math.min(w - 4, b.maxX - u), topY + u, '#ffe45c', big);
    addSparkle(f2, w, h, Math.min(w - 4, b.maxX - u), Math.min(h - 4, b.bottom - u * 3), '#ff9ec4', big);
    addSparkle(f3, w, h, Math.max(3, b.minX + u), Math.min(h - 4, b.bottom - u * 3), '#b694ee', big);
    return [f0, f1, f2, f3];
  }
  // 'sparkle' — Crisp hero entrance: charge -> hop -> mirror pose -> star burst (ZERO distortion!)
  const s0 = base.slice();
  const s1 = shiftInt(base, w, h, 0, -u * 2);
  const s2 = shiftInt(base, w, h, 0, -u, true);
  const s3 = base.slice();
  addSparkle(s0, w, h, Math.max(3, b.minX + u), Math.min(h - 4, b.bottom - u), '#ffe45c', big);
  addSparkle(s0, w, h, Math.min(w - 4, b.maxX - u), Math.min(h - 4, b.bottom - u), '#7be6ff', big);
  addSparkle(s1, w, h, Math.max(3, b.minX + u), topY + u, '#ffe45c', big);
  addSparkle(s1, w, h, Math.min(w - 4, b.maxX - u), topY + u, '#ff8fb8', big);
  addSparkle(s2, w, h, b.cx, Math.max(2, topY), '#ffe45c', big);
  addSparkle(s3, w, h, Math.max(3, b.minX + u), topY + u * 2, '#7be6ff', big);
  addSparkle(s3, w, h, Math.min(w - 4, b.maxX - u), topY + u * 2, '#ffe45c', big);
  return [s0, s1, s2, s3];
}

// ============================================================================
// 2. 8-Bit Pocket Jingle Composer (Web Audio NES/GameBoy Chiptune Synth)
// ============================================================================
export const JINGLE_STORAGE_KEY = 'blockpokki.jingles.v1';
export const JINGLE_NOTES = [
  {name: '高 Do', short: 'C6', freq: 1046.50, color: '#ef5a52'},
  {name: 'Si',    short: 'B5', freq: 987.77,  color: '#ff8a3d'},
  {name: 'La',    short: 'A5', freq: 880.00,  color: '#ffcf3d'},
  {name: 'Sol',   short: 'G5', freq: 783.99,  color: '#46c26b'},
  {name: 'Mi',    short: 'E5', freq: 659.25,  color: '#3ea3dc'},
  {name: 'Re',    short: 'D5', freq: 587.33,  color: '#6e72e8'},
  {name: 'Do',    short: 'C5', freq: 523.25,  color: '#a864e8'},
  {name: '低 Sol', short: 'G4', freq: 392.00, color: '#e868a8'}
];

export const JINGLE_PRESETS = {
  entrance: {
    name: '⭐ 夥伴出場',
    bpm: 160,
    steps: [6, 4, 3, 0, -1, 3, 0, 0]
  },
  levelup: {
    name: '⚡ 升級勝利',
    bpm: 180,
    steps: [6, 5, 4, 3, 2, 1, 0, 0]
  },
  happy: {
    name: '🌈 快樂散步',
    bpm: 150,
    steps: [4, 3, 4, 2, 3, 4, 5, 6]
  },
  champion: {
    name: '🏆 道館奪冠',
    bpm: 170,
    steps: [7, 6, 4, 3, 4, 3, 0, 0]
  }
};

let audioCtx = null;
function getAudioCtx() {
  const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

export function playChiptuneNote(rowIndex, durationSec = 0.14) {
  const note = JINGLE_NOTES[rowIndex];
  const ctx = getAudioCtx();
  if (!note || !ctx) return;
  const now = ctx.currentTime;
  // Crisp GameBoy square lead + gentle triangle octave bass
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(note.freq, now);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.11, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);

  const sub = ctx.createOscillator();
  const subGain = ctx.createGain();
  sub.type = 'triangle';
  sub.frequency.setValueAtTime(note.freq * 0.5, now);
  subGain.gain.setValueAtTime(0.06, now);
  subGain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
  sub.connect(subGain);
  subGain.connect(ctx.destination);
  sub.start(now);
  sub.stop(now + durationSec + 0.02);
}

export function loadJingle(projectId) {
  try {
    const all = JSON.parse(localStorage.getItem(JINGLE_STORAGE_KEY) || '{}');
    const item = all[projectId];
    if (item && Array.isArray(item.steps) && item.steps.length === 8) {
      return {bpm: Number(item.bpm) || 160, steps: item.steps.slice(0, 8)};
    }
  } catch {}
  return {bpm: JINGLE_PRESETS.entrance.bpm, steps: JINGLE_PRESETS.entrance.steps.slice()};
}

export function saveJingle(projectId, jingle) {
  try {
    const all = JSON.parse(localStorage.getItem(JINGLE_STORAGE_KEY) || '{}');
    all[projectId] = {bpm: jingle.bpm, steps: jingle.steps.slice(0, 8)};
    localStorage.setItem(JINGLE_STORAGE_KEY, JSON.stringify(all));
  } catch {}
}

// ============================================================================
// 3. Original Game Cartridge Cover Sticker Generator (900x1050 PNG)
// ============================================================================
function drawPixelGrid(c, pixels, w, h, dx, dy, dw, dh) {
  if (!pixels?.length) return;
  const sx = dw / w, sy = dh / h;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const col = pixels[y * w + x];
      if (!col) continue;
      c.fillStyle = col;
      c.fillRect(Math.floor(dx + x * sx), Math.floor(dy + y * sy), Math.ceil(sx), Math.ceil(sy));
    }
  }
}

export function drawCartridgeCover({title = '我的原創遊戲', gameCanvas = null, heroPixels = null, heroSize = 32, trainer = null}) {
  const out = document.createElement('canvas');
  out.width = 900;
  out.height = 1050;
  const c = out.getContext('2d');
  c.imageSmoothingEnabled = false;

  // Warm craft sticker sheet background + dashed cut guide
  c.fillStyle = '#f8f2e4';
  c.fillRect(0, 0, 900, 1050);
  c.save();
  c.strokeStyle = '#c8b496';
  c.lineWidth = 4;
  c.setLineDash([16, 12]);
  c.beginPath();
  c.roundRect(24, 24, 852, 1002, 46);
  c.stroke();
  c.restore();

  // Molded Collectible Cartridge Shell
  c.fillStyle = '#3a2b1f';
  c.beginPath(); c.roundRect(62, 62, 776, 932, 42); c.fill();
  c.fillStyle = '#fffdf8';
  c.beginPath(); c.roundRect(54, 52, 776, 932, 42); c.fill();
  c.strokeStyle = '#3a2b1f';
  c.lineWidth = 8;
  c.stroke();

  // Molded cartridge top grip ridges
  c.fillStyle = '#efe3cc';
  for (let i = 0; i < 4; i++) {
    c.beginPath(); c.roundRect(110, 82 + i * 20, 664, 10, 5); c.fill();
  }
  // Center oval brand recess on grip
  c.fillStyle = '#ffcf4d';
  c.beginPath(); c.roundRect(272, 82, 340, 70, 35); c.fill();
  c.strokeStyle = '#3a2b1f'; c.lineWidth = 5; c.stroke();
  c.fillStyle = '#3a2b1f';
  c.font = '900 28px "PingFang TC",sans-serif';
  c.textAlign = 'center';
  c.fillText('BLOCKPOKE 1.75G', 442, 127);

  // Inner Glossy Sticker Artwork Area
  c.save();
  c.beginPath(); c.roundRect(96, 184, 692, 740, 28); c.clip();
  c.fillStyle = '#fff9ec';
  c.fillRect(96, 184, 692, 740);
  // Coral-Red Poké Banner across top of sticker
  c.fillStyle = '#ef5a52';
  c.fillRect(96, 184, 692, 134);
  c.fillStyle = '#3a2b1f';
  c.fillRect(96, 312, 692, 10);

  // Banner Text
  c.fillStyle = '#ffe99c';
  c.font = '900 22px "PingFang TC",sans-serif';
  c.textAlign = 'left';
  c.fillText('ORIGINAL ARCADE CARTRIDGE · 原創遊戲卡匣', 132, 232);
  c.fillStyle = '#ffffff';
  c.font = '900 44px "PingFang TC",sans-serif';
  c.fillText(String(title || '我的原創遊戲').slice(0, 14), 132, 290, 620);

  // Circular Live Game Screenshot Medallion!
  const cx = 442, cy = 534, rad = 186;
  c.fillStyle = '#3a2b1f';
  c.beginPath(); c.arc(cx, cy, rad + 16, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#ffcf4d';
  c.beginPath(); c.arc(cx, cy, rad + 8, 0, Math.PI * 2); c.fill();
  c.save();
  c.beginPath(); c.arc(cx, cy, rad, 0, Math.PI * 2); c.clip();
  c.fillStyle = '#4ea6e8';
  c.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  if (gameCanvas && gameCanvas.width > 0 && gameCanvas.height > 0) {
    c.drawImage(gameCanvas, cx - rad, cy - rad, rad * 2, rad * 2);
  } else if (heroPixels) {
    drawPixelGrid(c, heroPixels, heroSize, heroSize, cx - 110, cy - 110, 220, 220);
  }
  c.restore();

  // Floating Hero Sticker Badge on Bottom-Right of Medallion
  if (heroPixels?.some(Boolean)) {
    c.fillStyle = '#ffffff';
    c.beginPath(); c.arc(624, 650, 74, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#3a2b1f'; c.lineWidth = 6; c.stroke();
    drawPixelGrid(c, heroPixels, heroSize, heroSize, 568, 594, 112, 112);
  }

  // Bottom Author & Controls Strip
  c.fillStyle = '#fff3d6';
  c.beginPath(); c.roundRect(126, 756, 632, 134, 22); c.fill();
  c.strokeStyle = '#e0c696'; c.lineWidth = 4; c.stroke();

  if (trainer?.pixels?.some(Boolean)) {
    c.fillStyle = '#ffffff';
    c.beginPath(); c.roundRect(148, 774, 98, 98, 18); c.fill();
    c.strokeStyle = '#d6c19d'; c.lineWidth = 3; c.stroke();
    drawPixelGrid(c, trainer.pixels, 32, 32, 155, 781, 84, 84);
  }
  const textX = trainer?.pixels?.some(Boolean) ? 268 : 156;
  c.fillStyle = '#7d6246';
  c.font = '800 22px "PingFang TC",sans-serif';
  c.textAlign = 'left';
  c.fillText('小小遊戲製作人', textX, 808);
  c.fillStyle = '#3a2b1f';
  c.font = '900 34px "PingFang TC",sans-serif';
  c.fillText(trainer?.name || '布拉克訓練家', textX, 856, 300);

  // Control feature pills
  c.fillStyle = '#2cb56c';
  c.beginPath(); c.roundRect(574, 780, 162, 40, 20); c.fill();
  c.fillStyle = '#ffffff';
  c.font = '900 20px "PingFang TC",sans-serif';
  c.textAlign = 'center';
  c.fillText('👆 圓屏觸控', 655, 807);

  c.fillStyle = '#ff9838';
  c.beginPath(); c.roundRect(574, 832, 162, 40, 20); c.fill();
  c.fillStyle = '#ffffff';
  c.fillText('📳 體感搖晃', 655, 859);

  c.restore();
  // Re-stroke sticker inner border cleanly
  c.strokeStyle = '#3a2b1f';
  c.lineWidth = 6;
  c.beginPath(); c.roundRect(96, 184, 692, 740, 28); c.stroke();

  return out;
}

// ============================================================================
// 4. Classroom Pokédex Group Poster Generator (營隊全班圖鑑大合照產生器!)
// ============================================================================
export function drawClassPokedexPoster(entries, {title = '布拉克星球・小小訓練家全班圖鑑', subtitle = 'BLOCKPOKE 1.75G CREATIVE CAMP', xiaobuImg = null} = {}) {
  const list = entries.slice(0, 36);
  const cols = list.length <= 4 ? Math.max(2, list.length) : list.length <= 9 ? 3 : 4;
  const rows = Math.max(1, Math.ceil(list.length / cols));
  const width = 1600;
  const headerH = 240;
  const cardH = 310;
  const gap = 28;
  const padX = 64;
  const footerH = 88;
  const height = headerH + rows * cardH + (rows - 1) * gap + footerH + 40;

  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const c = out.getContext('2d');
  c.imageSmoothingEnabled = false;

  // Warm sunlit cream craft desk background with subtle dot grid
  c.fillStyle = '#f8f2e4';
  c.fillRect(0, 0, width, height);
  c.fillStyle = '#e5d8c0';
  for (let y = 20; y < height; y += 32) {
    for (let x = 20; x < width; x += 32) {
      c.fillRect(x, y, 3, 3);
    }
  }

  // Coral-Red & Cream Hero Header Card
  c.fillStyle = '#3a2b1f';
  c.beginPath(); c.roundRect(54, 42, width - 108, 166, 36); c.fill();
  c.fillStyle = '#ef5a52';
  c.beginPath(); c.roundRect(48, 34, width - 108, 166, 36); c.fill();
  c.strokeStyle = '#3a2b1f'; c.lineWidth = 6; c.stroke();

  // Official Xiaobu mascot sticker on left of banner
  if (xiaobuImg && xiaobuImg.complete && xiaobuImg.naturalWidth > 0) {
    c.save();
    c.imageSmoothingEnabled = true;
    c.fillStyle = '#fff9ec';
    c.beginPath(); c.arc(146, 117, 62, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#3a2b1f'; c.lineWidth = 5; c.stroke();
    c.drawImage(xiaobuImg, 94, 67, 104, 100);
    c.restore();
  }

  c.fillStyle = '#ffe99c';
  c.font = '900 24px "PingFang TC",sans-serif';
  c.textAlign = 'left';
  c.fillText(`${subtitle}　·　共收錄 ${list.length} 隻原創夥伴`, 236, 92);
  c.fillStyle = '#ffffff';
  c.font = '900 52px "PingFang TC",sans-serif';
  c.fillText(title, 236, 158, width - 340);

  // Student Partner Cards Grid
  const cardW = Math.floor((width - padX * 2 - gap * (cols - 1)) / cols);
  list.forEach((item, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = padX + col * (cardW + gap);
    const y = headerH + row * (cardH + gap);
    const proto = COMPANION_PROTOTYPES.find(p => p.id === Number(item.companionBase)) || COMPANION_PROTOTYPES[4];

    // Tactile card shadow + cream body
    c.fillStyle = '#dfd1b8';
    c.beginPath(); c.roundRect(x, y + 7, cardW, cardH, 26); c.fill();
    c.fillStyle = '#fffdf8';
    c.beginPath(); c.roundRect(x, y, cardW, cardH, 26); c.fill();
    c.strokeStyle = '#d6c5a7'; c.lineWidth = 4; c.stroke();

    // Top row: Dex Number + Element Pill
    c.fillStyle = '#fff2cc';
    c.beginPath(); c.roundRect(x + 18, y + 16, 86, 30, 12); c.fill();
    c.fillStyle = '#754e0c';
    c.font = '900 17px monospace';
    c.textAlign = 'center';
    c.fillText(`NO.${String(idx + 1).padStart(3, '0')}`, x + 61, y + 37);

    c.fillStyle = proto.bg;
    c.beginPath(); c.roundRect(x + cardW - 118, y + 16, 100, 30, 15); c.fill();
    c.strokeStyle = proto.color; c.lineWidth = 2; c.stroke();
    c.fillStyle = proto.color;
    c.font = '800 16px "PingFang TC",sans-serif';
    c.fillText(`${proto.emoji} ${proto.type.split('/')[0].trim()}`, x + cardW - 68, y + 37);

    // Soft circular stage behind pixel partner
    c.fillStyle = proto.bg;
    c.beginPath(); c.arc(x + cardW / 2, y + 142, 78, 0, Math.PI * 2); c.fill();

    // Crisp integer-scaled pixel art partner!
    const pixels = item.frames?.[0] || item.pixels || [];
    const sz = item.width || 32;
    drawPixelGrid(c, pixels, sz, sz, x + cardW / 2 - 68, y + 74, 136, 136);

    // Partner Name + Frame Badge
    c.fillStyle = '#3a2b1f';
    c.font = '900 28px "PingFang TC",sans-serif';
    c.textAlign = 'center';
    const cleanName = String(item.name || '小夥伴').replace(/（範例）/, '').slice(0, 10);
    c.fillText(cleanName, x + cardW / 2, y + 258, cardW - 36);

    c.fillStyle = '#8a725b';
    c.font = '700 17px "PingFang TC",sans-serif';
    const subTxt = item.author ? `訓練家：${item.author}` : `${sz}×${sz} · ${(item.frames?.length || 1)} 格動畫`;
    c.fillText(subTxt, x + cardW / 2, y + 288, cardW - 36);
  });

  // Footer Stamp
  c.fillStyle = '#8a725b';
  c.font = '800 22px "PingFang TC",sans-serif';
  c.textAlign = 'center';
  c.fillText('✦ BlockPoke 1.75G · 布拉克星球原創寶可夢圖鑑紀念海報 ✦', width / 2, height - 34);

  return out;
}
