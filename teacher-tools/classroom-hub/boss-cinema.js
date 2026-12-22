// BlockPoke 1.75G Classroom Hub — Hi-Bit Multi-Action Boss Raid & Dual-Screen Cinema Engine (2.5s Pacing)
import { PARTNER_SHEETS, BOSS_SHEETS, BOSS_EXTRA_SHEETS, BG_URLS } from './boss-cinema-meta.js?v=7';

const P_IMGS = {};
Object.entries(PARTNER_SHEETS).forEach(([k, v]) => { const im = new Image(); im.src = v.src; P_IMGS[k] = im; });
const B_IMGS = {};
Object.entries(BOSS_SHEETS).forEach(([k, v]) => { const im = new Image(); im.src = v.src; B_IMGS[k] = im; });
const B_EXTRA_IMGS = {};
Object.entries(BOSS_EXTRA_SHEETS).forEach(([bid, map]) => {
  B_EXTRA_IMGS[bid] = {};
  Object.entries(map).forEach(([tag, v]) => { const im = new Image(); im.src = v.src; B_EXTRA_IMGS[bid][tag] = im; });
});
const BG_IMGS = {};
Object.entries(BG_URLS).forEach(([k, url]) => { const im = new Image(); im.src = url; BG_IMGS[k] = im; });

// 2.5-Second Golden Move Pacing (windup 0.48s + cross-screen parabolic flight 1.10s + impact burst 0.92s = 2.50s)
const PACE_25 = { windup: 0.48, watchArc: 0.65, bigArc: 1.10, slamArc: 1.24, tackleArc: 0.80, impact: 0.92, ultDur: 5.8 };

const BOSS_PROFILES = {
  '150':  { name: '超夢',       ultName: '精神擊破',   color: '#c084fc', c2: '#f3e8ff', scaleBig: 2.35, scaleWatch: 1.02, behaviors: ['levitate_glide', 'psychic_teleport', 'meditate_float'] },
  '151':  { name: '夢幻',       ultName: '起源超新星', color: '#f472b6', c2: '#fdf2f8', scaleBig: 2.35, scaleWatch: 1.02, behaviors: ['playful_fly', 'twirl_bubble', 'swoop_loop'] },
  '384':  { name: '烈空坐',     ultName: '畫龍點睛',   color: '#34d399', c2: '#d1fae5', scaleBig: 2.02, scaleWatch: 0.90, behaviors: ['dragon_sky_soar', 'dragon_rear_roar', 'dragon_dive_sweep'] },
  '493':  { name: '阿爾宙斯',   ultName: '制裁光礫',   color: '#fde047', c2: '#fefce8', scaleBig: 2.22, scaleWatch: 0.96, behaviors: ['steed_walk', 'steed_rear_up', 'divine_hover'] },
  '718':  { name: '基格爾德',   ultName: '核心懲罰者', color: '#2dd4bf', c2: '#ccfbf1', scaleBig: 2.35, scaleWatch: 1.00, behaviors: ['titan_march', 'titan_wings_spread', 'titan_guard'] },
  '888':  { name: '蒼響 劍之王',ultName: '巨獸斬',     color: '#38bdf8', c2: '#e0f2fe', scaleBig: 2.02, scaleWatch: 0.90, behaviors: ['wolf_gallop', 'sword_flourish', 'wolf_leap'] },
  '890':  { name: '無極汰那',   ultName: '無極光束',   color: '#fb7185', c2: '#ffe4e6', scaleBig: 1.98, scaleWatch: 0.86, behaviors: ['cosmic_swoop', 'storm_core_flare', 'high_coil'] },
  '1007': { name: '故勒頓',     ultName: '全開猛撞',   color: '#fb923c', c2: '#ffedd5', scaleBig: 2.42, scaleWatch: 1.04, behaviors: ['primal_stride', 'primal_stand_roar', 'volcano_leap'] },
  '1008': { name: '密勒頓',     ultName: '閃電猛衝',   color: '#818cf8', c2: '#e0e7ff', scaleBig: 1.96, scaleWatch: 0.86, behaviors: ['plasma_cruise', 'electro_drift_dash', 'hover_scan'] },
};

const MOVES = [
  { id: 'fire',     color: '#fb923c', c2: '#fef08a', melee: false },
  { id: 'elec',     color: '#facc15', c2: '#fef9c3', melee: false },
  { id: 'water',    color: '#38bdf8', c2: '#e0f2fe', melee: false },
  { id: 'leaf',     color: '#4ade80', c2: '#dcfce7', melee: false },
  { id: 'ice',      color: '#67e8f9', c2: '#ecfeff', melee: false },
  { id: 'meteor',   color: '#f43f5e', c2: '#fde047', melee: false },
  { id: 'bodyslam', color: '#f59e0b', c2: '#fffbeb', melee: true  },
  { id: 'tackle',   color: '#a78bfa', c2: '#f5f3ff', melee: true  },
];

function speciesToPartnerId(speciesId, idx = 0) {
  const s = Number(speciesId || 0);
  if (s === 25) return 'p_25';
  if (s === 4 || s === 5 || s === 6) return 'p_4';
  if (s === 7 || s === 8 || s === 9) return 'p_7';
  if (s === 1 || s === 2 || s === 3) return 'p_1';
  const fallback = ['p_xiaobu', 'p_25', 'p_4', 'p_7', 'p_1'];
  return fallback[idx % fallback.length];
}

function quadBezier(t, p0, p1, p2) {
  const u = 1 - t;
  return { x: u*u*p0.x + 2*u*t*p1.x + t*t*p2.x, y: u*u*p0.y + 2*u*t*p1.y + t*t*p2.y };
}
function quadTangent(t, p0, p1, p2) {
  return Math.atan2(2*(1-t)*(p1.y - p0.y) + 2*t*(p2.y - p1.y), 2*(1-t)*(p1.x - p0.x) + 2*t*(p2.x - p1.x));
}
function pxRect(ctx, x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
function pxCircle(ctx, cx, cy, r, color) {
  ctx.fillStyle = color; const r2 = r*r, step = r > 18 ? 4 : 2;
  for (let dy = -r; dy <= r; dy += step) {
    const dxMax = Math.floor(Math.sqrt(Math.max(0, r2 - dy*dy)));
    ctx.fillRect(Math.round(cx - dxMax), Math.round(cy + dy), Math.max(step, dxMax*2), step);
  }
}
function getSheetFrame(meta, actName, elapsedSec, loop = true) {
  const act = meta.acts[actName] || meta.acts.idle;
  if (!act || act.count <= 1) return act ? act.start : 0;
  let total = 0; for (let i = 0; i < act.ms.length; i++) total += act.ms[i];
  let tm = elapsedSec * 1000;
  tm = loop ? (tm % Math.max(1, total)) : Math.min(total - 1, Math.max(0, tm));
  let acc = 0;
  for (let i = 0; i < act.ms.length; i++) { acc += act.ms[i]; if (tm < acc) return act.start + i; }
  return act.start + act.count - 1;
}
function getExtraFrame(exMeta, elapsedSec) {
  let total = 0; for (let i = 0; i < exMeta.ms.length; i++) total += exMeta.ms[i];
  let tm = (elapsedSec * 1000) % Math.max(1, total), acc = 0;
  for (let i = 0; i < exMeta.ms.length; i++) { acc += exMeta.ms[i]; if (tm < acc) return i; }
  return 0;
}

export class BossCinemaEngine {
  constructor() {
    this.speciesId = '150';
    this.t = 0;
    this.lastTs = performance.now();
    this.hpPct = 100;
    this.bossHp = 6000;
    this.bossMaxHp = 6000;
    this.bossVictory = false;
    this.combo = 0;
    this.comboTimer = 0;
    this.autoUltBossId = 0;
    this.lastBossId = 0;

    // 8 foreground classmate slots synced dynamically with live classroom roster
    this.seats = [
      { x: 58,  mac: '', name: '小布', pid: 'p_xiaobu', mode: 'idle', timer: 0, t0: 0 },
      { x: 136, mac: '', name: '小安', pid: 'p_25',     mode: 'idle', timer: 0, t0: 0 },
      { x: 214, mac: '', name: '小美', pid: 'p_4',      mode: 'idle', timer: 0, t0: 0 },
      { x: 292, mac: '', name: '阿豪', pid: 'p_7',      mode: 'idle', timer: 0, t0: 0 },
      { x: 370, mac: '', name: '朵拉', pid: 'p_1',      mode: 'idle', timer: 0, t0: 0 },
      { x: 448, mac: '', name: '小軒', pid: 'p_25',     mode: 'idle', timer: 0, t0: 0 },
      { x: 526, mac: '', name: '樂樂', pid: 'p_4',      mode: 'idle', timer: 0, t0: 0 },
      { x: 596, mac: '', name: '波比', pid: 'p_7',      mode: 'idle', timer: 0, t0: 0 },
    ];

    this.ai = {
      behIdx: 0, timer: 0, dur: 4.8,
      x: 320, y: 300, facingRight: false, bankRot: 0,
      label: '🔮 念力懸浮滑翔', useExtra: null, forceAct: null,
      afterimages: [], teleportFlash: 0,
    };

    this.bossHitFlash = 0;
    this.bossHurtTimer = 0;
    this.bossShake = 0;
    this.bossSquash = 0;
    this.bossDizzy = 0;
    this.bossOffX = 0;
    this.bigShake = 0;
    this.bigFlash = 0;
    this.bigFlashColor = '#ffffff';
    this.ult = null;

    this.bigArcs = [];
    this.bigImpacts = [];
    this.bigParticles = [];
    this.bigFloats = [];
    this.watchArcs = [];
    this.watchParticles = [];
    this.watchPartnerMode = 'idle';
    this.watchPartnerT0 = 0;
    this.watchPartnerTimer = 0;
    this.watchSpark = 0;
    this.watchSparkColor = '#fde047';
    this._hitBuf = document.createElement('canvas');
    this._hitCtx = this._hitBuf.getContext('2d');
  }

  setBoss(speciesId, curHp = 6000, maxHp = 6000, phase = 1, bossId = 0) {
    const sid = String(speciesId || 150);
    const newRaid = bossId && this.lastBossId !== bossId;
    if (this.speciesId !== sid || newRaid) {
      this.speciesId = BOSS_PROFILES[sid] ? sid : '150';
      if (newRaid) this.lastBossId = bossId;
      this.ai.behIdx = 0; this.ai.timer = 0; this.ai.x = 320; this.ai.y = 300;
      this.ai.afterimages = []; this.ult = null;
      this.bigArcs = []; this.bigImpacts = []; this.bigParticles = [];
      this.bigFloats = []; this.combo = 0; this.comboTimer = 0;
    }
    this.bossHp = curHp;
    this.bossMaxHp = Math.max(1, maxHp);
    this.hpPct = Math.max(0, Math.min(100, Math.round((curHp * 100) / this.bossMaxHp)));
    this.bossVictory = (phase === 2);
    if (phase === 1 && curHp <= maxHp * 0.5 && curHp > 0 && bossId && this.autoUltBossId !== bossId) {
      this.autoUltBossId = bossId;
      this.triggerUltimate();
    }
  }

  syncStudents(studentsMap) {
    if (!studentsMap || !studentsMap.size) return;
    const arr = Array.from(studentsMap.values()).slice(0, 8);
    arr.forEach((st, idx) => {
      const s = this.seats[idx];
      s.mac = st.mac || '';
      s.name = (st.trainerName || `夥伴${idx + 1}`).slice(0, 4);
      s.pid = speciesToPartnerId(st.speciesId, idx);
    });
  }

  nextBehavior() {
    const prof = BOSS_PROFILES[this.speciesId] || BOSS_PROFILES['150'];
    this.ai.behIdx = (this.ai.behIdx + 1) % prof.behaviors.length;
    this.ai.timer = 0;
    this.ai.afterimages = [];
  }

  triggerUltimate() {
    if (this.ult) return;
    const prof = BOSS_PROFILES[this.speciesId] || BOSS_PROFILES['150'];
    this.ult = {
      id: this.speciesId, prof, t: 0, dur: PACE_25.ultDur,
      tStage2: 1.7, tStage3: 3.0, tDrop: 3.9,
    };
  }

  spawnStudentHit(mac, trainerName, speciesId, dmg, crit) {
    let idx = this.seats.findIndex(s => s.mac && s.mac === mac);
    if (idx < 0) idx = Math.floor(Math.random() * this.seats.length);
    const seat = this.seats[idx];
    if (trainerName) seat.name = trainerName.slice(0, 4);
    if (speciesId) seat.pid = speciesToPartnerId(speciesId, idx);
    seat.mode = 'attack'; seat.t0 = this.t; seat.timer = 0.85;

    // Pick elemental or melee move nicely matched to partner or randomized!
    let move;
    if (crit && Math.random() < 0.45) move = MOVES[6]; // Body Slam face-down!
    else if (seat.pid === 'p_4') move = MOVES[0];      // Fire
    else if (seat.pid === 'p_25') move = MOVES[1];     // Elec
    else if (seat.pid === 'p_7') move = MOVES[2];      // Water
    else if (seat.pid === 'p_1') move = MOVES[3];      // Leaf
    else move = MOVES[Math.floor(Math.random() * MOVES.length)];

    const tx = this.ai.x, ty = Math.max(88, this.ai.y - 76);
    const apexY = move.id === 'bodyslam' ? Math.min(12, ty - 120) : (move.id === 'tackle' ? Math.min(196, ty + 8) : Math.min(40, ty - 95));
    const dur = move.id === 'bodyslam' ? PACE_25.slamArc : (move.id === 'tackle' ? PACE_25.tackleArc : PACE_25.bigArc);

    this.bigArcs.push({
      move, partnerId: seat.pid, seatIdx: idx, trainerName: trainerName || seat.name,
      t: 0, dur, delay: 0,
      p0: { x: seat.x, y: 354 },
      p1: { x: (seat.x + tx) * 0.5 + (seat.x < tx ? -16 : 16), y: apexY },
      p2: { x: tx, y: move.id === 'bodyslam' ? ty - 20 : ty },
      offY: move.id === 'bodyslam' ? -20 : 0,
      phase: 'attack', dmg: Math.max(1, Number(dmg) || 45), crit: !!crit, trail: [],
    });

    // Also trigger Watch Preview UP-RIGHT parabolic shot!
    this.watchPartnerMode = 'attack'; this.watchPartnerT0 = this.t; this.watchPartnerTimer = 0.7;
    this.watchArcs.push({
      move, partnerId: 'p_xiaobu', t: 0, dur: PACE_25.watchArc,
      p0: { x: 74, y: 148 }, p1: { x: 126, y: 42 }, p2: { x: 228, y: 60 }, sparked: false,
    });
  }

  update(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.t += dt;
    this._updateBossAI(dt);

    if (this.comboTimer > 0) { this.comboTimer -= dt; if (this.comboTimer <= 0) this.combo = 0; }
    if (this.bossHitFlash > 0) this.bossHitFlash = Math.max(0, this.bossHitFlash - dt);
    if (this.bossHurtTimer > 0) this.bossHurtTimer = Math.max(0, this.bossHurtTimer - dt);
    if (this.bossShake > 0) this.bossShake = Math.max(0, this.bossShake - dt * 34);
    if (this.bigShake > 0) this.bigShake = Math.max(0, this.bigShake - dt * 26);
    if (this.bigFlash > 0) this.bigFlash = Math.max(0, this.bigFlash - dt * 1.4);
    if (this.bossSquash > 0) this.bossSquash = Math.max(0, this.bossSquash - dt * 1.6);
    if (this.bossDizzy > 0) this.bossDizzy = Math.max(0, this.bossDizzy - dt);
    this.bossOffX *= Math.pow(0.03, dt);
    if (this.watchSpark > 0) this.watchSpark = Math.max(0, this.watchSpark - dt * 3);
    if (this.watchPartnerTimer > 0) { this.watchPartnerTimer -= dt; if (this.watchPartnerTimer <= 0) this.watchPartnerMode = 'idle'; }

    this.seats.forEach(s => { if (s.timer > 0) { s.timer -= dt; if (s.timer <= 0) s.mode = 'idle'; } });

    const liveX = this.ai.x, liveY = Math.max(88, this.ai.y - 76);
    for (let i = this.bigArcs.length - 1; i >= 0; i--) {
      const a = this.bigArcs[i];
      if (a.phase === 'attack') { a.p2.x = liveX; a.p2.y = liveY + (a.offY || 0); }
      a.t += dt / a.dur;
      const tc = Math.min(1, a.t), pos = quadBezier(tc, a.p0, a.p1, a.p2);
      a.trail.push({ x: pos.x, y: pos.y }); if (a.trail.length > 10) a.trail.shift();
      if (a.phase === 'attack' && Math.random() < 0.8) {
        this.bigParticles.push({ x: pos.x + (Math.random()-0.5)*8, y: pos.y + (Math.random()-0.5)*8, vx: (Math.random()-0.5)*26, vy: (Math.random()-0.5)*26, size: 5, color: Math.random()<0.45 ? a.move.c2 : a.move.color, life: 0.34, maxLife: 0.34 });
      }
      if (a.t >= 1) {
        if (a.phase === 'attack') {
          this._applyImpact(a);
          if (a.move.melee) {
            a.phase = 'return'; a.t = 0; a.dur = 0.56;
            const seat = this.seats[a.seatIdx];
            a.p0 = { x: a.p2.x, y: a.p2.y };
            a.p1 = { x: (a.p2.x + seat.x)*0.5, y: 110 };
            a.p2 = { x: seat.x, y: 354 };
            a.trail = [];
            continue;
          }
          this.bigArcs.splice(i, 1);
        } else {
          this.bigArcs.splice(i, 1);
        }
      }
    }

    for (let i = this.watchArcs.length - 1; i >= 0; i--) {
      const a = this.watchArcs[i]; a.t += dt / a.dur;
      if (!a.sparked && a.t >= 0.62) { a.sparked = true; this.watchSpark = 1.0; this.watchSparkColor = a.move.color; }
      if (a.t >= 1) this.watchArcs.splice(i, 1);
    }

    if (this.ult) {
      this.ult.t += dt;
      this.ai.x += (320 - this.ai.x) * Math.min(1, dt * 4);
      this.ai.y += (295 - this.ai.y) * Math.min(1, dt * 4);
      if (this.ult.t >= this.ult.dur) this.ult = null;
    }

    for (let i = this.bigImpacts.length - 1; i >= 0; i--) { this.bigImpacts[i].t += dt / this.bigImpacts[i].dur; if (this.bigImpacts[i].t >= 1) this.bigImpacts.splice(i, 1); }
    for (let i = this.bigParticles.length - 1; i >= 0; i--) { const p = this.bigParticles[i]; p.x += p.vx*dt; p.y += p.vy*dt; p.vy += 105*dt; p.life -= dt; if (p.life <= 0) this.bigParticles.splice(i, 1); }
    for (let i = this.bigFloats.length - 1; i >= 0; i--) { const f = this.bigFloats[i]; f.y -= 28*dt; f.life -= dt; if (f.life <= 0) this.bigFloats.splice(i, 1); }
  }

  _applyImpact(a) {
    this.combo++; this.comboTimer = 5.0;
    this.bossHitFlash = 0.28; this.bossHurtTimer = 0.65;
    this.bossShake = a.move.melee ? 12 : 7;
    this.bigShake = a.move.melee ? 9 : 4;
    if (a.move.id === 'bodyslam') { this.bossSquash = 1.0; this.bossDizzy = 2.0; }
    else if (a.move.id === 'tackle') { this.bossDizzy = 2.2; this.bossOffX = 22; }
    const seat = this.seats[a.seatIdx];
    if (seat) { seat.mode = 'hop'; seat.t0 = this.t; seat.timer = 0.9; }
    this.bigImpacts.push({ type: a.move.id, x: a.p2.x, y: a.p2.y, color: a.move.color, c2: a.move.c2, t: 0, dur: PACE_25.impact });
    for (let i = 0; i < (a.move.melee ? 24 : 16); i++) {
      const ang = Math.random()*Math.PI*2, sp = 45 + Math.random()*145;
      this.bigParticles.push({ x: a.p2.x, y: a.p2.y, vx: Math.cos(ang)*sp, vy: Math.sin(ang)*sp - 28, size: 5, color: i%3===0 ? '#fff' : (i%2 ? a.move.color : a.move.c2), life: 0.65, maxLife: 0.65 });
    }
    this.bigFloats.push({
      x: a.p2.x + (Math.random()-0.5)*36, y: a.p2.y - 26,
      text: `${a.trainerName} -${a.dmg}${a.crit ? ' 暴擊!' : ''}`,
      color: a.crit ? '#fde047' : a.move.c2, big: a.crit, life: 1.3, maxLife: 1.3,
    });
  }

  _updateBossAI(dt) {
    const prof = BOSS_PROFILES[this.speciesId] || BOSS_PROFILES['150'];
    const ai = this.ai;
    if (this.ult) return;
    ai.timer += dt;
    if (ai.teleportFlash > 0) ai.teleportFlash = Math.max(0, ai.teleportFlash - dt * 2.8);
    if (ai.timer >= ai.dur) {
      ai.behIdx = (ai.behIdx + 1) % prof.behaviors.length;
      ai.timer = 0; ai.dur = 4.4 + Math.random() * 1.4; ai.afterimages = [];
    }
    const beh = prof.behaviors[ai.behIdx], p = Math.min(1, ai.timer / ai.dur);
    const prevX = ai.x, prevY = ai.y;
    ai.useExtra = null; ai.forceAct = null; ai.bankRot = 0;

    if (beh === 'dragon_sky_soar') {
      ai.label = '🐉 高空蛇形 8 字飛龍盤旋'; ai.useExtra = 'fly';
      const ang = p * Math.PI * 2; ai.x = 320 + Math.sin(ang)*195; ai.y = 200 + Math.sin(ang*2)*52;
      ai.facingRight = ai.x > prevX; ai.bankRot = Math.atan2(ai.y - prevY, Math.abs(ai.x - prevX)+0.5) * (ai.facingRight ? 0.35 : -0.35);
    } else if (beh === 'dragon_rear_roar') {
      ai.label = '🔥 降臨石台挺身昂首咆哮'; ai.useExtra = 'rear';
      ai.x += (320 - ai.x)*Math.min(1, dt*4); ai.y += (295 - ai.y)*Math.min(1, dt*4); ai.facingRight = false;
    } else if (beh === 'dragon_dive_sweep') {
      ai.label = '💨 低空俯衝雲海掠過'; ai.useExtra = 'fly';
      ai.x = 120 + p*400; ai.y = 175 + Math.sin(p*Math.PI)*95; ai.facingRight = true; ai.bankRot = Math.cos(p*Math.PI)*0.25;
    } else if (beh === 'playful_fly' || beh === 'swoop_loop') {
      ai.label = beh === 'playful_fly' ? '🌸 調皮飛來飛去嬉戲' : '✨ 星願俯衝繞圈';
      const ang = p * Math.PI * 2; ai.x = 320 + Math.cos(ang)*175; ai.y = 220 + Math.sin(ang*2)*54; ai.facingRight = ai.x > prevX;
    } else if (beh === 'twirl_bubble') {
      ai.label = '🫧 空中 360° 泡泡翻筋斗'; ai.useExtra = 'twirl';
      ai.x += (320 - ai.x)*Math.min(1, dt*3.5); ai.y = 225 + Math.sin(this.t*5)*16; ai.facingRight = false;
    } else if (beh === 'levitate_glide') {
      ai.label = '🔮 念力懸浮左右滑翔'; ai.x = 320 + Math.sin(p*Math.PI*2)*150; ai.y = 278 + Math.sin(this.t*3.5)*10; ai.facingRight = ai.x > prevX + 0.1;
    } else if (beh === 'psychic_teleport') {
      ai.label = '⚡ 念力瞬間移動換位';
      if (Math.abs(p - 0.25) < 0.02 || Math.abs(p - 0.65) < 0.02) { ai.teleportFlash = 1.0; ai.x = ai.x < 320 ? 465 : 175; ai.facingRight = ai.x < 320; }
      ai.y = 264 + Math.sin(this.t*4)*8;
    } else if (beh === 'meditate_float') {
      ai.label = '🌀 浮空冥想凝聚超能力'; ai.x += (320 - ai.x)*Math.min(1, dt*4); ai.y = 235 + Math.sin(this.t*3)*14; ai.facingRight = false; ai.forceAct = 'charge';
    } else if (beh === 'steed_walk') {
      ai.label = '🐴 神聖天馬左右優雅漫步'; ai.useExtra = 'walk'; ai.x = 320 + Math.sin(p*Math.PI*2)*155; ai.y = 306; ai.facingRight = ai.x > prevX;
    } else if (beh === 'steed_rear_up') {
      ai.label = '👑 揚蹄站起來！創世光輪解放'; ai.useExtra = 'rear'; ai.x += (320 - ai.x)*Math.min(1, dt*4); ai.y = 304; ai.facingRight = false;
    } else if (beh === 'divine_hover') {
      ai.label = '✨ 創世微浮凌空巡視'; ai.x = 320 + Math.cos(p*Math.PI*2)*110; ai.y = 266 + Math.sin(this.t*3.5)*10; ai.facingRight = ai.x > prevX;
    } else if (beh === 'wolf_gallop' || beh === 'wolf_leap') {
      ai.label = beh === 'wolf_gallop' ? '🐺 疾風蒼狼左右奔馳巡獵' : '💨 敏捷躍過月光祭壇'; ai.useExtra = 'walk';
      if (beh === 'wolf_gallop') { ai.x = 320 + Math.sin(p*Math.PI*2)*175; ai.y = 308; }
      else { ai.x = 160 + (p < 0.5 ? p*2 : (1-p)*2)*320; ai.y = 308 - Math.abs(Math.sin(p*Math.PI*2))*68; }
      ai.facingRight = ai.x > prevX;
    } else if (beh === 'sword_flourish') {
      ai.label = '⚔️ 拔劍揮斬！妖精王之劍閃耀'; ai.x += (320 - ai.x)*Math.min(1, dt*4); ai.y = 306; ai.facingRight = false; ai.forceAct = 'attack';
    } else if (beh === 'titan_march') {
      ai.label = '🤖 巨神重踏步左右巡邏'; ai.useExtra = 'walk'; ai.x = 320 + Math.sin(p*Math.PI*2)*135; ai.y = 308; ai.facingRight = ai.x > prevX;
    } else if (beh === 'titan_wings_spread' || beh === 'titan_guard') {
      ai.label = beh === 'titan_wings_spread' ? '💚 展開四翼挺身！胸口核心發光' : '🛡️ 守護神威嚇姿態';
      ai.x += (320 - ai.x)*Math.min(1, dt*4); ai.y = 306; ai.facingRight = false; if (beh === 'titan_wings_spread') ai.forceAct = 'charge';
    } else if (beh === 'cosmic_swoop' || beh === 'high_coil' || beh === 'storm_core_flare') {
      ai.label = beh === 'storm_core_flare' ? '⚡ 展開骨爪吸納猩紅雷暴' : '☄️ 猩紅天際毒龍蛇行盤旋';
      if (beh === 'storm_core_flare') { ai.x += (320 - ai.x)*Math.min(1, dt*4); ai.y = 248 + Math.sin(this.t*4)*10; ai.forceAct = 'charge'; }
      else { const ang = p*Math.PI*2; ai.x = 320 + Math.sin(ang)*175; ai.y = 235 + Math.sin(ang*2)*42; ai.facingRight = ai.x > prevX; }
    } else if (beh === 'primal_stride' || beh === 'volcano_leap') {
      ai.label = beh === 'primal_stride' ? '🦖 太古戰神左右奔巡' : '💥 大跳躍飛越熔岩裂谷'; ai.useExtra = 'walk';
      if (beh === 'primal_stride') { ai.x = 320 + Math.sin(p*Math.PI*2)*165; ai.y = 308; }
      else { ai.x = 175 + (p < 0.5 ? p*2 : (1-p)*2)*290; ai.y = 308 - Math.abs(Math.sin(p*Math.PI*2))*74; }
      ai.facingRight = ai.x > prevX;
    } else if (beh === 'primal_stand_roar') {
      ai.label = '🔥 站起來舉拳咆哮！羽冠燃燒'; ai.x += (320 - ai.x)*Math.min(1, dt*4); ai.y = 306; ai.facingRight = false; ai.forceAct = 'charge';
    } else if (beh === 'electro_drift_dash') {
      ai.label = '⚡ 極速電光 Z 字飄移甩尾';
      const seg = p < 0.5 ? p*2 : (1-p)*2; ai.x = 135 + seg*370; ai.y = 268 + Math.sin(p*Math.PI*4)*26;
      ai.facingRight = ai.x > prevX; ai.bankRot = ai.facingRight ? 0.16 : -0.16;
      ai.afterimages.push({ x: ai.x, y: ai.y, flip: ai.facingRight }); if (ai.afterimages.length > 5) ai.afterimages.shift();
    } else {
      ai.label = '🛸 反重力電漿懸浮巡航'; ai.x = 320 + Math.sin(p*Math.PI*2)*165; ai.y = 276 + Math.sin(this.t*4.5)*10; ai.facingRight = ai.x > prevX;
    }
  }

  _drawArena(ctx, w, h) {
    const bgImg = BG_IMGS[this.speciesId];
    ctx.imageSmoothingEnabled = false;
    if (bgImg && bgImg.complete && bgImg.naturalWidth) {
      if (w === h) {
        const srcH = bgImg.naturalHeight, sx = Math.round((bgImg.naturalWidth - srcH) / 2);
        ctx.drawImage(bgImg, sx, 0, srcH, srcH, 0, 0, w, h);
      } else ctx.drawImage(bgImg, 0, 0, w, h);
    } else pxRect(ctx, 0, 0, w, h, '#0f172a');

    const S = w / 640, SY = h / 400, P = Math.max(2, Math.round(3 * S)), t = this.t, id = this.speciesId;
    if (id === '150') for (let i = 0; i < 14; i++) pxRect(ctx, ((i%2===0?52:588)+Math.sin(t*2.4+i)*14)*S, (260-((t*34+i*29)%165))*SY, P, P, i%2?'#c084fc':'#67e8f9');
    else if (id === '151') for (let i = 0; i < 16; i++) pxRect(ctx, ((i*57+t*28)%640)*S, ((i*31+t*20+Math.sin(t*2+i)*12)%360)*SY, P+1, P, i%3===0?'#fef08a':'#fbcfe8');
    else if (id === '384') for (let i = 0; i < 14; i++) pxRect(ctx, ((i*71+t*38)%640)*S, (32+(i%5)*22+Math.sin(t*2+i)*10)*SY, P*3, P/2, 'rgba(110,231,183,0.6)');
    else if (id === '493') for (let i = 0; i < 16; i++) if (Math.sin(t*4+i)>-0.3) pxRect(ctx, ((i*63+Math.sin(t+i)*18)%640)*S, (360-((t*24+i*23)%340))*SY, P, P, i%2?'#fde047':'#fff');
    else if (id === '718') for (let i = 0; i < 16; i++) pxRect(ctx, ((i*53+Math.sin(t*1.6+i)*22)%640)*S, (320-((t*22+i*27)%270))*SY, P+1, P+1, i%2?'#2dd4bf':'#a7f3d0');
    else if (id === '888') for (let i = 0; i < 16; i++) pxRect(ctx, ((i*67+Math.sin(t*1.4+i)*24)%640)*S, ((90+i*19+Math.cos(t*1.9+i)*14)%320)*SY, P, P, i%3===0?'#fde047':'#7dd3fc');
    else if (id === '890') for (let i = 0; i < 14; i++) pxRect(ctx, ((i*59+t*42)%640)*S, ((i*29+Math.sin(t*3+i)*18)%260)*SY, P, P, '#fb7185');
    else if (id === '1007') for (let i = 0; i < 20; i++) pxRect(ctx, ((i*49+Math.sin(t*2.2+i)*18)%640)*S, (h-((t*52+i*29)%h)), P, P, i%2?'#fde047':'#fb923c');
    else for (let i = 0; i < 14; i++) pxRect(ctx, ((i*73+t*55)%640)*S, (65+(i%6)*44)*SY, P*3, P/2, i%2?'#38bdf8':'#c084fc');
  }

  _drawBoss(ctx, cx, feetY, scale, isWatch) {
    const id = this.speciesId, prof = BOSS_PROFILES[id] || BOSS_PROFILES['150'], ai = this.ai, u = this.ult;
    const useEx = (!u && this.bossHurtTimer <= 0 && ai.useExtra && BOSS_EXTRA_SHEETS[id] && BOSS_EXTRA_SHEETS[id][ai.useExtra]) ? ai.useExtra : null;
    let img, sx, cw, ch, dw, dh;
    if (useEx) {
      const exMeta = BOSS_EXTRA_SHEETS[id][useEx]; img = B_EXTRA_IMGS[id][useEx];
      if (!img || !img.complete || !img.naturalWidth) return;
      cw = exMeta.cw; ch = exMeta.ch; sx = getExtraFrame(exMeta, this.t) * cw;
      const exScale = (useEx === 'rear' ? 1.12 : 0.96) * ((BOSS_SHEETS[id].ch * scale) / Math.max(24, ch));
      dw = Math.round(cw * exScale); dh = Math.round(ch * exScale);
    } else {
      const meta = BOSS_SHEETS[id]; img = B_IMGS[id];
      if (!meta || !img || !img.complete || !img.naturalWidth) return;
      let act = ai.forceAct || 'idle', el = this.t;
      if (this.bossHurtTimer > 0) { act = 'hurt'; el = 0.65 - this.bossHurtTimer; }
      else if (u) { act = u.t < u.tStage2 ? 'charge' : 'attack'; el = u.t; }
      cw = meta.cw; ch = meta.ch; sx = getSheetFrame(meta, act, el, true) * cw;
      dw = Math.round(cw * scale); dh = Math.round(ch * scale);
    }

    const dizzyW = this.bossDizzy > 0 ? Math.sin(this.t * 28) * (isWatch ? 5 : 11) : 0;
    const shakeX = this.bossShake > 0 ? (Math.random()-0.5)*this.bossShake*(isWatch?0.5:1) : 0;
    const dx = Math.round(cx + (isWatch ? 0 : this.bossOffX) + dizzyW + shakeX);
    const dy = Math.round(feetY);
    const sqX = 1 + this.bossSquash * 0.38, sqY = 1 - this.bossSquash * 0.44;
    const groundY = isWatch ? 132 : 306;
    const altRatio = Math.max(0.35, 1 - Math.max(0, groundY - dy) / (isWatch ? 100 : 220));
    pxCircle(ctx, dx, groundY - 2, Math.round(dw * 0.34 * altRatio), 'rgba(0,0,0,0.42)');

    ctx.save(); ctx.translate(dx, dy); ctx.rotate(isWatch ? 0 : ai.bankRot);
    const flipH = (!isWatch && !u && ai.facingRight);
    ctx.scale(flipH ? -sqX : sqX, sqY);
    if (u || this.hpPct <= 50) pxCircle(ctx, 0, -dh*0.48, Math.max(dw, dh)*0.48, prof.color + (u ? '42' : '22'));
    ctx.imageSmoothingEnabled = false;
    if (this.bossHitFlash > 0 && this._hitBuf && this._hitCtx) {
      if (this._hitBuf.width !== cw || this._hitBuf.height !== ch) {
        this._hitBuf.width = cw;
        this._hitBuf.height = ch;
      }
      const hc = this._hitCtx;
      hc.globalCompositeOperation = 'source-over';
      hc.clearRect(0, 0, cw, ch);
      hc.imageSmoothingEnabled = false;
      hc.drawImage(img, sx, 0, cw, ch, 0, 0, cw, ch);
      hc.globalCompositeOperation = 'source-atop';
      hc.fillStyle = 'rgba(255,255,255,0.72)';
      hc.fillRect(0, 0, cw, ch);
      hc.globalCompositeOperation = 'source-over';
      ctx.drawImage(this._hitBuf, 0, 0, cw, ch, Math.round(-dw/2), Math.round(-dh), dw, dh);
    } else {
      ctx.drawImage(img, sx, 0, cw, ch, Math.round(-dw/2), Math.round(-dh), dw, dh);
    }
    ctx.restore();

    if (this.bossDizzy > 0) {
      for (let s = 0; s < 3; s++) {
        const a = this.t * 9 + s * (Math.PI * 2 / 3);
        pxRect(ctx, dx + Math.cos(a)*(isWatch?24:50) - 4, dy - dh - 8 + Math.sin(a)*(isWatch?6:12) - 4, isWatch?5:8, isWatch?5:8, '#fde047');
      }
    }
  }

  _drawPartner(ctx, pid, cx, feetY, scale, mode, elapsed) {
    const meta = PARTNER_SHEETS[pid], img = P_IMGS[pid];
    if (!meta || !img || !img.complete || !img.naturalWidth) return;
    const act = meta.acts[mode] ? mode : 'idle';
    const fi = getSheetFrame(meta, act, elapsed, act === 'idle' || act === 'hop');
    const dw = Math.round(meta.cw * scale), dh = Math.round(meta.ch * scale);
    const oy = (pid === 'p_xiaobu' && mode === 'hop') ? -Math.abs(Math.sin(elapsed * 10)) * 12 : 0;
    pxCircle(ctx, cx, feetY - 2, Math.round(dw * 0.34), 'rgba(0,0,0,0.42)');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, fi * meta.cw, 0, meta.cw, meta.ch, Math.round(cx - dw/2), Math.round(feetY + oy - dh), dw, dh);
  }

  _drawUlt(ctx) {
    const u = this.ult, t = u.t, id = u.id, cx = this.ai.x, cy = this.ai.y - 80;
    if (t < u.tStage2) {
      const f = t / u.tStage2;
      for (let i = 0; i < 16; i++) { const a = t*7 + i*(Math.PI*2/16), r = (1-f*0.72)*125; pxRect(ctx, cx+Math.cos(a)*r-4, cy+Math.sin(a)*r-4, 8, 8, i%2?u.prof.color:'#fff'); }
      return;
    }
    const p = Math.min(1, (t - u.tStage2) / (u.dur - u.tStage2));
    ctx.save();
    if (id === '150') for (let k = 0; k < 3; k++) { const rr = (p*260+k*75)%270; ctx.strokeStyle = k%2?'#f3e8ff':'#c084fc'; ctx.lineWidth = 6; ctx.strokeRect(cx-rr, cy-rr*0.55, rr*2, rr*1.1); }
    else if (id === '151') for (let i = 0; i < 20; i++) pxRect(ctx, (640-((i*47+t*210)%680)), ((i*29+t*240)%400), 10, 10, i%2?'#f472b6':'#fde047');
    else if (id === '384') for (let s = 0; s <= 30; s++) { const f = s/30; pxCircle(ctx, 540-f*520, 10+f*370, 26, '#059669'); pxCircle(ctx, 540-f*520, 10+f*370, 12, '#6ee7b7'); }
    else if (id === '493') ['#ef4444','#fb923c','#fde047','#4ade80','#38bdf8','#818cf8','#e879f9'].forEach((bc, idx) => { pxRect(ctx, 65+idx*85-10, 48, 20, 352, bc+'88'); pxRect(ctx, 65+idx*85-4, 48, 8, 352, '#fff'); });
    else if (id === '718') {
      const seg = (x1,y1,x2,y2,fr) => { for (let s=0; s<=Math.floor(24*Math.min(1,fr)); s++) { const f=s/24; pxRect(ctx, x1+(x2-x1)*f-10, y1+(y2-y1)*f-10, 20, 20, '#0d9488'); pxRect(ctx, x1+(x2-x1)*f-4, y1+(y2-y1)*f-4, 8, 8, '#fff'); } };
      seg(145,92,505,92,p*3.2); if (p>0.28) seg(505,92,145,315,(p-0.28)*3.2); if (p>0.56) seg(145,315,505,315,(p-0.56)*3.2);
    } else if (id === '888') for (let d = -240; d <= 240; d += 8) { pxRect(ctx, cx+d-8, 200+d*0.56-8, 16, 16, '#38bdf8'); if (p>0.28) pxRect(ctx, cx+d-8, 200-d*0.56-8, 16, 16, '#facc15'); }
    else if (id === '890') for (let s = 0; s <= 32; s++) { const f = s/32, pt = quadBezier(f, {x:cx-20,y:178}, {x:190,y:260}, {x:10,y:365}); pxCircle(ctx, pt.x, pt.y, 24, '#be123c'); pxCircle(ctx, pt.x, pt.y, 10, '#fff1f2'); }
    else if (id === '1007') for (let k = 0; k < 6; k++) { const eh = 130+Math.sin(t*18+k)*70; pxRect(ctx, 65+k*102-20, 395-eh, 40, eh, '#ea580c'); pxRect(ctx, 65+k*102-8, 395-eh+14, 16, eh, '#fef08a'); }
    else for (let b = 0; b < 4; b++) for (let x = 0; x < 640; x += 22) { const ny = 100+b*70+Math.sin(x*0.09+t*26+b)*20; pxRect(ctx, x, ny-6, 24, 12, '#4f46e5'); pxRect(ctx, x, ny-2, 24, 4, '#fff'); }
    ctx.restore();
  }

  renderProjector(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
    const prof = BOSS_PROFILES[this.speciesId] || BOSS_PROFILES['150'];
    ctx.save();
    if (this.bigShake > 0.2) ctx.translate(Math.round((Math.random()-0.5)*this.bigShake), Math.round((Math.random()-0.5)*this.bigShake));

    this._drawArena(ctx, W, H);
    this._drawBoss(ctx, this.ai.x, this.ai.y, prof.scaleBig, false);
    if (this.ult) this._drawUlt(ctx);

    // Foreground classmates
    this.seats.forEach((s, idx) => {
      pxRect(ctx, s.x - 24, 384, 48, 14, 'rgba(9,13,26,0.78)');
      const el = s.mode === 'idle' ? (this.t + idx*0.35) : (this.t - s.t0);
      this._drawPartner(ctx, s.pid, s.x, 383, s.pid === 'p_xiaobu' ? 1.38 : 1.72, s.mode, el);
      ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#e2e8f0';
      ctx.fillText(s.name, s.x, 395);
    });

    // Dynamic parabolic arcs
    this.bigArcs.forEach(a => {
      const tc = Math.min(1, a.t), pos = quadBezier(tc, a.p0, a.p1, a.p2), ang = quadTangent(tc, a.p0, a.p1, a.p2);
      if (a.move.melee) {
        const meta = PARTNER_SHEETS[a.partnerId], im = P_IMGS[a.partnerId];
        if (meta && im && im.complete) {
          ctx.save(); ctx.translate(Math.round(pos.x), Math.round(pos.y));
          ctx.rotate(a.move.id === 'bodyslam' ? (tc < 0.35 ? -0.3 : 1.6) : 0.22);
          const sc = a.partnerId === 'p_xiaobu' ? 1.85 : 2.15, dw = Math.round(meta.cw*sc), dh = Math.round(meta.ch*sc);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(im, 0, 0, meta.cw, meta.ch, Math.round(-dw/2), Math.round(-dh/2), dw, dh);
          ctx.restore();
        }
      } else {
        pxCircle(ctx, pos.x, pos.y, 13, a.move.color);
        pxCircle(ctx, pos.x, pos.y, 6, a.move.c2);
      }
    });

    // Impacts, particles, damage floats
    this.bigImpacts.forEach(imp => {
      const p = imp.t, r = 20 + p * 60;
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - p);
      if (imp.type === 'elec') {
        let lx = imp.x;
        for (let y = 0; y < imp.y + 20; y += 16) { const nx = imp.x + Math.sin(y*0.4+p*30)*16; pxRect(ctx, Math.min(lx,nx)-3, y, Math.abs(nx-lx)+8, 18, '#facc15'); lx = nx; }
      }
      pxCircle(ctx, imp.x, imp.y, r*0.7, imp.color);
      pxCircle(ctx, imp.x, imp.y, r*0.35, '#ffffff');
      ctx.restore();
    });
    this.bigParticles.forEach(p => { ctx.globalAlpha = Math.max(0, p.life/p.maxLife); pxRect(ctx, p.x, p.y, p.size, p.size, p.color); });
    ctx.globalAlpha = 1;
    this.bigFloats.forEach(f => {
      ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, f.life*2));
      ctx.font = f.big ? '900 17px sans-serif' : '800 13px sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = '#090d1a'; ctx.strokeText(f.text, Math.round(f.x), Math.round(f.y));
      ctx.fillStyle = f.color; ctx.fillText(f.text, Math.round(f.x), Math.round(f.y));
      ctx.restore();
    });

    // Top-left live Boss Behavior Pill + Combo
    const behLabel = this.ult ? `⚡ 施放大絕招：${prof.ultName}！` : this.ai.label;
    pxRect(ctx, 12, 10, 210, 22, 'rgba(9,13,26,0.78)');
    ctx.strokeStyle = prof.color; ctx.lineWidth = 1.5; ctx.strokeRect(12, 10, 210, 22);
    ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#e0f2fe';
    ctx.fillText(behLabel, 20, 25);

    if (this.combo > 1) {
      pxRect(ctx, 518, 10, 110, 22, 'rgba(245,158,11,0.9)');
      ctx.font = '900 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#0f172a';
      ctx.fillText(`🔥 ${this.combo} COMBO`, 573, 25);
    }
    ctx.restore();
  }

  renderWatchPreview(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
    const prof = BOSS_PROFILES[this.speciesId] || BOSS_PROFILES['150'];
    ctx.save();
    this._drawArena(ctx, W, H);
    const wx = 158 + Math.round((this.ai.x - 320) * 0.12), wy = 132 + Math.round((this.ai.y - 300) * 0.22);
    this._drawBoss(ctx, wx, wy, prof.scaleWatch, true);
    if (this.watchSpark > 0) {
      ctx.save(); ctx.globalAlpha = this.watchSpark;
      pxCircle(ctx, wx, wy - 34, 16, this.watchSparkColor); pxCircle(ctx, wx, wy - 34, 7, '#fff');
      ctx.restore();
    }
    this._drawPartner(ctx, 'p_xiaobu', 64, 180, 1.9, this.watchPartnerMode, this.watchPartnerMode === 'idle' ? this.t : (this.t - this.watchPartnerT0));
    this.watchArcs.forEach(a => {
      const pos = quadBezier(Math.min(1, a.t), a.p0, a.p1, a.p2);
      pxCircle(ctx, pos.x, pos.y, 9, a.move.color); pxCircle(ctx, pos.x, pos.y, 4, '#fff');
    });
    // Mini Boss HP bar on round screen
    pxRect(ctx, 52, 14, 129, 18, 'rgba(9,13,26,0.84)');
    ctx.strokeStyle = prof.color; ctx.lineWidth = 1; ctx.strokeRect(52, 14, 129, 18);
    pxRect(ctx, 56, 25, Math.round(121 * this.hpPct / 100), 4, this.hpPct > 35 ? '#22c55e' : '#ef4444');
    ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
    ctx.fillText(`${prof.name} ${this.hpPct}%`, 116, 23);

    pxRect(ctx, 30, 194, 173, 21, 'rgba(9,13,26,0.88)');
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.5; ctx.strokeRect(30, 194, 173, 21);
    ctx.font = 'bold 10px sans-serif'; ctx.fillStyle = '#e0f2fe';
    ctx.fillText(this.bossVictory ? '🏆 討伐成功！' : '👆 連點／搖晃直擊神獸！', 116, 208);
    ctx.restore();
  }
}
