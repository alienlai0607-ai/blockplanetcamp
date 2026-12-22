// BlockPoke 1.75G Teacher Classroom Hub — Clean Beginner-Friendly Pro Controller
import {
  CMD, LOCK_MODE, MISSION_KIND_LABEL, REWARD_KIND, REWARD_KIND_LABEL,
  SKILL_BOOKS, MISSION_PRESETS, BOSS_PRESETS, SPECIES_NAME,
  localWallEpoch, buildPing, buildLock, buildMute, buildMission,
  buildAnnounce, buildAirdrop, buildQuiz, buildBoss, buildSetClass,
  buildClassroomJson,
} from './protocol.js';
import { UsbClassroomGateway } from './usb-gateway.js';
import { ClassroomSimulator } from './simulator.js';

const $ = id => document.getElementById(id);

const state = {
  classId: 1,
  seq: 1,
  simMode: false,
  locked: false,
  lockMode: LOCK_MODE.NONE,
  unlockEpoch: 0,
  lockReason: '上課專心聽老師講解！',
  muted: false,
  lastPopup: null,
  students: new Map(),
  mission: null,
  missionWinners: [],
  quizCorrectIdx: 1,
  quiz: null,
  boss: {
    selectedIdx: 0,
    active: false,
    bossId: 0,
    phase: 0,
    species: 150,
    title: '超夢降臨教室！',
    maxHp: 6000,
    curHp: 6000,
    rewardEnergy: 80,
    hits: 0,
    damageByMac: new Map(),
    syncTimer: null,
  },
  projectorView: 'boss',
};

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function notify(msg) {
  const t = new Date().toTimeString().slice(0, 5);
  $('latestNotice').textContent = `[${t}] ${msg}`;
}

const gateway = new UsbClassroomGateway({
  onPacket: (mac, pkt) => handleUplink(mac, pkt),
  onDisconnect: () => {
    notify('老師機 USB 已拔除，重新插上就能繼續使用。');
    updateConnectionUI();
  },
  onLog: notify,
});

const simulator = new ClassroomSimulator({
  onPacket: (mac, pkt) => handleUplink(mac, pkt),
});

const nextSeq = () => state.seq++;

async function dispatchDownlink(bytes, { repeat = 2 } = {}) {
  if (state.simMode) {
    simulator.receiveDownlink(bytes);
    return true;
  }
  if (!gateway.connected) {
    notify('請先插上老師機連線，或點左下角「先用模擬班級試玩」！');
    return false;
  }
  try {
    await gateway.sendPacket(bytes, { repeat });
    return true;
  } catch (err) {
    notify(`傳送失敗：${err.message || err}`);
    return false;
  }
}

// ---- Handle Student Replies ----
function handleUplink(mac, pkt) {
  if (!pkt || !pkt.parsed) return;
  const d = pkt.parsed;

  if (pkt.cmd === CMD.RSP_STATUS) {
    const prev = state.students.get(mac) || {};
    state.students.set(mac, {
      ...prev,
      mac,
      batPct: d.batPct,
      locked: d.locked,
      muted: d.muted,
      charging: d.charging,
      missionDone: d.missionDone,
      speciesId: d.speciesId,
      level: d.level,
      missionId: d.missionId,
      missionProgress: d.missionProgress,
      missionTarget: d.missionTarget,
      energy: d.energy,
      dailySteps: d.dailySteps,
      trainerName: d.trainerName,
      petName: d.petName,
    });
    renderRoster();
    renderSummary();
    refreshDropTargets();
  } else if (pkt.cmd === CMD.RSP_MISSION_DONE) {
    if (state.mission && d.missionId === state.mission.missionId) {
      if (!state.missionWinners.some(w => w.mac === mac)) {
        state.missionWinners.push({
          mac,
          trainerName: d.trainerName,
          petName: d.petName,
          elapsedSec: d.elapsedSec,
        });
        notify(`🎉 ${d.trainerName} 完成任務囉！（花費 ${d.elapsedSec} 秒）`);
        renderMissionLeaderboard();
        renderSummary();
      }
    }
  } else if (pkt.cmd === CMD.RSP_QUIZ_ANS) {
    if (state.quiz && d.quizId === state.quiz.id) {
      state.quiz.answers.set(mac, { choice: d.choice, correct: d.correct, trainerName: d.trainerName });
      renderQuizBars();
      renderSummary();
    }
  } else if (pkt.cmd === CMD.RSP_BOSS_HIT) {
    const b = state.boss;
    if (b.active && b.phase === 1 && d.bossId === b.bossId) {
      b.hits++;
      b.curHp = Math.max(0, b.curHp - d.damage);
      const cur = b.damageByMac.get(mac) || { trainerName: d.trainerName, dmg: 0 };
      cur.trainerName = d.trainerName;
      cur.dmg += d.damage;
      b.damageByMac.set(mac, cur);
      spawnProjectorHit(d.trainerName, d.damage, d.crit);
      renderBossPanel();
      renderWatchPreview();
      if (b.curHp === 0) finishBossVictory();
    }
  }
}

// ---- UI Renderers ----
function updateConnectionUI() {
  const badge = $('connBadge');
  const btnUsb = $('btnConnectUsb');
  const btnSim = $('btnSimToggle');
  const welcome = $('welcomeBanner');
  const isReady = gateway.connected || state.simMode;

  welcome.classList.toggle('hidden', isReady);

  if (gateway.connected) {
    badge.className = 'conn-status online';
    badge.textContent = '老師機已連線';
    btnUsb.querySelector('span').textContent = '中斷老師機';
  } else if (state.simMode) {
    badge.className = 'conn-status sim';
    badge.textContent = '模擬班級試玩中';
    btnUsb.querySelector('span').textContent = '插上老師機連線';
  } else {
    badge.className = 'conn-status';
    badge.textContent = '還沒連接老師機';
    btnUsb.querySelector('span').textContent = '插上老師機連線';
  }

  btnSim.classList.toggle('active', state.simMode);
  btnSim.querySelector('span').textContent = state.simMode ? '結束模擬試玩' : '先用模擬班級試玩';
}

function renderSummary() {
  const count = state.students.size;
  $('mOnline').textContent = String(count);
  $('navOnlinePill').textContent = `${count} 人`;

  // Lock & Unlock tiles highlight
  $('btnLockManual').classList.toggle('is-on', state.locked);
  $('btnUnlockAll').classList.toggle('is-on', !state.locked);

  // Mute toggle tile
  const muteBtn = $('btnMuteToggle');
  muteBtn.classList.toggle('is-on', state.muted);
  $('muteTileIcon').innerHTML = state.muted
    ? '<svg class="icon icon-lg"><use href="#ic-vol-x"/></svg>'
    : '<svg class="icon icon-lg"><use href="#ic-vol-2"/></svg>';
  $('muteTileTitle').textContent = state.muted ? '全班靜音：已開啟' : '全班靜音：關';
  $('muteTileDesc').textContent = state.muted ? '再點一下就能恢復全班音效' : '點一下立刻讓全班掌機安靜';

  const lockShort = $('mLockShort');
  lockShort.textContent = state.locked ? '鎖定中' : '開放中';
  lockShort.style.color = state.locked ? 'var(--red)' : 'var(--green)';

  // Sidebar pills
  const mp = $('navMissionPill');
  if (state.mission) {
    const done = Math.max(
      state.missionWinners.length,
      [...state.students.values()].filter(s => s.missionId === state.mission.missionId && s.missionDone).length
    );
    const pct = count ? Math.round((done * 100) / count) : 0;
    mp.style.display = 'inline-block';
    mp.textContent = `${pct}%`;
  } else {
    mp.style.display = 'none';
  }

  const qp = $('navQuizPill');
  if (state.quiz) {
    qp.style.display = 'inline-block';
    qp.textContent = `${state.quiz.answers.size}`;
  } else {
    qp.style.display = 'none';
  }

  renderPlanCJson();
  renderWatchPreview();
}

function renderLockStatus() {
  const strip = $('statusStrip');
  const txt = $('statusStripText');
  const timer = $('statusStripTimer');

  if (!state.locked) {
    strip.className = 'status-strip';
    txt.textContent = '目前狀態：全班自由活動中';
    timer.textContent = '';
    renderWatchPreview();
    return;
  }

  strip.className = 'status-strip locked';
  if (state.lockMode === LOCK_MODE.TIMED && state.unlockEpoch > 0) {
    const rem = Math.max(0, state.unlockEpoch - localWallEpoch());
    const mm = String(Math.floor(rem / 60)).padStart(2, '0');
    const ss = String(rem % 60).padStart(2, '0');
    txt.textContent = `上課鎖定中：「${state.lockReason}」`;
    timer.textContent = rem > 0 ? `剩餘 ${mm}:${ss} 自動解鎖` : '時間到，已解鎖';
    if (rem === 0) {
      state.locked = false;
      state.lockMode = LOCK_MODE.NONE;
      state.unlockEpoch = 0;
      renderSummary();
    }
  } else {
    txt.textContent = `上課鎖定中：「${state.lockReason}」`;
    timer.textContent = '按「下課全部解鎖」即可恢復';
  }
  renderWatchPreview();
}

function renderWatchPreview() {
  const scr = $('watchScreen');
  const hhmm = new Date().toTimeString().slice(0, 5);
  const now = Date.now();

  if (state.locked) {
    scr.className = 'watch-screen mode-lock';
    let sub = '等老師下課解鎖就能繼續玩';
    if (state.lockMode === LOCK_MODE.TIMED && state.unlockEpoch > 0) {
      const rem = Math.max(0, state.unlockEpoch - localWallEpoch());
      const mm = String(Math.floor(rem / 60)).padStart(2, '0');
      const ss = String(rem % 60).padStart(2, '0');
      sub = `剩餘 ${mm}:${ss} 自動解鎖`;
    }
    scr.innerHTML = `
      <span class="watch-pill">上課專心模式</span>
      <div class="watch-big">${hhmm}</div>
      <div class="watch-title">${escapeHtml(state.lockReason)}</div>
      <div class="watch-sub" style="color:#fde047">${sub}</div>
    `;
    return;
  }

  if (state.boss.active) {
    const b = state.boss;
    const preset = BOSS_PRESETS[b.selectedIdx] || BOSS_PRESETS[0];
    const pct = b.maxHp ? Math.round((b.curHp * 100) / b.maxHp) : 0;
    scr.className = 'watch-screen mode-boss';
    scr.innerHTML = `
      <span class="watch-pill">${b.phase === 2 ? '全班擊敗神獸！' : `${preset.gen} 傳說 BOSS`}</span>
      <img src="${preset.art}" alt="${escapeHtml(preset.name)}" style="width:68px;height:68px;object-fit:contain;filter:drop-shadow(0 0 10px ${preset.accent})">
      <div class="watch-title">${escapeHtml(b.title)}</div>
      <div style="width:142px;height:10px;background:rgba(0,0,0,0.45);border-radius:99px;overflow:hidden;margin-top:5px">
        <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#ef4444,#facc15)"></div>
      </div>
      <div class="watch-sub">剩餘血量 ${pct}%</div>
    `;
    return;
  }

  if (state.quiz && state.quiz.phase > 0) {
    scr.className = 'watch-screen mode-quiz';
    scr.innerHTML = `
      <span class="watch-pill">${state.quiz.phase === 2 ? '答案揭曉' : '搶答時間'}</span>
      <div class="watch-title" style="font-size:11.5px">${escapeHtml(state.quiz.question.slice(0, 20))}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;width:128px;margin-top:8px">
        <div style="padding:5px 0;border-radius:7px;font-size:12px;font-weight:900;background:#ef4444">A</div>
        <div style="padding:5px 0;border-radius:7px;font-size:12px;font-weight:900;background:#3b82f6">B</div>
        <div style="padding:5px 0;border-radius:7px;font-size:12px;font-weight:900;background:#f59e0b">C</div>
        <div style="padding:5px 0;border-radius:7px;font-size:12px;font-weight:900;background:#10b981">D</div>
      </div>
    `;
    return;
  }

  if (state.lastPopup && now < state.lastPopup.until) {
    scr.className = 'watch-screen mode-quiz';
    scr.innerHTML = `
      <span class="watch-pill">${state.lastPopup.kind === 'airdrop' ? '收到老師禮物' : '老師提醒'}</span>
      <div class="watch-title" style="font-size:14px;color:#fde047">${escapeHtml(state.lastPopup.title)}</div>
      <div class="watch-sub">${escapeHtml(state.lastPopup.body)}</div>
    `;
    return;
  }

  scr.className = 'watch-screen mode-home';
  scr.innerHTML = `
    <span class="watch-pill">${state.muted ? '自由活動・靜音' : '自由活動'}</span>
    <div style="font-size:12px;font-weight:800;opacity:0.75">${hhmm}</div>
    <div class="watch-big" style="font-size:21px;margin-top:4px">${state.mission ? '任務進行中' : '開心冒險中'}</div>
    <div class="watch-title">${state.mission ? escapeHtml(state.mission.title) : '夥伴陪伴遊玩中'}</div>
    <div class="watch-sub">隨時可接收老師通知</div>
  `;
}

function renderRoster() {
  const grid = $('studentGrid');
  const list = [...state.students.values()].sort((a, b) => a.trainerName.localeCompare(b.trainerName, 'zh-Hant'));
  $('rosterSummary').textContent = list.length ? `目前有 ${list.length} 位小朋友在線` : '尚未點名';
  if (!list.length) {
    grid.innerHTML = '<div class="empty-state">連線後點右上角「點名＆對時」，或先按上方「用 12 人模擬班級試玩」。</div>';
    return;
  }
  grid.innerHTML = '';
  for (const s of list) {
    const card = document.createElement('div');
    card.className = `student-card${s.locked ? ' is-locked' : ''}`;
    const spName = SPECIES_NAME[s.speciesId] || s.petName || '夥伴';
    const bat = s.batPct == null ? '--%' : `${s.batPct}%`;
    card.innerHTML = `
      <div class="student-top">
        <div class="avatar">${escapeHtml((s.trainerName || '小').slice(0, 1))}</div>
        <div style="min-width:0;flex:1">
          <div class="student-name">${escapeHtml(s.trainerName)}</div>
          <div class="student-sub">${escapeHtml(s.petName || spName)}・Lv.${s.level}</div>
        </div>
        <span class="pill${s.batPct != null && s.batPct < 25 ? ' low' : ''}">電量 ${bat}</span>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        ${s.locked ? '<span class="pill lock">已鎖定</span>' : '<span class="pill">使用中</span>'}
        ${s.missionDone ? '<span class="pill done">任務已完成</span>' : ''}
      </div>
      <div class="student-btns">
        <button class="btn-sm ${s.locked ? 'btn-green' : 'btn-red'}" data-act="toggle-lock" data-mac="${s.mac}">${s.locked ? '幫他解鎖' : '單獨鎖住'}</button>
        <button class="btn-sm btn-soft" data-act="airdrop-one" data-mac="${s.mac}">送 +30 能量</button>
      </div>
    `;
    grid.appendChild(card);
  }
}

function refreshDropTargets() {
  const sel = $('dropTarget');
  const prev = sel.value;
  const list = [...state.students.values()].sort((a, b) => a.trainerName.localeCompare(b.trainerName, 'zh-Hant'));
  sel.innerHTML = '<option value="">全班所有小朋友</option>' +
    list.map(s => `<option value="${s.mac}">${escapeHtml(s.trainerName)}（${escapeHtml(s.petName)}）</option>`).join('');
  if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
}

function renderMissionLeaderboard() {
  const ul = $('missionLeaderboard');
  $('missionRankCount').textContent = `${state.missionWinners.length} 人完成`;
  if (!state.missionWinners.length) {
    ul.innerHTML = '<li class="empty-state">派發任務後，完成的小朋友會自動出現在這裡！</li>';
    return;
  }
  ul.innerHTML = state.missionWinners.map((w, i) => `
    <li class="rank-row">
      <div style="display:flex;align-items:center;gap:10px">
        <span class="rank-badge">${i + 1}</span>
        <strong>${escapeHtml(w.trainerName)}</strong>
        <span class="student-sub">${escapeHtml(w.petName)}</span>
      </div>
      <span class="pill done">${w.elapsedSec} 秒完成</span>
    </li>
  `).join('');
}

function renderQuizBars() {
  const q = state.quiz;
  const counts = [0, 0, 0, 0];
  let total = 0;
  if (q) {
    for (const a of q.answers.values()) {
      if (a.choice >= 0 && a.choice <= 3) { counts[a.choice]++; total++; }
    }
  }
  $('quizStatsLabel').textContent = `${total} 人已作答`;
  const letters = ['A', 'B', 'C', 'D'];
  const html = counts.map((cnt, i) => {
    const pct = total ? Math.round((cnt * 100) / total) : 0;
    const isRight = q && q.phase === 2 && q.correctIdx === i;
    return `
      <div class="quiz-col${isRight ? ' is-correct' : ''}">
        <div style="display:flex;justify-content:space-between;font-weight:800;font-size:15px">
          <span>選項 ${letters[i]}</span><span>${isRight ? '★ 正解' : `${pct}%`}</span>
        </div>
        <div class="quiz-track"><div class="quiz-fill bar-${i}" style="height:${pct}%"></div></div>
        <div class="student-sub">${cnt} 人選擇</div>
      </div>
    `;
  }).join('');
  $('quizBars').innerHTML = html;
  $('projQuizBars').innerHTML = html;
  if (q) $('projQuizQ').textContent = q.question;
}

function renderBossPanel() {
  const b = state.boss;
  const pct = b.maxHp ? Math.max(0, Math.min(100, Math.round((b.curHp * 100) / b.maxHp))) : 0;
  $('bossHpFill').style.width = `${pct}%`;
  $('bossHpLabel').textContent = b.active
    ? (b.phase === 2 ? `🎉 全班獲勝！共發動 ${b.hits} 次合體攻擊！` : `剩餘血量 ${b.curHp.toLocaleString()} / ${b.maxHp.toLocaleString()} (${pct}%)`)
    : '選好 BOSS 按上方按鈕就能開打！';
  $('bossTotalHits').textContent = `${b.hits} 次攻擊`;

  const ranked = [...b.damageByMac.values()].sort((a, b2) => b2.dmg - a.dmg);
  const ul = $('bossLeaderboard');
  ul.innerHTML = ranked.length
    ? ranked.slice(0, 10).map((r, i) => `
      <li class="rank-row">
        <div style="display:flex;align-items:center;gap:10px">
          <span class="rank-badge">${i + 1}</span>
          <strong>${escapeHtml(r.trainerName)}</strong>
        </div>
        <span class="pill">${r.dmg.toLocaleString()} 傷害</span>
      </li>
    `).join('')
    : '<li class="empty-state">開打後，小朋友連點或搖一搖掌機，傷害就會即時跳出來！</li>';

  const preset = BOSS_PRESETS[b.selectedIdx] || BOSS_PRESETS[0];
  const overlay = $('projectorOverlay');
  if (overlay && state.projectorView === 'boss') {
    overlay.style.background = preset.arenaBg;
    overlay.style.setProperty('--boss-accent', preset.accent);
  }
  const artEl = $('projBossArt');
  if (artEl) {
    artEl.src = preset.art;
    artEl.alt = preset.name;
  }
  $('projBossName').textContent = `${preset.gen}・${preset.subtitle}`;
  $('projBossSubtitle').textContent = b.phase === 2
    ? `🎉 恭喜全班擊敗傳說神獸「${preset.name}」！每人獲得 +${b.rewardEnergy} 能量！`
    : '全班一起連點或搖晃 BlockPoke 1.75G，合體打倒傳說神獸！';
  const callout = $('projBossCallout');
  if (callout) {
    if (b.active && b.phase === 1 && pct <= 50 && pct > 0) {
      callout.style.display = 'inline-block';
      callout.textContent = `⚡ ${preset.name} 進入覺醒狀態，使出絕招「${preset.signatureMove}」！全班加速反擊！`;
    } else if (b.phase === 2) {
      callout.style.display = 'inline-block';
      callout.textContent = `🏆 神獸討伐成功！全班獲得 +${b.rewardEnergy} 探索能量！`;
    } else {
      callout.style.display = 'none';
    }
  }
  $('projHpFill').style.width = `${pct}%`;
  $('projHpText').textContent = `HP ${b.curHp.toLocaleString()} / ${b.maxHp.toLocaleString()} (${pct}%)`;
  $('projMvpList').innerHTML = ranked.slice(0, 6).map((r, i) => `
    <li><span>#${i + 1} ${escapeHtml(r.trainerName)}</span><span style="color:#fde047">${r.dmg.toLocaleString()}</span></li>
  `).join('') || '<li><span>等待第一發攻擊…</span><span>0</span></li>';
}

function spawnProjectorHit(trainerName, dmg, crit) {
  if (!$('projectorOverlay').classList.contains('open')) return;
  const box = $('projBossBox');
  const art = $('projBossArt');
  if (art) {
    art.classList.add('hit');
    setTimeout(() => art.classList.remove('hit'), 100);
  }
  const el = document.createElement('div');
  el.className = `dmg-float${crit ? ' crit' : ''}`;
  el.textContent = `${trainerName} -${dmg}${crit ? ' 暴擊!' : ''}`;
  el.style.left = `${18 + Math.random() * 62}%`;
  el.style.top = `${26 + Math.random() * 34}%`;
  el.style.zIndex = '5';
  box.appendChild(el);
  setTimeout(() => el.remove(), 1050);
  projVfx.beams.push({
    x0: 80 + Math.random() * 600,
    y0: 455,
    x1: 380 + (Math.random() - 0.5) * 90,
    y1: 200 + (Math.random() - 0.5) * 60,
    t: 0,
    col: crit ? '#fb7185' : ['#38bdf8', '#fde047', '#4ade80', '#c084fc'][Math.floor(Math.random() * 4)],
    crit,
  });
}

// Live Cinema Projector 9-Legendary Ultimate Canvas Engine
const projVfx = { beams: [], ultT: -1, ultSpecies: 150, autoUltBossId: 0 };

function triggerProjectorUltimate() {
  const preset = BOSS_PRESETS[state.boss.selectedIdx] || BOSS_PRESETS[0];
  projVfx.ultSpecies = preset.species;
  projVfx.ultT = 0;
  const callout = $('projBossCallout');
  if (callout) {
    callout.style.display = 'inline-block';
    callout.textContent = `⚡ ${preset.name} 發動專屬大絕招「${preset.signatureMove}」！全班搖晃掌機防禦！`;
  }
}

function tickProjectorVfx(now) {
  const overlay = $('projectorOverlay');
  const cv = $('projVfxCanvas');
  if (overlay && cv && overlay.classList.contains('open') && state.projectorView === 'boss') {
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height, cx = W * 0.5, cy = H * 0.44;
    ctx.clearRect(0, 0, W, H);

    // Auto-trigger Legendary Ultimate once at 50% HP!
    const b = state.boss;
    if (b.active && b.phase === 1 && b.curHp <= b.maxHp * 0.5 && b.curHp > 0 && projVfx.autoUltBossId !== b.bossId) {
      projVfx.autoUltBossId = b.bossId;
      triggerProjectorUltimate();
    }

    // Draw flying student energy beams
    for (let i = projVfx.beams.length - 1; i >= 0; i--) {
      const bm = projVfx.beams[i];
      bm.t += 0.075;
      if (bm.t >= 1) { projVfx.beams.splice(i, 1); continue; }
      const x = bm.x0 + (bm.x1 - bm.x0) * bm.t;
      const y = bm.y0 + (bm.y1 - bm.y0) * bm.t;
      const tx = bm.x0 + (bm.x1 - bm.x0) * Math.max(0, bm.t - 0.28);
      const ty = bm.y0 + (bm.y1 - bm.y0) * Math.max(0, bm.t - 0.28);
      ctx.strokeStyle = bm.col;
      ctx.lineWidth = bm.crit ? 8 : 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(x, y, bm.crit ? 6 : 3.5, 0, Math.PI * 2); ctx.fill();
    }

    // Draw 9 Unique Signature Legendary Ultimates!
    if (projVfx.ultT >= 0) {
      projVfx.ultT += 0.014;
      const p = Math.min(1, projVfx.ultT);
      const sp = projVfx.ultSpecies;
      ctx.save();
      if (sp === 150) {
        for (let i = 0; i < 6; i++) {
          const r = (p * 480 + i * 70) % 380;
          ctx.strokeStyle = i % 2 ? '#e879f9' : '#a855f7';
          ctx.lineWidth = 5; ctx.globalAlpha = Math.max(0, 1 - r / 380);
          ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
        }
      } else if (sp === 151) {
        for (let i = 0; i < 20; i++) {
          const a = i * 0.72 + p * 5, d = 30 + p * 310 * ((i % 4) * 0.26 + 0.35);
          ctx.fillStyle = ['#f472b6', '#fde047', '#67e8f9', '#c084fc'][i % 4];
          ctx.globalAlpha = 0.78;
          ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.75, 11, 0, Math.PI * 2); ctx.fill();
        }
      } else if (sp === 384) {
        for (let i = 0; i < 12; i++) {
          ctx.strokeStyle = i % 2 ? '#34d399' : '#facc15'; ctx.lineWidth = 4; ctx.globalAlpha = 0.65;
          ctx.beginPath(); ctx.ellipse(cx + Math.sin(now * 0.015 + i) * 32, H - i * 36, 46 + i * 14, 15, 0, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.globalAlpha = 0.95; ctx.strokeStyle = '#34d399'; ctx.lineWidth = 28;
        ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W * (1 - p), H * p); ctx.stroke();
      } else if (sp === 493) {
        ctx.strokeStyle = '#facc15'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, cy, 120 + p * 40, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 10; i++) {
          const px = (W / 11) * (i + 1), bh = Math.min(H, Math.max(0, (p * 1.5 - (i % 3) * 0.14) * H));
          ctx.fillStyle = 'rgba(250,204,21,0.72)'; ctx.fillRect(px - 8, 0, 16, bh);
        }
      } else if (sp === 718) {
        ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 20; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(160, 95);
        if (p > 0.15) ctx.lineTo(600, 95);
        if (p > 0.45) ctx.lineTo(160, 365);
        if (p > 0.72) ctx.lineTo(600, 365);
        ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 7; ctx.stroke();
      } else if (sp === 888) {
        const slash = (x0, y0, x1, y1, t) => {
          if (t <= 0) return;
          const m = Math.min(1, t);
          ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 30; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + (x1 - x0) * m, y0 + (y1 - y0) * m); ctx.stroke();
          ctx.strokeStyle = '#fde047'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + (x1 - x0) * m, y0 + (y1 - y0) * m); ctx.stroke();
        };
        slash(70, 50, 690, 410, p * 2.1); slash(690, 50, 70, 410, (p - 0.35) * 2.2);
      } else if (sp === 890) {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + now * 0.01;
          ctx.strokeStyle = i % 2 ? '#f43f5e' : '#c084fc'; ctx.lineWidth = 12;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 460, cy + Math.sin(a) * 460); ctx.stroke();
        }
      } else if (sp === 1007) {
        const r = 50 + p * 310;
        const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, r);
        g.addColorStop(0, '#fff'); g.addColorStop(0.4, '#fb923c'); g.addColorStop(1, 'rgba(239,68,68,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      } else {
        for (let bolt = 0; bolt < 5; bolt++) {
          ctx.strokeStyle = bolt % 2 ? '#38bdf8' : '#a78bfa'; ctx.lineWidth = 6;
          ctx.beginPath(); let bx = 70 + bolt * 150, by = 0; ctx.moveTo(bx, by);
          for (let s = 1; s <= 8; s++) { bx += Math.sin(now * 0.05 + s * 3 + bolt) * 46; by = (H / 8) * s; ctx.lineTo(bx, by); }
          ctx.stroke();
        }
      }
      ctx.restore();
      if (projVfx.ultT >= 1.15) projVfx.ultT = -1;
    }
  }
  requestAnimationFrame(tickProjectorVfx);
}
requestAnimationFrame(tickProjectorVfx);

async function finishBossVictory() {
  const b = state.boss;
  if (b.phase === 2) return;
  b.phase = 2;
  if (b.syncTimer) { clearInterval(b.syncTimer); b.syncTimer = null; }
  const pkt = buildBoss({
    classId: state.classId, seq: nextSeq(), isStart: false,
    bossId: b.bossId, phase: 2, species: b.species, maxHp: b.maxHp, curHp: 0,
    rewardEnergy: b.rewardEnergy, title: b.title,
  });
  await dispatchDownlink(pkt, { repeat: 3 });
  notify(`🎉 全班成功打倒「${b.title}」！已送出全員能量獎勵。`);
  renderBossPanel();
  renderWatchPreview();
}

function renderPlanCJson() {
  const obj = buildClassroomJson({
    classId: state.classId,
    lockMode: state.lockMode,
    unlockEpoch: state.unlockEpoch,
    lockReason: state.lockReason,
    muted: state.muted,
    mission: state.mission,
  });
  $('planCJsonPreview').textContent = JSON.stringify(obj, null, 2);
}

function openProjector(view) {
  state.projectorView = view;
  $('projBossView').style.display = view === 'boss' ? 'grid' : 'none';
  $('projQuizView').style.display = view === 'quiz' ? 'grid' : 'none';
  $('projTitle').textContent = view === 'boss' ? '全班世界 BOSS 討伐戰' : '課堂即時搶答結果';
  $('projectorOverlay').classList.add('open');
  renderBossPanel();
  renderQuizBars();
}

// ---- Actions ----
async function sendRollCall() {
  const pkt = buildPing({
    classId: state.classId, seq: nextSeq(), epoch: localWallEpoch(),
    syncLock: true, locked: state.locked, unlockEpoch: state.unlockEpoch,
    syncMute: true, muted: state.muted,
    activeMissionId: state.mission ? state.mission.missionId : 0,
  });
  if (await dispatchDownlink(pkt, { repeat: 2 })) notify('已點名並幫全班校準時間！');
}

async function startSimMode() {
  if (gateway.connected) await gateway.close();
  state.simMode = true;
  state.students.clear();
  simulator.start(state.classId);
  updateConnectionUI();
  notify('已開啟 12 人模擬班級！現在可以隨意點按鈕體驗看看。');
  await sendRollCall();
}

async function sendMissionObj({ title, desc, kind, target, rewardKind, rewardAmount }) {
  const m = {
    missionId: Math.floor(Date.now() / 1000) & 0x7fffffff,
    title, desc, kind, target, rewardKind, rewardAmount,
  };
  state.mission = m;
  state.missionWinners = [];
  const pkt = buildMission({ classId: state.classId, seq: nextSeq(), ...m });
  if (await dispatchDownlink(pkt, { repeat: 3 })) {
    notify(`已派發任務「${m.title}」給全班！`);
    renderMissionLeaderboard();
    renderSummary();
  }
}

// ---- Wire UI ----
function initUI() {
  // Sidebar navigation
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      $(`tab-${btn.dataset.tab}`).classList.add('active');
      $('pageTitle').textContent = btn.dataset.title;
      $('pageSubtitle').textContent = btn.dataset.sub;
    });
  });

  // Skill book dropdowns
  const bookOpts = SKILL_BOOKS.map(b => `<option value="${b.idx}">${b.code} ${b.name}</option>`).join('');
  $('msRewardBook').innerHTML = bookOpts;
  $('dropBook').innerHTML = bookOpts;
  const toggleBook = (kEl, aEl, bEl) => {
    const isBook = Number(kEl.value) === REWARD_KIND.BOOK;
    bEl.style.display = isBook ? 'block' : 'none';
    aEl.style.display = isBook ? 'none' : 'block';
  };
  $('msRewardKind').addEventListener('change', () => toggleBook($('msRewardKind'), $('msRewardAmount'), $('msRewardBook')));
  $('dropKind').addEventListener('change', () => toggleBook($('dropKind'), $('dropAmount'), $('dropBook')));

  // 1-Click Mission Menu Cards
  $('missionMenu').innerHTML = MISSION_PRESETS.map((p, i) => {
    const rewardText = p.rewardKind === REWARD_KIND.ENERGY ? `+${p.rewardAmount} 能量`
      : p.rewardKind === REWARD_KIND.BOOK ? `送技能書`
      : p.rewardKind === REWARD_KIND.EGG ? `送神秘蛋`
      : `體力心情全滿`;
    return `
      <div class="mission-item">
        <div>
          <span class="mission-tag">${p.tag}</span>
          <div class="mission-title">${p.title}</div>
          <div class="mission-desc">${p.desc}</div>
        </div>
        <div class="mission-foot">
          <span class="reward-chip">獎勵：${rewardText}</span>
          <button class="btn-blue btn-sm" data-quick-mission="${i}">馬上派給全班</button>
        </div>
      </div>
    `;
  }).join('');
  $('missionMenu').addEventListener('click', e => {
    const btn = e.target.closest('[data-quick-mission]');
    if (!btn) return;
    const p = MISSION_PRESETS[Number(btn.dataset.quickMission)];
    sendMissionObj(p);
  });
  $('btnSendCustomMission').addEventListener('click', () => {
    const rewardKind = Number($('msRewardKind').value);
    const rewardAmount = rewardKind === REWARD_KIND.BOOK ? Number($('msRewardBook').value) : (Number($('msRewardAmount').value) || 50);
    sendMissionObj({
      title: $('msTitle').value.trim() || '老師的新任務',
      desc: $('msDesc').value.trim(),
      kind: Number($('msKind').value),
      target: Math.max(1, Number($('msTarget').value) || 1),
      rewardKind,
      rewardAmount,
    });
  });
  $('btnClearMission').addEventListener('click', async () => {
    state.mission = null;
    state.missionWinners = [];
    await dispatchDownlink(buildMission({ classId: state.classId, seq: nextSeq(), missionId: 0 }), { repeat: 2 });
    notify('已結束目前的班級任務。');
    renderMissionLeaderboard();
    renderSummary();
  });

  // Boss Cards (9 Gen 1-9 Legendary Bosses with Official Art!)
  const renderBossPicks = () => {
    $('bossPresetGrid').innerHTML = BOSS_PRESETS.map((b, i) => `
      <button type="button" class="boss-pick${i === state.boss.selectedIdx ? ' selected' : ''}" data-boss="${i}" style="--boss-accent:${b.accent}">
        <span class="boss-gen-pill">${b.gen}</span>
        <span class="boss-stars">${b.stars}</span>
        <div class="boss-art-wrap"><img class="boss-art-img" src="${b.art}" alt="${b.name}" loading="lazy"></div>
        <strong style="font-size:15px">${b.name}</strong>
        <span class="student-sub" style="font-size:11.5px">${b.subtitle.split('・')[0]}</span>
        <div class="boss-type-row">${b.types.map(t => `<span class="boss-type-pill">${t}</span>`).join('')}</div>
        <span class="student-sub">HP ${b.hp.toLocaleString()} ・ 獎勵 +${b.reward}</span>
      </button>
    `).join('');
  };
  renderBossPicks();
  $('bossPresetGrid').addEventListener('click', e => {
    const btn = e.target.closest('[data-boss]');
    if (!btn) return;
    state.boss.selectedIdx = Number(btn.dataset.boss);
    const p = BOSS_PRESETS[state.boss.selectedIdx];
    $('bossTitle').value = p.title;
    $('bossMaxHp').value = String(p.hp);
    $('bossReward').value = String(p.reward);
    renderBossPicks();
  });

  // Connect & Simulate
  $('btnConnectUsb').addEventListener('click', async () => {
    if (gateway.connected) {
      await gateway.close();
      notify('已中斷老師機連線。');
      updateConnectionUI();
      return;
    }
    try {
      if (state.simMode) { state.simMode = false; simulator.stop(); state.students.clear(); }
      await gateway.connect(state.classId);
      updateConnectionUI();
      notify('老師機已連線！現在可以開始控場囉。');
      await sendRollCall();
    } catch (err) {
      notify(`連線未成功：${err.message || err}`);
      alert(err.message || String(err));
    }
  });
  $('btnSimToggle').addEventListener('click', async () => {
    if (state.simMode) {
      state.simMode = false;
      simulator.stop();
      notify('已結束模擬試玩。');
      updateConnectionUI();
      return;
    }
    await startSimMode();
  });
  $('btnQuickSim').addEventListener('click', startSimMode);
  $('btnRollCall').addEventListener('click', sendRollCall);

  // Lock & Unlock
  async function sendLock(mode, durationSec = 0, unlockEpoch = 0) {
    const reason = $('lockReasonInput').value.trim() || '上課專心聽老師講解！';
    state.lockReason = reason;
    state.lockMode = mode;
    state.locked = mode !== LOCK_MODE.NONE;
    state.unlockEpoch = mode === LOCK_MODE.TIMED ? unlockEpoch : 0;
    const pkt = buildLock({
      classId: state.classId, seq: nextSeq(), mode,
      unlockEpoch: state.unlockEpoch, nowEpoch: localWallEpoch(),
      durationSec, reason,
    });
    if (await dispatchDownlink(pkt, { repeat: 3 })) {
      notify(mode === LOCK_MODE.NONE ? '已幫全班解鎖，小朋友可以繼續玩囉！' :
             mode === LOCK_MODE.TIMED ? `已定時鎖定全班 ${Math.round(durationSec / 60)} 分鐘，時間到會自動解開！` :
             '已鎖定全班，畫面切換為「上課專心模式」。');
      renderLockStatus();
      renderSummary();
    }
  }
  $('btnLockManual').addEventListener('click', () => sendLock(LOCK_MODE.MANUAL));
  $('btnUnlockAll').addEventListener('click', () => sendLock(LOCK_MODE.NONE));
  document.querySelectorAll('.btn-timed-lock').forEach(btn => {
    btn.addEventListener('click', () => {
      const dur = (Number(btn.dataset.min) || 15) * 60;
      sendLock(LOCK_MODE.TIMED, dur, localWallEpoch() + dur);
    });
  });
  $('btnLockByClock').addEventListener('click', () => {
    const val = $('lockUntilTime').value;
    if (!val) { alert('請先選一個解鎖時間（例如 10:30）'); return; }
    const [hh, mm] = val.split(':').map(Number);
    const now = new Date();
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0);
    if (target.getTime() <= now.getTime()) target.setDate(target.getDate() + 1);
    const dur = Math.max(60, Math.round((target.getTime() - now.getTime()) / 1000));
    sendLock(LOCK_MODE.TIMED, dur, localWallEpoch(target));
  });

  // 1-Click Mute Toggle
  $('btnMuteToggle').addEventListener('click', async () => {
    const nextMuted = !state.muted;
    state.muted = nextMuted;
    const pkt = buildMute({ classId: state.classId, seq: nextSeq(), muted: nextMuted });
    if (await dispatchDownlink(pkt, { repeat: 2 })) {
      notify(nextMuted ? '已開啟全班靜音！' : '已恢復全班音效！');
      renderSummary();
    }
  });

  // Individual Student Actions
  $('studentGrid').addEventListener('click', async e => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const mac = btn.dataset.mac;
    const st = state.students.get(mac);
    if (!st) return;
    if (btn.dataset.act === 'toggle-lock') {
      const nextMode = st.locked ? LOCK_MODE.NONE : LOCK_MODE.MANUAL;
      const pkt = buildLock({
        classId: state.classId, seq: nextSeq(), targetMac: mac, mode: nextMode,
        reason: $('lockReasonInput').value.trim() || '請先專心聽老師說話喔！',
      });
      if (await dispatchDownlink(pkt, { repeat: 2 })) notify(`${nextMode ? '已單獨鎖住' : '已幫他解鎖'}：${st.trainerName}`);
    } else if (btn.dataset.act === 'airdrop-one') {
      const pkt = buildAirdrop({
        classId: state.classId, seq: nextSeq(), targetMac: mac,
        dropId: Math.floor(Date.now() / 1000), rewardKind: REWARD_KIND.ENERGY, amount: 30,
        message: '表現超棒！老師送 +30 能量！',
      });
      if (await dispatchDownlink(pkt, { repeat: 2 })) notify(`已送 +30 能量給 ${st.trainerName}！`);
    }
  });

  // Quiz Answer Picker Buttons
  $('answerPicker').addEventListener('click', e => {
    const btn = e.target.closest('[data-ans]');
    if (!btn) return;
    state.quizCorrectIdx = Number(btn.dataset.ans);
    document.querySelectorAll('.ans-btn').forEach(b => b.classList.toggle('selected', b === btn));
  });
  $('btnStartQuiz').addEventListener('click', async () => {
    const qid = Math.floor(Date.now() / 1000) & 0x7fffffff;
    const question = $('quizQuestion').value.trim() || '請按 A / B / C / D 作答！';
    state.quiz = { id: qid, question, correctIdx: state.quizCorrectIdx, rewardEnergy: 30, phase: 1, answers: new Map() };
    const pkt = buildQuiz({
      classId: state.classId, seq: nextSeq(), quizId: qid, phase: 1,
      correctIdx: state.quizCorrectIdx, rewardEnergy: 30, durationSec: 30, question,
    });
    if (await dispatchDownlink(pkt, { repeat: 3 })) {
      notify(`搶答開始！題目已送到全班掌機。`);
      renderQuizBars();
      renderSummary();
    }
  });
  $('btnRevealQuiz').addEventListener('click', async () => {
    if (!state.quiz) return;
    state.quiz.phase = 2;
    const pkt = buildQuiz({
      classId: state.classId, seq: nextSeq(), quizId: state.quiz.id, phase: 2,
      correctIdx: state.quiz.correctIdx, rewardEnergy: 30, durationSec: 6, question: state.quiz.question,
    });
    if (await dispatchDownlink(pkt, { repeat: 3 })) {
      notify('已公佈正確答案，答對的小朋友自動拿到獎勵囉！');
      renderQuizBars();
      renderWatchPreview();
    }
  });
  $('btnCloseQuiz').addEventListener('click', async () => {
    const qid = state.quiz ? state.quiz.id : 0;
    state.quiz = null;
    await dispatchDownlink(buildQuiz({ classId: state.classId, seq: nextSeq(), quizId: qid, phase: 0 }), { repeat: 2 });
    notify('已結束本題搶答。');
    renderQuizBars();
    renderSummary();
  });

  // Boss Battle (1-Click Start + Auto-Open Projector!)
  $('btnStartBoss').addEventListener('click', async () => {
    const b = state.boss;
    const preset = BOSS_PRESETS[b.selectedIdx] || BOSS_PRESETS[0];
    b.bossId = Math.floor(Date.now() / 1000) & 0x7fffffff;
    b.active = true;
    b.phase = 1;
    b.species = preset.species;
    b.title = $('bossTitle').value.trim() || preset.title;
    b.maxHp = Math.max(500, Number($('bossMaxHp').value) || preset.hp);
    b.curHp = b.maxHp;
    b.rewardEnergy = Math.max(10, Number($('bossReward').value) || preset.reward);
    b.hits = 0;
    b.damageByMac.clear();

    const pkt = buildBoss({
      classId: state.classId, seq: nextSeq(), isStart: true,
      bossId: b.bossId, phase: 1, species: b.species, maxHp: b.maxHp, curHp: b.curHp,
      rewardEnergy: b.rewardEnergy, title: b.title,
    });
    if (await dispatchDownlink(pkt, { repeat: 3 })) {
      notify(`⚔️ 全班打 BOSS 開始！「${b.title}」已登場！`);
      renderBossPanel();
      renderWatchPreview();
      openProjector('boss');
      if (b.syncTimer) clearInterval(b.syncTimer);
      b.syncTimer = setInterval(async () => {
        if (!b.active || b.phase !== 1) return;
        await dispatchDownlink(buildBoss({
          classId: state.classId, seq: nextSeq(), isStart: false,
          bossId: b.bossId, phase: 1, species: b.species, maxHp: b.maxHp, curHp: b.curHp,
          rewardEnergy: b.rewardEnergy, title: b.title,
        }), { repeat: 1 });
      }, 1500);
    }
  });
  $('btnEndBoss').addEventListener('click', async () => {
    const b = state.boss;
    if (b.syncTimer) { clearInterval(b.syncTimer); b.syncTimer = null; }
    b.active = false;
    b.phase = 0;
    await dispatchDownlink(buildBoss({ classId: state.classId, seq: nextSeq(), isStart: false, bossId: b.bossId, phase: 0 }), { repeat: 2 });
    notify('已結束世界 BOSS 戰。');
    renderBossPanel();
    renderWatchPreview();
  });

  // More Tools: Airdrop, Announce, Advanced Config
  $('btnSendDrop').addEventListener('click', async () => {
    const targetMac = $('dropTarget').value || null;
    const rewardKind = Number($('dropKind').value);
    const amount = rewardKind === REWARD_KIND.BOOK ? Number($('dropBook').value) : (Number($('dropAmount').value) || 50);
    const message = $('dropMsg').value.trim() || '老師送禮物給你！';
    const pkt = buildAirdrop({
      classId: state.classId, seq: nextSeq(), targetMac,
      dropId: Math.floor(Date.now() / 1000) & 0x7fffffff,
      rewardKind, amount, message,
    });
    if (await dispatchDownlink(pkt, { repeat: 2 })) {
      state.lastPopup = { kind: 'airdrop', title: REWARD_KIND_LABEL[rewardKind], body: message, until: Date.now() + 7000 };
      notify(`🎁 已把 ${REWARD_KIND_LABEL[rewardKind]} 送出去了！`);
      renderWatchPreview();
    }
  });
  $('btnSendAnn').addEventListener('click', async () => {
    const title = $('annTitle').value.trim() || '老師提醒';
    const body = $('annBody').value.trim();
    const durationSec = Math.max(3, Number($('annSec').value) || 15);
    const pkt = buildAnnounce({ classId: state.classId, seq: nextSeq(), durationSec, title, body });
    if (await dispatchDownlink(pkt, { repeat: 2 })) {
      state.lastPopup = { kind: 'announce', title, body, until: Date.now() + durationSec * 1000 };
      notify(`📣 已把「${title}」顯示在全班掌機上！`);
      renderWatchPreview();
    }
  });
  $('btnDismissAnn').addEventListener('click', async () => {
    state.lastPopup = null;
    await dispatchDownlink(buildAnnounce({ classId: state.classId, seq: nextSeq(), durationSec: 0 }), { repeat: 2 });
    notify('已幫大家關閉提醒畫面。');
    renderWatchPreview();
  });
  $('teacherPinInput').addEventListener('input', () => {
    $('pinBadgeEcho').textContent = $('teacherPinInput').value || '2468';
  });
  $('btnPushConfig').addEventListener('click', async () => {
    const pinStr = $('teacherPinInput').value.trim();
    if (!/^\d{4}$/.test(pinStr)) { alert('緊急解鎖密碼必須是 4 位數字喔（例如 2468）'); return; }
    const newCid = Math.max(1, Math.min(99, Number($('classIdInput').value) || 1));
    const url = $('wifiFeedUrlInput').value.trim();
    const pkt = buildSetClass({
      classId: state.classId, seq: nextSeq(), newClassId: newCid,
      newPin: Number(pinStr), wifiFeedUrl: url,
    });
    if (await dispatchDownlink(pkt, { repeat: 3 })) {
      state.classId = newCid;
      if (gateway.connected) await gateway.startHub(newCid);
      if (state.simMode) simulator.start(newCid);
      notify(`已將新密碼 (${pinStr}) 與班級編號 (${newCid}) 同步給全班！`);
      renderSummary();
    }
  });
  $('btnCopyJson').addEventListener('click', async () => {
    await navigator.clipboard?.writeText($('planCJsonPreview').textContent);
    notify('已複製 Wi-Fi 同步檔內容！');
  });
  $('btnDownloadJson').addEventListener('click', () => {
    const blob = new Blob([$('planCJsonPreview').textContent], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'classroom.json';
    a.click();
    URL.revokeObjectURL(a.href);
    notify('已下載 classroom.json！');
  });

  // Projector controls
  $('btnProjector').addEventListener('click', () => openProjector(state.quiz ? 'quiz' : 'boss'));
  $('btnBossProjector').addEventListener('click', () => openProjector('boss'));
  $('btnQuizProjector').addEventListener('click', () => openProjector('quiz'));
  $('btnProjUlt').addEventListener('click', triggerProjectorUltimate);
  $('btnProjSwitchMode').addEventListener('click', () => openProjector(state.projectorView === 'boss' ? 'quiz' : 'boss'));
  $('btnProjClose').addEventListener('click', () => $('projectorOverlay').classList.remove('open'));

  setInterval(renderLockStatus, 1000);
  renderQuizBars();
  renderLockStatus();
  renderSummary();
  renderBossPanel();
  updateConnectionUI();
}

initUI();
