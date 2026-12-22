// BlockPoke 1.75G Teacher Classroom Hub Controller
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
  students: new Map(), // mac -> student state
  mission: null,
  missionWinners: [],
  quiz: null, // { id, question, correctIdx, rewardEnergy, phase, answers: Map<mac, {choice, correct, trainer, ms}> }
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
    damageByMac: new Map(), // mac -> { trainer, dmg }
    syncTimer: null,
  },
  projectorView: 'boss',
  logs: [],
};

function log(msg) {
  const t = new Date().toTimeString().slice(0, 8);
  state.logs.unshift(`[${t}] ${msg}`);
  if (state.logs.length > 60) state.logs.length = 60;
  $('activityLog').textContent = state.logs.join('\n');
}

const gateway = new UsbClassroomGateway({
  onPacket: (mac, pkt) => handleUplink(mac, pkt),
  onDisconnect: () => {
    log('老師機 USB 已斷線。');
    updateConnBadge();
  },
  onLog: log,
});

const simulator = new ClassroomSimulator({
  onPacket: (mac, pkt) => handleUplink(mac, pkt),
});

function nextSeq() {
  return state.seq++;
}

async function dispatchDownlink(bytes, { repeat = 2 } = {}) {
  if (state.simMode) {
    simulator.receiveDownlink(bytes);
    return true;
  }
  if (!gateway.connected) {
    log('尚未連接老師機 USB（或先點上方「模擬 12 人班級」演示）。');
    return false;
  }
  try {
    await gateway.sendPacket(bytes, { repeat });
    return true;
  } catch (err) {
    log(`傳送失敗：${err.message || err}`);
    return false;
  }
}

// ---- Handle Student Uplink Packets (Real Hardware & Simulator Identical!) ----
function handleUplink(mac, pkt) {
  if (!pkt || !pkt.parsed) return;
  const now = Date.now();
  const d = pkt.parsed;

  if (pkt.cmd === CMD.RSP_STATUS) {
    const prev = state.students.get(mac) || {};
    state.students.set(mac, {
      ...prev,
      mac,
      lastSeen: now,
      batPct: d.batPct,
      locked: d.locked,
      muted: d.muted,
      charging: d.charging,
      missionDone: d.missionDone,
      sleeping: d.sleeping,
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
    renderMetrics();
    refreshDropTargetOptions();
  } else if (pkt.cmd === CMD.RSP_MISSION_DONE) {
    if (state.mission && d.missionId === state.mission.missionId) {
      if (!state.missionWinners.some(w => w.mac === mac)) {
        state.missionWinners.push({
          mac,
          trainerName: d.trainerName,
          petName: d.petName,
          elapsedSec: d.elapsedSec,
        });
        log(`🏆 ${d.trainerName}（${d.petName}）完成任務！耗時 ${d.elapsedSec} 秒`);
        renderMissionLeaderboard();
        renderMetrics();
      }
    }
  } else if (pkt.cmd === CMD.RSP_QUIZ_ANS) {
    if (state.quiz && d.quizId === state.quiz.id) {
      state.quiz.answers.set(mac, {
        choice: d.choice,
        correct: d.correct,
        trainerName: d.trainerName,
        ms: d.answerMs,
      });
      renderQuizStats();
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
      if (b.curHp === 0) {
        finishBossVictory();
      }
    }
  }
}

// ---- Renderers ----
function updateConnBadge() {
  const el = $('connBadge');
  const btnUsb = $('btnConnectUsb');
  const btnSim = $('btnSimToggle');
  if (gateway.connected) {
    el.className = 'status-dot online';
    el.textContent = `老師機已連線 (${gateway.info?.fw || '1.75G'})`;
    btnUsb.textContent = '🔌 中斷老師機 USB';
  } else if (state.simMode) {
    el.className = 'status-dot sim';
    el.textContent = '模擬 12 人班級中';
    btnUsb.textContent = '🔌 連接老師機 USB';
  } else {
    el.className = 'status-dot';
    el.textContent = '未連線';
    btnUsb.textContent = '🔌 連接老師機 USB';
  }
  btnSim.textContent = state.simMode ? '⏹ 停止模擬班級' : '🧪 模擬 12 人班級';
}

function renderMetrics() {
  const list = [...state.students.values()];
  $('mOnline').textContent = String(list.length);
  $('mClassLabel').textContent = `班級頻道 ${String(state.classId).padStart(2, '0')}・ESP-NOW CH6`;

  if (state.locked) {
    $('mLockState').textContent = state.lockMode === LOCK_MODE.TIMED ? '定時鎖定' : '已鎖定';
    $('mLockState').style.color = 'var(--red)';
  } else {
    $('mLockState').textContent = '自由活動';
    $('mLockState').style.color = 'var(--green)';
  }

  $('mMuteState').textContent = state.muted ? '全班靜音' : '正常音效';
  $('mMuteState').style.color = state.muted ? 'var(--amber)' : 'var(--ink)';

  if (state.mission) {
    const done = list.filter(s => s.missionId === state.mission.missionId && s.missionDone).length;
    const total = Math.max(list.length, state.missionWinners.length);
    const pct = total ? Math.round((Math.max(done, state.missionWinners.length) * 100) / total) : 0;
    $('mMissionRate').textContent = `${pct}%`;
    $('mMissionSub').textContent = `${state.mission.title}（${Math.max(done, state.missionWinners.length)}/${total}）`;
  } else {
    $('mMissionRate').textContent = '--';
    $('mMissionSub').textContent = '尚未發布班級任務';
  }
  renderPlanCJson();
}

function renderLockBanner() {
  const banner = $('lockBanner');
  const txt = $('lockBannerText');
  const timer = $('lockBannerTimer');
  if (!state.locked) {
    banner.className = 'lock-banner';
    txt.textContent = '🔓 全班目前為自由使用狀態';
    timer.textContent = '';
    $('mLockSub').textContent = '全班正常使用中';
    return;
  }
  banner.className = 'lock-banner locked';
  if (state.lockMode === LOCK_MODE.TIMED && state.unlockEpoch > 0) {
    const rem = Math.max(0, state.unlockEpoch - localWallEpoch());
    const mm = String(Math.floor(rem / 60)).padStart(2, '0');
    const ss = String(rem % 60).padStart(2, '0');
    txt.textContent = `🔒 定時封鎖中：「${state.lockReason}」`;
    timer.textContent = rem > 0 ? `剩餘 ${mm}:${ss} 自動解鎖` : '已達解鎖時間';
    $('mLockSub').textContent = rem > 0 ? `倒數 ${mm}:${ss} 自動解鎖` : '已達自動解鎖時間';
    if (rem === 0 && state.locked) {
      state.locked = false;
      state.lockMode = LOCK_MODE.NONE;
      state.unlockEpoch = 0;
      renderMetrics();
    }
  } else {
    txt.textContent = `🔒 手動封鎖中：「${state.lockReason}」`;
    timer.textContent = '需手動按解鎖（或老師 NFC 卡 / 4 位 PIN 碼）';
    $('mLockSub').textContent = '等待老師解鎖';
  }
}

function renderRoster() {
  const grid = $('studentGrid');
  const list = [...state.students.values()].sort((a, b) => a.trainerName.localeCompare(b.trainerName, 'zh-Hant'));
  $('rosterSummary').textContent = list.length ? `已連線 ${list.length} 台學生機` : '尚未收到回報';
  if (!list.length) {
    grid.innerHTML = '<div class="empty-state">連接老師機並點選「立即全班點名」，或點上方「模擬 12 人班級」即可即時查看所有學生狀態。</div>';
    return;
  }
  grid.innerHTML = '';
  for (const s of list) {
    const card = document.createElement('div');
    card.className = `student-card${s.locked ? ' is-locked' : ''}`;
    const spName = SPECIES_NAME[s.speciesId] || s.petName || `#${s.speciesId}`;
    const pct = s.missionTarget ? Math.min(100, Math.round((s.missionProgress * 100) / s.missionTarget)) : 0;
    const batLabel = s.batPct == null ? '--%' : `${s.batPct}%${s.charging ? '⚡' : ''}`;
    card.innerHTML = `
      <div class="student-top">
        <div>
          <div class="student-name">${escapeHtml(s.trainerName)}</div>
          <div class="student-meta">${escapeHtml(s.petName || spName)}・Lv.${s.level}・⚡${s.energy}</div>
        </div>
        <span class="badge ${s.batPct != null && s.batPct < 25 ? 'lowbat' : ''}">🔋 ${batLabel}</span>
      </div>
      <div class="badge-row">
        ${s.locked ? '<span class="badge lock">🔒 已鎖定</span>' : '<span class="badge">🔓 使用中</span>'}
        ${s.muted ? '<span class="badge mute">🔇 靜音</span>' : ''}
        ${s.missionDone ? '<span class="badge done">✓ 任務完成</span>' : ''}
        <span class="badge">👟 ${s.dailySteps} 步</span>
      </div>
      ${s.missionId ? `<div><div class="student-meta">任務進度 ${s.missionProgress}/${s.missionTarget}</div><div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div></div>` : ''}
      <div class="btn-row">
        <button class="btn-sm ${s.locked ? 'btn-success' : 'btn-danger'}" data-act="toggle-lock" data-mac="${s.mac}">${s.locked ? '🔓 解鎖' : '🔒 單獨鎖'}</button>
        <button class="btn-sm btn-amber" data-act="airdrop-one" data-mac="${s.mac}">🎁 空投+30</button>
      </div>
    `;
    grid.appendChild(card);
  }
}

function refreshDropTargetOptions() {
  const sel = $('dropTarget');
  const prev = sel.value;
  const list = [...state.students.values()].sort((a, b) => a.trainerName.localeCompare(b.trainerName, 'zh-Hant'));
  sel.innerHTML = '<option value="">全班所有訓練家</option>' +
    list.map(s => `<option value="${s.mac}">${escapeHtml(s.trainerName)}（${escapeHtml(s.petName)} / ${s.mac.slice(-5)}）</option>`).join('');
  if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
}

function renderMissionLeaderboard() {
  const ul = $('missionLeaderboard');
  $('missionRankCount').textContent = `${state.missionWinners.length} 人完成`;
  if (!state.missionWinners.length) {
    ul.innerHTML = '<li class="empty-state">等待學生完成任務回報中…</li>';
    return;
  }
  ul.innerHTML = state.missionWinners.map((w, i) => `
    <li class="rank-item">
      <div style="display:flex;align-items:center;gap:10px">
        <span class="rank-num">${i + 1}</span>
        <strong>${escapeHtml(w.trainerName)}</strong>
        <span class="student-meta">${escapeHtml(w.petName)}</span>
      </div>
      <span class="badge done">${w.elapsedSec} 秒完成</span>
    </li>
  `).join('');
}

function renderQuizStats() {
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
  const updateBars = root => {
    root.innerHTML = counts.map((cnt, i) => {
      const pct = total ? Math.round((cnt * 100) / total) : 0;
      const isRight = q && q.phase === 2 && q.correctIdx === i;
      return `
        <div class="quiz-bar-col${isRight ? ' is-correct' : ''}">
          <strong>${letters[i]}${isRight ? ' ★ 正解' : ''}</strong>
          <div class="quiz-bar-track"><div class="quiz-bar-fill bar-${i}" style="height:${pct}%"></div></div>
          <span class="student-meta">${cnt} 人 (${pct}%)</span>
        </div>
      `;
    }).join('');
  };
  updateBars($('quizBars'));
  updateBars($('projQuizBars'));
  if (q) $('projQuizQ').textContent = q.question;
}

function renderBossPanel() {
  const b = state.boss;
  const pct = b.maxHp ? Math.max(0, Math.min(100, Math.round((b.curHp * 100) / b.maxHp))) : 0;
  $('bossHpFill').style.width = `${pct}%`;
  $('bossHpLabel').textContent = b.active
    ? (b.phase === 2 ? `★ 全班討伐成功！共擊出 ${b.hits} 次合體攻擊！` : `HP ${b.curHp.toLocaleString()} / ${b.maxHp.toLocaleString()} (${pct}%)`)
    : '尚未開始';
  $('bossTotalHits').textContent = `${b.hits} 次攻擊`;

  const ranked = [...b.damageByMac.values()].sort((a, b2) => b2.dmg - a.dmg);
  const ul = $('bossLeaderboard');
  if (!ranked.length) {
    ul.innerHTML = '<li class="empty-state">開始 BOSS 戰後，全班學生連點或搖晃圓屏即可即時累積團隊傷害！</li>';
  } else {
    ul.innerHTML = ranked.slice(0, 10).map((r, i) => `
      <li class="rank-item">
        <div style="display:flex;align-items:center;gap:10px">
          <span class="rank-num">${i + 1}</span>
          <strong>${escapeHtml(r.trainerName)}</strong>
        </div>
        <span class="badge">${r.dmg.toLocaleString()} 傷害</span>
      </li>
    `).join('');
  }

  // Update Projector View too
  const preset = BOSS_PRESETS[b.selectedIdx] || BOSS_PRESETS[0];
  $('projBossIcon').textContent = preset.emoji;
  $('projBossName').textContent = b.title || preset.name;
  $('projBossSubtitle').textContent = b.phase === 2
    ? `🎉 恭喜全班擊敗 ${preset.name}！每人獲得能量 +${b.rewardEnergy}！`
    : '全班連點／搖晃 BlockPoke 1.75G 一起發動合體攻擊！';
  $('projHpFill').style.width = `${pct}%`;
  $('projHpText').textContent = `HP ${b.curHp.toLocaleString()} / ${b.maxHp.toLocaleString()} (${pct}%)`;
  $('projMvpList').innerHTML = ranked.slice(0, 6).map((r, i) => `
    <li><span>#${i + 1} ${escapeHtml(r.trainerName)}</span><span style="color:#fde047">${r.dmg.toLocaleString()}</span></li>
  `).join('') || '<li><span>等待第一發攻擊…</span><span>0</span></li>';
}

function spawnProjectorHit(trainerName, dmg, crit) {
  if (!$('projectorOverlay').classList.contains('open')) return;
  const box = $('projBossBox');
  const icon = $('projBossIcon');
  icon.classList.add('hit');
  setTimeout(() => icon.classList.remove('hit'), 100);
  const el = document.createElement('div');
  el.className = `dmg-float${crit ? ' crit' : ''}`;
  el.textContent = `${trainerName} -${dmg}${crit ? ' 暴擊!' : ''}`;
  el.style.left = `${18 + Math.random() * 62}%`;
  el.style.top = `${26 + Math.random() * 34}%`;
  box.appendChild(el);
  setTimeout(() => el.remove(), 1100);
}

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
  log(`🎉 全班成功擊破世界 BOSS「${b.title}」！已自動派發全班能量 +${b.rewardEnergy}`);
  renderBossPanel();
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

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---- Wire UI Controls ----
function initUI() {
  // Tabs
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      $(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });

  // Populate Skill Book selects
  const bookOpts = SKILL_BOOKS.map(b => `<option value="${b.idx}">${b.code} ${b.name}</option>`).join('');
  $('msRewardBook').innerHTML = bookOpts;
  $('dropBook').innerHTML = bookOpts;

  const toggleBookInput = (kindEl, amtEl, bookEl) => {
    const k = Number(kindEl.value);
    bookEl.style.display = k === REWARD_KIND.BOOK ? 'block' : 'none';
    amtEl.style.display = k === REWARD_KIND.BOOK ? 'none' : 'block';
  };
  $('msRewardKind').addEventListener('change', () => toggleBookInput($('msRewardKind'), $('msRewardAmount'), $('msRewardBook')));
  $('dropKind').addEventListener('change', () => toggleBookInput($('dropKind'), $('dropAmount'), $('dropBook')));

  // Populate Mission Presets
  $('missionPresets').innerHTML = MISSION_PRESETS.map((p, i) => `
    <button class="preset-btn" data-preset="${i}">
      <span class="ptag">${p.tag}</span>
      <span class="ptitle">${p.title}</span>
      <span class="pdesc">${MISSION_KIND_LABEL[p.kind]} ×${p.target} → ${REWARD_KIND_LABEL[p.rewardKind]}</span>
    </button>
  `).join('');
  $('missionPresets').addEventListener('click', e => {
    const btn = e.target.closest('[data-preset]');
    if (!btn) return;
    const p = MISSION_PRESETS[Number(btn.dataset.preset)];
    $('msTitle').value = p.title;
    $('msDesc').value = p.desc;
    $('msKind').value = String(p.kind);
    $('msTarget').value = String(p.target);
    $('msRewardKind').value = String(p.rewardKind);
    if (p.rewardKind === REWARD_KIND.BOOK) $('msRewardBook').value = String(p.rewardAmount);
    else $('msRewardAmount').value = String(p.rewardAmount);
    toggleBookInput($('msRewardKind'), $('msRewardAmount'), $('msRewardBook'));
  });

  // Populate Boss Presets
  const renderBossPresets = () => {
    $('bossPresetGrid').innerHTML = BOSS_PRESETS.map((b, i) => `
      <button class="boss-card${i === state.boss.selectedIdx ? ' selected' : ''}" data-boss="${i}">
        <span class="boss-emoji">${b.emoji}</span>
        <strong>${b.name}</strong>
        <span class="student-meta">HP ${b.hp.toLocaleString()}・+${b.reward}⚡</span>
      </button>
    `).join('');
  };
  renderBossPresets();
  $('bossPresetGrid').addEventListener('click', e => {
    const btn = e.target.closest('[data-boss]');
    if (!btn) return;
    state.boss.selectedIdx = Number(btn.dataset.boss);
    const p = BOSS_PRESETS[state.boss.selectedIdx];
    $('bossTitle').value = p.title;
    $('bossMaxHp').value = String(p.hp);
    $('bossReward').value = String(p.reward);
    renderBossPresets();
  });

  // Class ID change
  $('classIdInput').addEventListener('change', async () => {
    const v = Math.max(1, Math.min(99, Number($('classIdInput').value) || 1));
    state.classId = v;
    $('classIdInput').value = String(v);
    $('pushClassIdInput').value = String(v);
    if (gateway.connected) await gateway.startHub(v);
    if (state.simMode) simulator.start(v);
    renderMetrics();
  });

  // USB Connect
  $('btnConnectUsb').addEventListener('click', async () => {
    if (gateway.connected) {
      await gateway.close();
      log('已中斷老師機 USB 連線。');
      updateConnBadge();
      return;
    }
    try {
      if (state.simMode) { state.simMode = false; simulator.stop(); state.students.clear(); }
      await gateway.connect(state.classId);
      updateConnBadge();
      await sendRollCall();
    } catch (err) {
      log(`USB 連線失敗：${err.message || err}`);
      alert(err.message || String(err));
    }
  });

  // Simulator Toggle
  $('btnSimToggle').addEventListener('click', async () => {
    if (state.simMode) {
      state.simMode = false;
      simulator.stop();
      log('已停止模擬班級。');
      updateConnBadge();
      return;
    }
    if (gateway.connected) await gateway.close();
    state.simMode = true;
    state.students.clear();
    simulator.start(state.classId);
    updateConnBadge();
    log('🧪 已啟動 12 人模擬班級（走完全相同的 128B BPC1 協定）。');
    await sendRollCall();
  });

  // Roll-call & Time Sync
  async function sendRollCall() {
    const pkt = buildPing({
      classId: state.classId, seq: nextSeq(), epoch: localWallEpoch(),
      syncLock: true, locked: state.locked, unlockEpoch: state.unlockEpoch,
      syncMute: true, muted: state.muted,
      activeMissionId: state.mission ? state.mission.missionId : 0,
    });
    if (await dispatchDownlink(pkt, { repeat: 2 })) log('📡 已廣播全班點名＆時間同步。');
  }
  $('btnRollCall').addEventListener('click', sendRollCall);
  $('btnSyncClock').addEventListener('click', sendRollCall);

  // Lock Controls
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
      log(mode === LOCK_MODE.NONE ? '🔓 已廣播全班解鎖！' :
          mode === LOCK_MODE.TIMED ? `🔒 已定時鎖定全班 ${Math.round(durationSec / 60)} 分鐘（「${reason}」）` :
          `🔒 已手動鎖定全班（「${reason}」）`);
      renderLockBanner();
      renderMetrics();
    }
  }
  $('btnLockManual').addEventListener('click', () => sendLock(LOCK_MODE.MANUAL));
  $('btnUnlockAll').addEventListener('click', () => sendLock(LOCK_MODE.NONE));
  document.querySelectorAll('.btn-timed-lock').forEach(btn => {
    btn.addEventListener('click', () => {
      const mins = Number(btn.dataset.min) || 15;
      const dur = mins * 60;
      sendLock(LOCK_MODE.TIMED, dur, localWallEpoch() + dur);
    });
  });
  $('btnLockByClock').addEventListener('click', () => {
    const val = $('lockUntilTime').value;
    if (!val) { alert('請先選擇解鎖時刻（例如 10:30）'); return; }
    const [hh, mm] = val.split(':').map(Number);
    const now = new Date();
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0);
    if (target.getTime() <= now.getTime()) target.setDate(target.getDate() + 1);
    const dur = Math.max(60, Math.round((target.getTime() - now.getTime()) / 1000));
    sendLock(LOCK_MODE.TIMED, dur, localWallEpoch(target));
  });

  // Mute Controls
  $('btnMuteAll').addEventListener('click', async () => {
    state.muted = true;
    const pkt = buildMute({ classId: state.classId, seq: nextSeq(), muted: true });
    if (await dispatchDownlink(pkt, { repeat: 2 })) { log('🔇 已廣播全班靜音。'); renderMetrics(); }
  });
  $('btnUnmuteAll').addEventListener('click', async () => {
    state.muted = false;
    const pkt = buildMute({ classId: state.classId, seq: nextSeq(), muted: false });
    if (await dispatchDownlink(pkt, { repeat: 2 })) { log('🔊 已解除全班靜音。'); renderMetrics(); }
  });

  // Individual Student Card Actions (Lock/Unlock one, Airdrop one)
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
        reason: $('lockReasonInput').value.trim() || '請先專心聽講！',
      });
      if (await dispatchDownlink(pkt, { repeat: 2 })) {
        log(`${nextMode ? '🔒 單獨鎖定' : '🔓 單獨解鎖'}：${st.trainerName}`);
      }
    } else if (btn.dataset.act === 'airdrop-one') {
      const pkt = buildAirdrop({
        classId: state.classId, seq: nextSeq(), targetMac: mac,
        dropId: Math.floor(Date.now() / 1000), rewardKind: REWARD_KIND.ENERGY, amount: 30,
        message: '表現優異！老師加碼 +30 能量！',
      });
      if (await dispatchDownlink(pkt, { repeat: 2 })) log(`🎁 已單獨空投 +30 能量給 ${st.trainerName}`);
    }
  });
  $('btnClearRoster').addEventListener('click', () => { state.students.clear(); renderRoster(); renderMetrics(); });

  // Mission Broadcast
  $('btnSendMission').addEventListener('click', async () => {
    const kind = Number($('msKind').value);
    const rewardKind = Number($('msRewardKind').value);
    const rewardAmount = rewardKind === REWARD_KIND.BOOK ? Number($('msRewardBook').value) : (Number($('msRewardAmount').value) || 40);
    const m = {
      missionId: Math.floor(Date.now() / 1000) & 0x7fffffff,
      title: $('msTitle').value.trim() || '老師的新任務',
      desc: $('msDesc').value.trim(),
      kind,
      target: Math.max(1, Number($('msTarget').value) || 1),
      rewardKind,
      rewardAmount,
    };
    state.mission = m;
    state.missionWinners = [];
    const pkt = buildMission({ classId: state.classId, seq: nextSeq(), ...m });
    if (await dispatchDownlink(pkt, { repeat: 3 })) {
      log(`🎯 已廣播班級任務「${m.title}」（${MISSION_KIND_LABEL[kind]} ×${m.target}）`);
      renderMissionLeaderboard();
      renderMetrics();
    }
  });
  $('btnClearMission').addEventListener('click', async () => {
    state.mission = null;
    state.missionWinners = [];
    const pkt = buildMission({ classId: state.classId, seq: nextSeq(), missionId: 0 });
    await dispatchDownlink(pkt, { repeat: 2 });
    log('已清除進行中的班級任務。');
    renderMissionLeaderboard();
    renderMetrics();
  });

  // Live Quiz
  $('btnStartQuiz').addEventListener('click', async () => {
    const qid = Math.floor(Date.now() / 1000) & 0x7fffffff;
    const question = $('quizQuestion').value.trim() || '請作答 A/B/C/D！';
    const correctIdx = Number($('quizCorrect').value);
    const durationSec = Math.max(5, Number($('quizDuration').value) || 30);
    const rewardEnergy = Math.max(5, Number($('quizReward').value) || 30);
    state.quiz = { id: qid, question, correctIdx, rewardEnergy, phase: 1, answers: new Map() };
    const pkt = buildQuiz({ classId: state.classId, seq: nextSeq(), quizId: qid, phase: 1, correctIdx, rewardEnergy, durationSec, question });
    if (await dispatchDownlink(pkt, { repeat: 3 })) {
      log(`✋ 已發起課堂搶答：「${question}」`);
      renderQuizStats();
    }
  });
  $('btnRevealQuiz').addEventListener('click', async () => {
    if (!state.quiz) return;
    state.quiz.phase = 2;
    const pkt = buildQuiz({
      classId: state.classId, seq: nextSeq(), quizId: state.quiz.id, phase: 2,
      correctIdx: state.quiz.correctIdx, rewardEnergy: state.quiz.rewardEnergy,
      durationSec: 6, question: state.quiz.question,
    });
    if (await dispatchDownlink(pkt, { repeat: 3 })) {
      log('★ 已揭曉搶答答案並派發答對獎勵！');
      renderQuizStats();
    }
  });
  $('btnCloseQuiz').addEventListener('click', async () => {
    const qid = state.quiz ? state.quiz.id : 0;
    state.quiz = null;
    const pkt = buildQuiz({ classId: state.classId, seq: nextSeq(), quizId: qid, phase: 0 });
    await dispatchDownlink(pkt, { repeat: 2 });
    log('已結束搶答。');
    renderQuizStats();
  });

  // World Boss Raid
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
      log(`🐉 全班世界 BOSS 戰開始！「${b.title}」（HP ${b.maxHp.toLocaleString()}）`);
      renderBossPanel();
      if (b.syncTimer) clearInterval(b.syncTimer);
      b.syncTimer = setInterval(async () => {
        if (!b.active || b.phase !== 1) return;
        const syncPkt = buildBoss({
          classId: state.classId, seq: nextSeq(), isStart: false,
          bossId: b.bossId, phase: 1, species: b.species, maxHp: b.maxHp, curHp: b.curHp,
          rewardEnergy: b.rewardEnergy, title: b.title,
        });
        await dispatchDownlink(syncPkt, { repeat: 1 });
      }, 1500);
    }
  });
  $('btnEndBoss').addEventListener('click', async () => {
    const b = state.boss;
    if (b.syncTimer) { clearInterval(b.syncTimer); b.syncTimer = null; }
    b.active = false;
    b.phase = 0;
    const pkt = buildBoss({ classId: state.classId, seq: nextSeq(), isStart: false, bossId: b.bossId, phase: 0 });
    await dispatchDownlink(pkt, { repeat: 2 });
    log('已結束世界 BOSS 戰。');
    renderBossPanel();
  });

  // Airdrop & Announce & Dual Unlock Config
  $('btnSendDrop').addEventListener('click', async () => {
    const targetMac = $('dropTarget').value || null;
    const rewardKind = Number($('dropKind').value);
    const amount = rewardKind === REWARD_KIND.BOOK ? Number($('dropBook').value) : (Number($('dropAmount').value) || 50);
    const message = $('dropMsg').value.trim() || '老師空投獎勵！';
    const pkt = buildAirdrop({
      classId: state.classId, seq: nextSeq(), targetMac,
      dropId: Math.floor(Date.now() / 1000) & 0x7fffffff,
      rewardKind, amount, message,
    });
    if (await dispatchDownlink(pkt, { repeat: 2 })) {
      log(`🎁 已空投 ${REWARD_KIND_LABEL[rewardKind]} 給 ${targetMac ? targetMac : '全班'}！`);
    }
  });
  $('btnSendAnn').addEventListener('click', async () => {
    const title = $('annTitle').value.trim() || '老師重要通知';
    const body = $('annBody').value.trim();
    const durationSec = Math.max(3, Number($('annSec').value) || 15);
    const pkt = buildAnnounce({ classId: state.classId, seq: nextSeq(), durationSec, title, body });
    if (await dispatchDownlink(pkt, { repeat: 2 })) log(`📣 已廣播全班公告：「${title}」`);
  });
  $('btnDismissAnn').addEventListener('click', async () => {
    const pkt = buildAnnounce({ classId: state.classId, seq: nextSeq(), durationSec: 0 });
    await dispatchDownlink(pkt, { repeat: 2 });
    log('已關閉學生端公告視窗。');
  });
  $('btnPushConfig').addEventListener('click', async () => {
    const pinStr = $('teacherPinInput').value.trim();
    if (!/^\d{4}$/.test(pinStr)) { alert('老師緊急解鎖 PIN 碼必須是 4 位數字（例如 2468）'); return; }
    const newCid = Math.max(1, Math.min(99, Number($('pushClassIdInput').value) || 1));
    const url = $('wifiFeedUrlInput').value.trim();
    const pkt = buildSetClass({
      classId: state.classId, seq: nextSeq(), newClassId: newCid,
      newPin: Number(pinStr), wifiFeedUrl: url,
    });
    if (await dispatchDownlink(pkt, { repeat: 3 })) {
      state.classId = newCid;
      $('classIdInput').value = String(newCid);
      log(`🛡️ 已同步全班設定：頻道 ${String(newCid).padStart(2, '0')}・緊急 PIN ${pinStr}・Wi-Fi 同步網址`);
      renderMetrics();
    }
  });

  // Plan C JSON Download / Copy
  $('btnCopyJson').addEventListener('click', async () => {
    await navigator.clipboard?.writeText($('planCJsonPreview').textContent);
    log('☁️ 已複製方案 C classroom.json 內容。');
  });
  $('btnDownloadJson').addEventListener('click', () => {
    const blob = new Blob([$('planCJsonPreview').textContent], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'classroom.json';
    a.click();
    URL.revokeObjectURL(a.href);
    log('☁️ 已下載 classroom.json（上傳至網站即可供學生機 Wi-Fi 同步）。');
  });

  // Projector Mode
  const openProjector = view => {
    state.projectorView = view;
    $('projBossView').style.display = view === 'boss' ? 'grid' : 'none';
    $('projQuizView').style.display = view === 'quiz' ? 'grid' : 'none';
    $('projTitle').textContent = view === 'boss' ? '🐉 BlockPoke 1.75G 全班世界 BOSS 戰' : '✋ BlockPoke 1.75G 課堂即時搶答';
    $('projectorOverlay').classList.add('open');
    renderBossPanel();
    renderQuizStats();
  };
  $('btnProjector').addEventListener('click', () => openProjector(state.quiz ? 'quiz' : 'boss'));
  $('btnBossProjector').addEventListener('click', () => openProjector('boss'));
  $('btnProjSwitchMode').addEventListener('click', () => openProjector(state.projectorView === 'boss' ? 'quiz' : 'boss'));
  $('btnProjClose').addEventListener('click', () => $('projectorOverlay').classList.remove('open'));

  // 1s live countdown tick for timed lock
  setInterval(renderLockBanner, 1000);
  renderLockBanner();
  renderMetrics();
  renderBossPanel();
  updateConnBadge();
}

initUI();
