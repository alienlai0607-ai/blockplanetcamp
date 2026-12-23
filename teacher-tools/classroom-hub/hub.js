// BlockPoke 1.75G Teacher Classroom Hub — Clean Beginner-Friendly Pro Controller
import {
  CMD, LOCK_MODE, MISSION_KIND, MISSION_KIND_LABEL, REWARD_KIND, REWARD_KIND_LABEL,
  SKILL_BOOKS, BOSS_PRESETS, SPECIES_NAME,
  localWallEpoch, buildPing, buildLock, buildMute, buildMission, buildMissionApprove,
  buildAnnounce, buildAirdrop, buildQuiz, buildBoss, buildSetClass,
  buildClassroomJson,
} from './protocol.js?v=11';
import { UsbClassroomGateway } from './usb-gateway.js';
import { ClassroomSimulator } from './simulator.js?v=11';
import { BossCinemaEngine } from './boss-cinema.js?v=9';
import {
  MISSION_KIND_META, MAX_TITLE_BYTES, MAX_DESC_BYTES,
  utf8ByteLength, formatRewardText, formatTargetText,
  makeDefaultCampDays, sanitizeMissionItem,
  loadMissionSchedule, saveMissionSchedule,
  exportMissionScheduleJson, importMissionScheduleJson,
} from './mission-store.js?v=11';

const $ = id => document.getElementById(id);
const cinema = new BossCinemaEngine();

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
  campDays: loadMissionSchedule(),
  selectedDayIdx: 0,
  sentMissionIds: new Set(),
  editingMission: null,
  mission: null,
  missionWinners: [],
  syncedBookMissions: new Map(),
  handRaises: new Map(),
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
      activeQuests: d.activeQuests || 0,
      doneQuests: d.doneQuests || 0,
    });
    renderRoster();
    cinema.syncStudents(state.students);
    renderActiveMissionBanner();
    renderSummary();
    refreshDropTargets();
  } else if (pkt.cmd === CMD.RSP_HAND_RAISE) {
    const key = `${mac}:${d.missionId}`;
    state.handRaises.set(key, {
      key,
      mac,
      missionId: d.missionId,
      slotIdx: d.slotIdx,
      trainerName: d.trainerName,
      petName: d.petName,
      missionTitle: d.missionTitle,
      at: Date.now(),
    });
    notify(`🙋 ${d.trainerName} 舉手請求老師認證「${d.missionTitle}」！`);
    renderHandRaises();
    renderSummary();
  } else if (pkt.cmd === CMD.RSP_MISSION_DONE) {
    // Auto-clear raised hand if completed via NFC BP-STAMP, Hub approve, or 4-digit PIN!
    const hKey = `${mac}:${d.missionId}`;
    if (state.handRaises.has(hKey)) {
      state.handRaises.delete(hKey);
      renderHandRaises();
    }
    const matchedMission = (state.mission && d.missionId === state.mission.missionId)
      ? state.mission
      : state.syncedBookMissions.get(d.missionId);
    if (matchedMission) {
      const winnerKey = `${mac}:${d.missionId}`;
      if (!state.missionWinners.some(w => `${w.mac}:${w.missionId || 0}` === winnerKey)) {
        state.missionWinners.push({
          mac,
          missionId: d.missionId,
          missionTitle: matchedMission.title || '',
          trainerName: d.trainerName,
          petName: d.petName,
          elapsedSec: d.elapsedSec,
        });
        notify(`🎉 ${d.trainerName} 完成任務「${matchedMission.title}」囉！（花費 ${d.elapsedSec} 秒）`);
        renderMissionLeaderboard();
        renderActiveMissionBanner();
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
      const st = state.students.get(mac);
      cinema.spawnStudentHit(mac, d.trainerName, st?.speciesId, d.damage, d.crit);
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
  const hp = $('navHandPill');
  if (hp) {
    if (state.handRaises.size > 0) {
      hp.style.display = 'inline-block';
      hp.textContent = `🙋 ${state.handRaises.size}`;
    } else {
      hp.style.display = 'none';
    }
  }
  const mp = $('navMissionPill');
  if (state.mission) {
    const bookCount = Math.max(1, state.syncedBookMissions.size);
    const totalExpected = count * bookCount;
    const done = bookCount > 1
      ? state.missionWinners.length
      : Math.max(
          state.missionWinners.filter(w => !w.missionId || w.missionId === state.mission.missionId).length,
          [...state.students.values()].filter(s => s.missionId === state.mission.missionId && s.missionDone).length
        );
    const pct = totalExpected ? Math.min(100, Math.round((done * 100) / totalExpected)) : 0;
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
  renderActiveMissionBanner();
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
    if (state.mission && state.mission.expireEpoch > 0) renderActiveMissionBanner();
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
    scr.className = 'watch-screen mode-boss-canvas';
    if (!$('watchBossCanvas')) {
      scr.innerHTML = '<canvas id="watchBossCanvas" class="watch-boss-canvas" width="232" height="232"></canvas>';
    }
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

  if (state.mission) {
    const m = state.mission;
    const meta = MISSION_KIND_META[m.kind] || MISSION_KIND_META[MISSION_KIND.CHECKIN];
    let timerText = '';
    if (m.expireEpoch > 0) {
      const rem = Math.max(0, m.expireEpoch - localWallEpoch());
      const mm = String(Math.floor(rem / 60)).padStart(2, '0');
      const ss = String(rem % 60).padStart(2, '0');
      timerText = rem > 0 ? `・剩 ${mm}:${ss}` : '・已截止';
    }
    scr.className = 'watch-screen mode-mission';
    scr.innerHTML = `
      <span class="watch-pill">${meta.icon} 今日任務${timerText}</span>
      <div class="watch-title" style="font-size:13.5px;color:#fde047">${escapeHtml(m.title)}</div>
      <div class="watch-sub">${escapeHtml(m.desc || formatTargetText(m.kind, m.target))}</div>
      <div style="margin-top:7px;font-size:10.5px;font-weight:800;padding:3px 9px;border-radius:999px;background:rgba(250,204,21,0.18);color:#fde68a">🎁 ${escapeHtml(formatRewardText(m.rewardKind, m.rewardAmount))}</div>
    `;
    return;
  }

  scr.className = 'watch-screen mode-home';
  scr.innerHTML = `
    <span class="watch-pill">${state.muted ? '自由活動・靜音' : '自由活動'}</span>
    <div style="font-size:12px;font-weight:800;opacity:0.75">${hhmm}</div>
    <div class="watch-big" style="font-size:21px;margin-top:4px">開心冒險中</div>
    <div class="watch-title">夥伴陪伴遊玩中</div>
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
        ${s.activeQuests > 0 ? `<span class="pill done">📖 任務書 ${s.doneQuests}/${s.activeQuests}</span>` : (s.missionDone ? '<span class="pill done">任務已完成</span>' : '')}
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

function renderHandRaises() {
  const card = $('handRaiseCard');
  const listEl = $('handRaiseList');
  const cntEl = $('handRaiseCount');
  const allBtn = $('btnApproveAllHands');
  if (!card || !listEl) return;
  const items = [...state.handRaises.values()].sort((a, b) => a.at - b.at);
  card.classList.toggle('is-empty', items.length === 0);
  cntEl.textContent = items.length ? `${items.length} 人舉手等待認證！` : '0 人等待';
  allBtn.style.display = items.length ? 'inline-flex' : 'none';
  if (!items.length) {
    listEl.innerHTML = `<div class="hand-empty-hint">當小朋友完成「👩‍🏫 老師確認」類型的任務並按下圓屏「🙋 舉手請確認」，名單會立刻跳出來！也可以用老師 NFC 蓋章卡（<code>BP-STAMP</code>）或助教 4 碼密語現場過關。</div>`;
    return;
  }
  listEl.innerHTML = items.map(h => `
    <div class="hand-row">
      <div class="avatar">${escapeHtml((h.trainerName || '小').slice(0, 1))}</div>
      <div class="hand-row-info">
        <div class="hand-row-name">${escapeHtml(h.trainerName)} <span class="student-sub">（${escapeHtml(h.petName)}）</span></div>
        <div class="hand-row-quest">🏅 ${escapeHtml(h.missionTitle)}</div>
      </div>
      <div class="btn-row" style="gap:6px;flex-wrap:nowrap">
        <button type="button" class="btn-green btn-sm" data-hand-act="approve" data-hand-key="${escapeHtml(h.key)}">✓ 通過發獎</button>
        <button type="button" class="btn-soft btn-sm" data-hand-act="reject" data-hand-key="${escapeHtml(h.key)}">↩ 退回</button>
      </div>
    </div>
  `).join('');
}

function renderMissionLeaderboard() {
  const ul = $('missionLeaderboard');
  $('missionRankCount').textContent = `${state.missionWinners.length} 人完成`;
  const medals = ['🥇', '🥈', '🥉'];
  if (!state.missionWinners.length) {
    ul.innerHTML = '<li class="empty-state">派發任務後，完成的小朋友會自動出現在這裡！</li>';
  } else {
    ul.innerHTML = state.missionWinners.map((w, i) => `
      <li class="rank-row">
        <div style="display:flex;align-items:center;gap:10px">
          <span class="rank-badge">${medals[i] || (i + 1)}</span>
          <strong>${escapeHtml(w.trainerName)}</strong>
          <span class="student-sub">${escapeHtml(w.petName)}${w.missionTitle ? ` ・ ${escapeHtml(w.missionTitle)}` : ''}</span>
        </div>
        <span class="pill done">${w.elapsedSec} 秒完成</span>
      </li>
    `).join('');
  }
  const projRank = $('projMissionRankList');
  if (projRank) {
    projRank.innerHTML = state.missionWinners.length
      ? state.missionWinners.slice(0, 8).map((w, i) => `
        <li><span>${medals[i] || `#${i + 1}`} ${escapeHtml(w.trainerName)}</span><span style="color:#6ee7b7">${w.elapsedSec} 秒</span></li>
      `).join('')
      : '<li><span>等待第一位完賽訓練家…</span><span>--</span></li>';
  }
}

function renderActiveMissionBanner() {
  const card = $('activeMissionCard');
  if (!card) return;
  const m = state.mission;
  const total = state.students.size;
  if (!m) {
    card.className = 'active-mission-card is-idle';
    $('amStatusBadge').textContent = '尚未派發任務';
    $('amTimerBadge').style.display = 'none';
    $('amRewardBadge').style.display = 'none';
    $('amTitle').textContent = '從下方挑一張每日任務卡片，按「派給全班」即可開始！';
    $('amDesc').textContent = '每一天的名稱、每一項任務標題、說明、類型、目標次數、限時與獎勵通通都可以修改並自動保存。';
    $('btnResendMission').style.display = 'none';
    $('btnClearMission').style.display = 'none';
    $('amProgressWrap').style.display = 'none';

    if ($('projMissionTitle')) {
      $('projMissionBadge').textContent = '準備發佈班級任務';
      $('projMissionTitle').textContent = '尚未派發任務';
      $('projMissionDesc').textContent = '老師從每日任務課表選一項派給全班，這裡就會即時同步進度！';
      $('projMissionReward').textContent = '🎁 完成任務自動領獎';
      $('projMissionFill').style.width = '0%';
      $('projMissionPct').textContent = '已完成 0 / 0 人 (0%)';
    }
    return;
  }

  const meta = MISSION_KIND_META[m.kind] || MISSION_KIND_META[MISSION_KIND.CHECKIN];
  const rewardStr = formatRewardText(m.rewardKind, m.rewardAmount);
  const matchingWinners = state.missionWinners.filter(w => !w.missionId || w.missionId === m.missionId);
  const doneSet = new Set(matchingWinners.map(w => w.mac));
  for (const s of state.students.values()) {
    if (s.missionId === m.missionId && s.missionDone) doneSet.add(s.mac);
  }
  const done = Math.max(matchingWinners.length, doneSet.size);
  const pct = total ? Math.min(100, Math.round((done * 100) / total)) : 0;

  card.className = 'active-mission-card';
  $('amStatusBadge').textContent = `${meta.icon} 進行中・${formatTargetText(m.kind, m.target)}`;
  const tBadge = $('amTimerBadge');
  let timerProjSuffix = '';
  if (m.expireEpoch > 0) {
    const rem = Math.max(0, m.expireEpoch - localWallEpoch());
    const mm = String(Math.floor(rem / 60)).padStart(2, '0');
    const ss = String(rem % 60).padStart(2, '0');
    tBadge.style.display = 'inline-flex';
    tBadge.textContent = rem > 0 ? `⏱️ 剩餘 ${mm}:${ss}` : '⏱️ 限時已截止';
    timerProjSuffix = rem > 0 ? ` ｜ ⏱️ 剩餘 ${mm}:${ss}` : ' ｜ ⏱️ 限時已截止';
  } else {
    tBadge.style.display = 'none';
  }
  $('amRewardBadge').style.display = 'inline-flex';
  $('amRewardBadge').textContent = `🎁 ${rewardStr}`;
  $('amTitle').textContent = m.title;
  $('amDesc').textContent = m.desc || meta.hint;
  $('btnResendMission').style.display = 'inline-flex';
  $('btnClearMission').style.display = 'inline-flex';
  $('amProgressWrap').style.display = 'block';
  $('amProgressLabel').textContent = total ? `已完成 ${done} / ${total} 位小朋友` : `已完成 ${done} 人（點名後可看全班比例）`;
  $('amProgressPct').textContent = `${pct}%`;
  $('amProgressFill').style.width = `${pct}%`;

  const students = [...state.students.values()].sort((a, b) => a.trainerName.localeCompare(b.trainerName, 'zh-Hant'));
  const winnerMap = new Map(state.missionWinners.map(w => [w.mac, w]));
  $('missionStudentChips').innerHTML = students.map(s => {
    const isDone = doneSet.has(s.mac);
    if (isDone) {
      const w = winnerMap.get(s.mac);
      return `<span class="am-chip done">✓ ${escapeHtml(s.trainerName)}${w ? ` ${w.elapsedSec}秒` : ''}</span>`;
    }
    const prog = s.missionId === m.missionId && s.missionProgress > 0 ? ` ${s.missionProgress}/${s.missionTarget || m.target}` : '';
    return `<span class="am-chip${prog ? ' wip' : ''}">${escapeHtml(s.trainerName)}${prog}</span>`;
  }).join('');

  if ($('projMissionTitle')) {
    $('projMissionBadge').textContent = `${meta.icon} ${formatTargetText(m.kind, m.target)}${timerProjSuffix}`;
    $('projMissionTitle').textContent = m.title;
    $('projMissionDesc').textContent = m.desc || meta.hint;
    $('projMissionReward').textContent = `🎁 完成獎勵：${rewardStr}`;
    $('projMissionFill').style.width = `${pct}%`;
    $('projMissionPct').textContent = `已完成 ${done} / ${total || done} 人 (${pct}%)`;
  }
}

function persistCampDays(msg = '') {
  saveMissionSchedule(state.campDays);
  const hhmm = new Date().toTimeString().slice(0, 5);
  const hint = $('missionSaveHint');
  if (hint) hint.textContent = `✓ 已自動儲存 (${hhmm})`;
  if (msg) notify(msg);
}

function renderDayTabs() {
  if (state.selectedDayIdx >= state.campDays.length) {
    state.selectedDayIdx = Math.max(0, state.campDays.length - 1);
  }
  $('dayTabBar').innerHTML = state.campDays.map((d, i) => `
    <button type="button" class="day-tab${i === state.selectedDayIdx ? ' active' : ''}" data-day-idx="${i}">
      <div class="day-tab-top">
        <span>${escapeHtml(d.label)}</span>
        <span class="day-tab-cnt">${d.missions.length}</span>
      </div>
      <div class="day-tab-sub">${escapeHtml(d.theme || '點「改這天名稱」編輯')}</div>
    </button>
  `).join('');

  const curDay = state.campDays[state.selectedDayIdx];
  $('dayMetaLabel').textContent = curDay.label;
  $('dayMetaTheme').textContent = curDay.theme || '（尚未填寫主題）';
  $('dayMetaCount').textContent = `共 ${curDay.missions.length} 項任務`;
  $('btnDeleteDay').style.display = state.campDays.length > 1 ? 'inline-flex' : 'none';
  $('dayMetaView').style.display = 'flex';
  $('dayMetaEdit').style.display = 'none';
}

function renderMissionCards() {
  const day = state.campDays[state.selectedDayIdx];
  const container = $('missionMenu');
  if (!day || !day.missions.length) {
    container.innerHTML = `
      <div class="empty-state">
        這一天還沒有任務喔！
        <div style="margin-top:10px"><button type="button" class="btn-blue btn-sm" data-empty-add="1">＋ 新增「${escapeHtml(day?.label || '今日')}」第一個任務</button></div>
      </div>`;
    return;
  }
  const activeSourceId = state.mission?.sourceId || '';
  container.innerHTML = day.missions.map((m, idx) => {
    const meta = MISSION_KIND_META[m.kind] || MISSION_KIND_META[MISSION_KIND.CHECKIN];
    const isRunning = activeSourceId && activeSourceId === m.id;
    const isSent = state.sentMissionIds.has(m.id);
    const rewardText = formatRewardText(m.rewardKind, m.rewardAmount);
    const targetText = formatTargetText(m.kind, m.target);
    return `
      <div class="mission-item${isRunning ? ' is-running' : ''}" style="--mk-color:${meta.color};--mk-soft:${meta.soft}">
        <div>
          <div class="mission-top-row">
            <div class="mission-tags-left">
              <span class="mission-kind-pill">${meta.icon} ${meta.label}</span>
              <span class="mission-tag">${escapeHtml(m.slot)}</span>
              ${m.durationMin > 0 ? `<span class="mission-tag">⏱️ ${m.durationMin} 分</span>` : ''}
            </div>
            ${isRunning ? '<span class="mission-state-pill live">● 進行中</span>' : (isSent ? '<span class="mission-state-pill">✓ 已派過</span>' : '')}
          </div>
          <div class="mission-title">${escapeHtml(m.title)}</div>
          <div class="mission-desc">${escapeHtml(m.desc || meta.hint)}</div>
          <div class="mission-specs">
            <span class="spec-chip">🎯 ${escapeHtml(targetText)}</span>
            <span class="reward-chip">🎁 ${escapeHtml(rewardText)}</span>
            ${m.kind === MISSION_KIND.TEACHER_VERIFY ? `<span class="spec-chip">🔑 密語 ${m.pinCode || 2468}</span>` : ''}
          </div>
        </div>
        <div class="mission-foot">
          <div class="mission-mini-tools">
            <button type="button" class="mini-icon-btn" data-m-act="edit" data-m-idx="${idx}">✏️ 修改</button>
            <button type="button" class="mini-icon-btn" data-m-act="up" data-m-idx="${idx}" title="往前移" ${idx === 0 ? 'disabled style="opacity:0.35;cursor:default"' : ''}>↑</button>
            <button type="button" class="mini-icon-btn" data-m-act="down" data-m-idx="${idx}" title="往後移" ${idx === day.missions.length - 1 ? 'disabled style="opacity:0.35;cursor:default"' : ''}>↓</button>
            <button type="button" class="mini-icon-btn" data-m-act="dup" data-m-idx="${idx}" title="複製這張任務">📋</button>
            <button type="button" class="mini-icon-btn danger" data-m-act="del" data-m-idx="${idx}" title="刪除這張任務">🗑️</button>
          </div>
          <button type="button" class="${isRunning ? 'btn-green' : 'btn-blue'} btn-sm" data-m-act="send" data-m-idx="${idx}">
            ${isRunning ? '📡 補發一次' : '🚀 派給全班'}
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function renderMissionPlanner() {
  renderDayTabs();
  renderMissionCards();
  renderActiveMissionBanner();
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
  cinema.setBoss(preset.species, b.active ? b.curHp : preset.hp, b.active ? b.maxHp : preset.hp, b.active ? b.phase : 1, b.active ? b.bossId : 0);
  const overlay = $('projectorOverlay');
  if (overlay && state.projectorView === 'boss') {
    overlay.style.background = preset.arenaBg;
    overlay.style.setProperty('--boss-accent', preset.accent);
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

// Live Hi-Bit 16-Bit Pixel Cinema Projector + 1.75" Round Watch Loop (2.5s Move Pacing)
function triggerProjectorUltimate() {
  const preset = BOSS_PRESETS[state.boss.selectedIdx] || BOSS_PRESETS[0];
  cinema.triggerUltimate();
  const callout = $('projBossCallout');
  if (callout) {
    callout.style.display = 'inline-block';
    callout.textContent = `⚡ ${preset.name} 發動專屬大絕招「${preset.signatureMove}」！全班搖晃掌機防禦！`;
  }
}

function tickCinema(now) {
  const overlay = $('projectorOverlay');
  const projOpen = !!(overlay && overlay.classList.contains('open') && state.projectorView === 'boss');
  const watchBoss = !!(state.boss.active && !state.locked);
  if (projOpen || watchBoss) {
    cinema.update(now);
    if (projOpen) cinema.renderProjector($('projVfxCanvas'));
    if (watchBoss) {
      const wc = $('watchBossCanvas');
      if (wc) cinema.renderWatchPreview(wc);
    }
  }
  requestAnimationFrame(tickCinema);
}
requestAnimationFrame(tickCinema);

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
  $('projMissionView').style.display = view === 'mission' ? 'grid' : 'none';
  $('btnProjNextBeh').style.display = view === 'boss' ? 'inline-flex' : 'none';
  $('btnProjUlt').style.display = view === 'boss' ? 'inline-flex' : 'none';
  $('projTitle').textContent = view === 'boss' ? '全班世界 BOSS 討伐戰'
    : view === 'mission' ? '全班每日任務即時排行榜'
    : '課堂即時搶答結果';
  if (view !== 'boss') {
    $('projectorOverlay').style.background = 'radial-gradient(circle at 35% 25%, #1e3a8a 0%, #0b1024 68%, #060914 100%)';
  }
  $('projectorOverlay').classList.add('open');
  renderBossPanel();
  renderQuizBars();
  renderActiveMissionBanner();
  renderMissionLeaderboard();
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

async function sendMissionObj({ id = '', title, desc, kind, target, rewardKind, rewardAmount, durationMin = 0, pinCode = 0 }) {
  const expireEpoch = durationMin > 0 ? (localWallEpoch() + Math.round(durationMin) * 60) : 0;
  const m = {
    missionId: Math.floor(Date.now() / 1000) & 0x7fffffff,
    sourceId: id,
    title, desc, kind, target, rewardKind, rewardAmount, expireEpoch, durationMin, pinCode,
    slotIdx: 0, dayNum: state.selectedDayIdx + 1, clearOthers: false,
  };
  state.mission = m;
  state.missionWinners = [];
  state.syncedBookMissions.set(m.missionId, m);
  const pkt = buildMission({ classId: state.classId, seq: nextSeq(), ...m });
  if (await dispatchDownlink(pkt, { repeat: 3 })) {
    if (id) state.sentMissionIds.add(id);
    notify(`🚀 已派發任務「${m.title}」給全班！${durationMin > 0 ? `（限時 ${durationMin} 分鐘）` : ''}`);
    renderMissionLeaderboard();
    renderMissionPlanner();
    renderSummary();
  }
}

async function syncDayToQuestBook() {
  const day = state.campDays[state.selectedDayIdx];
  if (!day || !day.missions.length) {
    notify('這一天還沒有任務可以同步喔！');
    return;
  }
  const slice = day.missions.slice(0, 6);
  const baseId = Math.floor(Date.now() / 1000) & 0x7fffff00;
  const dayNum = state.selectedDayIdx + 1;
  state.missionWinners = [];
  state.syncedBookMissions.clear();
  state.handRaises.clear();
  renderHandRaises();

  let firstMission = null;
  for (let i = 0; i < slice.length; i++) {
    const src = slice[i];
    const expireEpoch = src.durationMin > 0 ? (localWallEpoch() + Math.round(src.durationMin) * 60) : 0;
    const m = {
      missionId: baseId + i + 1,
      sourceId: src.id,
      title: src.title,
      desc: src.desc,
      kind: src.kind,
      target: src.target,
      rewardKind: src.rewardKind,
      rewardAmount: src.rewardAmount,
      expireEpoch,
      durationMin: src.durationMin || 0,
      pinCode: src.pinCode || 2468,
      slotIdx: i,
      dayNum,
      clearOthers: i === 0,
    };
    if (!firstMission) firstMission = m;
    state.syncedBookMissions.set(m.missionId, m);
    const pkt = buildMission({ classId: state.classId, seq: nextSeq(), ...m });
    const ok = await dispatchDownlink(pkt, { repeat: 2 });
    if (!ok) return;
    if (src.id) state.sentMissionIds.add(src.id);
    if (i + 1 < slice.length) await new Promise(r => setTimeout(r, 90));
  }
  state.mission = firstMission;
  notify(`📖 已把「${day.label}」共 ${slice.length} 項任務同步到全班冒險任務書！`);
  renderMissionLeaderboard();
  renderMissionPlanner();
  renderSummary();
}

async function handleHandDecision(key, approve) {
  const h = state.handRaises.get(key);
  if (!h) return;
  const pkt = buildMissionApprove({
    classId: state.classId,
    seq: nextSeq(),
    targetMac: h.mac,
    missionId: h.missionId,
    approve,
    method: 1,
    note: approve ? '老師核准過關！' : '請再確認一下作品後再舉手喔！',
  });
  if (await dispatchDownlink(pkt, { repeat: 3 })) {
    state.handRaises.delete(key);
    notify(approve ? `✓ 已核准 ${h.trainerName}「${h.missionTitle}」，自動發放獎勵！` : `↩ 已退回 ${h.trainerName} 的舉手申請並傳送提醒。`);
    renderHandRaises();
    renderSummary();
  }
}

async function approveAllHands() {
  const items = [...state.handRaises.values()];
  if (!items.length) return;
  const uniqueMids = [...new Set(items.map(x => x.missionId))];
  for (const mid of uniqueMids) {
    const pkt = buildMissionApprove({
      classId: state.classId,
      seq: nextSeq(),
      targetMac: null,
      missionId: mid,
      approve: true,
      method: 1,
    });
    await dispatchDownlink(pkt, { repeat: 3 });
  }
  const n = items.length;
  state.handRaises.clear();
  notify(`✓ 已一鍵核准全班 ${n} 位舉手小朋友過關並自動發獎！`);
  renderHandRaises();
  renderSummary();
}

async function resendActiveMission() {
  if (!state.mission) return;
  const pkt = buildMission({ classId: state.classId, seq: nextSeq(), ...state.mission });
  if (await dispatchDownlink(pkt, { repeat: 2 })) {
    notify(`📡 已再補發一次「${state.mission.title}」給剛開機或漏收的同學！`);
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
  $('edRewardBook').innerHTML = bookOpts;
  $('dropBook').innerHTML = bookOpts;
  const toggleBook = (kEl, aEl, bEl) => {
    const isBook = Number(kEl.value) === REWARD_KIND.BOOK;
    bEl.style.display = isBook ? 'block' : 'none';
    aEl.style.display = isBook ? 'none' : 'block';
  };
  $('dropKind').addEventListener('change', () => toggleBook($('dropKind'), $('dropAmount'), $('dropBook')));

  // ---- Editable Multi-Day Mission Planner & Editor Modal ----
  const KIND_ORDER = [
    MISSION_KIND.CHECKIN, MISSION_KIND.STEPS, MISSION_KIND.FEED,
    MISSION_KIND.BATH, MISSION_KIND.BATTLE, MISSION_KIND.NFC,
    MISSION_KIND.TEACHER_VERIFY,
  ];
  const REWARD_OPTIONS = [
    { kind: REWARD_KIND.ENERGY, icon: '⚡', label: '探索能量' },
    { kind: REWARD_KIND.BOOK, icon: '📘', label: '技能書秘笈' },
    { kind: REWARD_KIND.EGG, icon: '🥚', label: '神秘蛋盲盒' },
    { kind: REWARD_KIND.FULLHEAL, icon: '💚', label: '體力心情全滿' },
  ];

  const syncEditorPreview = () => {
    const ed = state.editingMission;
    if (!ed) return;
    const title = $('edTitle').value;
    const desc = $('edDesc').value;
    const tb = utf8ByteLength(title);
    const db = utf8ByteLength(desc);
    const tbEl = $('edTitleBytes');
    tbEl.textContent = `${tb} / ${MAX_TITLE_BYTES} bytes`;
    tbEl.classList.toggle('warn', tb > MAX_TITLE_BYTES);
    const dbEl = $('edDescBytes');
    dbEl.textContent = `${db} / ${MAX_DESC_BYTES} bytes`;
    dbEl.classList.toggle('warn', db > MAX_DESC_BYTES);

    const kind = ed.draft.kind;
    const target = Math.max(1, Number($('edTarget').value) || 1);
    const durationMin = Math.max(0, Number($('edDuration').value) || 0);
    const rk = ed.draft.rewardKind;
    const rAmt = rk === REWARD_KIND.BOOK ? Number($('edRewardBook').value) : Number($('edRewardAmount').value);
    const meta = MISSION_KIND_META[kind] || MISSION_KIND_META[MISSION_KIND.CHECKIN];
    $('edWatchPreview').innerHTML = `
      <span class="watch-pill">${meta.icon} 今日任務${durationMin > 0 ? `・${durationMin}分` : ''}</span>
      <div class="watch-title" style="font-size:12.5px;color:#fde047">${escapeHtml(title.trim() || '請輸入任務名稱')}</div>
      <div class="watch-sub">${escapeHtml(desc.trim() || formatTargetText(kind, target))}</div>
      <div style="margin-top:6px;font-size:10px;font-weight:800;padding:2px 8px;border-radius:999px;background:rgba(250,204,21,0.18);color:#fde68a">🎁 ${escapeHtml(formatRewardText(rk, rAmt))}</div>
    `;
  };

  const renderEditorPickers = () => {
    const ed = state.editingMission;
    if (!ed) return;
    const kind = ed.draft.kind;
    const meta = MISSION_KIND_META[kind] || MISSION_KIND_META[MISSION_KIND.CHECKIN];

    $('edKindPicker').innerHTML = KIND_ORDER.map(k => {
      const km = MISSION_KIND_META[k];
      return `<button type="button" class="pick-pill${k === kind ? ' selected' : ''}" data-pick-kind="${k}">${km.icon} ${km.label}</button>`;
    }).join('');
    $('edKindHint').textContent = meta.hint;
    const pinWrap = $('edPinWrap');
    if (pinWrap) pinWrap.style.display = kind === MISSION_KIND.TEACHER_VERIFY ? 'flex' : 'none';
    $('edTargetLabel').textContent = `目標數量（單位：${meta.unit}）`;
    const quickTargets = kind === MISSION_KIND.STEPS ? [100, 150, 250, 400, 600]
      : (kind === MISSION_KIND.CHECKIN || kind === MISSION_KIND.TEACHER_VERIFY) ? [1]
      : [1, 2, 3, 5];
    $('edTargetQuick').innerHTML = quickTargets.map(n =>
      `<button type="button" class="qchip" data-qtarget="${n}">${n} ${meta.unit}</button>`
    ).join('');

    const rk = ed.draft.rewardKind;
    $('edRewardPicker').innerHTML = REWARD_OPTIONS.map(r =>
      `<button type="button" class="pick-pill${r.kind === rk ? ' selected' : ''}" data-pick-reward="${r.kind}">${r.icon} ${r.label}</button>`
    ).join('');

    const amtEl = $('edRewardAmount');
    const bookEl = $('edRewardBook');
    const quickEl = $('edRewardQuick');
    const noteEl = $('edRewardNote');
    if (rk === REWARD_KIND.BOOK) {
      $('edRewardDetailLabel').textContent = '選擇要贈送的技能書秘笈（TM01 ~ TM24）';
      amtEl.style.display = 'none';
      bookEl.style.display = 'block';
      quickEl.innerHTML = '';
      noteEl.style.display = 'none';
    } else if (rk === REWARD_KIND.FULLHEAL) {
      $('edRewardDetailLabel').textContent = '自動補滿狀態';
      amtEl.style.display = 'none';
      bookEl.style.display = 'none';
      quickEl.innerHTML = '';
      noteEl.style.display = 'block';
    } else if (rk === REWARD_KIND.EGG) {
      $('edRewardDetailLabel').textContent = '神秘蛋盲盒數量（1 ~ 20 顆）';
      amtEl.style.display = 'block';
      amtEl.min = '1'; amtEl.max = '20';
      bookEl.style.display = 'none';
      noteEl.style.display = 'none';
      quickEl.innerHTML = [1, 2, 3, 5].map(n => `<button type="button" class="qchip" data-qreward="${n}">${n} 顆</button>`).join('');
    } else {
      $('edRewardDetailLabel').textContent = '探索能量數量（5 ~ 500）';
      amtEl.style.display = 'block';
      amtEl.min = '5'; amtEl.max = '500';
      bookEl.style.display = 'none';
      noteEl.style.display = 'none';
      quickEl.innerHTML = [30, 50, 80, 100, 150].map(n => `<button type="button" class="qchip" data-qreward="${n}">+${n}</button>`).join('');
    }
    syncEditorPreview();
  };

  const closeMissionEditor = () => {
    state.editingMission = null;
    $('missionEditorModal').classList.remove('open');
  };

  const openMissionEditor = ({ dayIdx = state.selectedDayIdx, missionIdx = -1, isNew = false }) => {
    const day = state.campDays[dayIdx] || state.campDays[0];
    const base = (!isNew && day.missions[missionIdx])
      ? { ...day.missions[missionIdx] }
      : {
          id: `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          slot: `${day.label} 自訂任務`,
          title: '教室尋寶大挑戰',
          desc: '完成任務就能領大獎！',
          kind: MISSION_KIND.CHECKIN,
          target: 1,
          rewardKind: REWARD_KIND.ENERGY,
          rewardAmount: 50,
          durationMin: 0,
        };
    state.editingMission = { dayIdx, missionIdx, isNew, draft: base };

    $('missionEditorHeading').textContent = isNew ? '＋ 新增每日任務' : `✏️ 編輯「${base.title}」`;
    $('edDayIdx').innerHTML = state.campDays.map((d, i) =>
      `<option value="${i}">${escapeHtml(d.label)}${d.theme ? `・${escapeHtml(d.theme)}` : ''}</option>`
    ).join('');
    $('edDayIdx').value = String(dayIdx);
    $('edSlot').value = base.slot;
    $('edTitle').value = base.title;
    $('edDesc').value = base.desc;
    $('edTarget').value = String(base.target);
    $('edDuration').value = String(base.durationMin || 0);
    if ($('edPinCode')) $('edPinCode').value = String(base.pinCode || 2468).padStart(4, '0');
    if (base.rewardKind === REWARD_KIND.BOOK) {
      $('edRewardBook').value = String(base.rewardAmount || 0);
      $('edRewardAmount').value = '50';
    } else {
      $('edRewardAmount').value = String(base.rewardAmount || 50);
    }
    $('btnDeleteInModal').style.display = isNew ? 'none' : 'inline-flex';
    renderEditorPickers();
    $('missionEditorModal').classList.add('open');
    $('edTitle').focus();
  };

  const saveMissionFromEditor = async ({ andSend = false } = {}) => {
    const ed = state.editingMission;
    if (!ed) return;
    const targetDayIdx = Math.max(0, Math.min(state.campDays.length - 1, Number($('edDayIdx').value) || 0));
    const rk = ed.draft.rewardKind;
    const clean = sanitizeMissionItem({
      id: ed.draft.id,
      slot: $('edSlot').value,
      title: $('edTitle').value,
      desc: $('edDesc').value,
      kind: ed.draft.kind,
      target: $('edTarget').value,
      durationMin: $('edDuration').value,
      rewardKind: rk,
      rewardAmount: rk === REWARD_KIND.BOOK ? $('edRewardBook').value : $('edRewardAmount').value,
      pinCode: $('edPinCode') ? Number($('edPinCode').value.replace(/\D/g, '')) || 2468 : 2468,
    }, ed.draft.id);

    if (ed.isNew) {
      state.campDays[targetDayIdx].missions.push(clean);
    } else if (targetDayIdx === ed.dayIdx) {
      state.campDays[ed.dayIdx].missions[ed.missionIdx] = clean;
    } else {
      state.campDays[ed.dayIdx].missions.splice(ed.missionIdx, 1);
      state.campDays[targetDayIdx].missions.push(clean);
    }
    state.selectedDayIdx = targetDayIdx;
    persistCampDays(ed.isNew ? `已新增任務「${clean.title}」到 ${state.campDays[targetDayIdx].label}！` : `已更新任務「${clean.title}」！`);
    closeMissionEditor();
    renderMissionPlanner();
    if (andSend) await sendMissionObj(clean);
  };

  // Day tab & Day metadata editing events
  $('dayTabBar').addEventListener('click', e => {
    const btn = e.target.closest('[data-day-idx]');
    if (!btn) return;
    state.selectedDayIdx = Number(btn.dataset.dayIdx);
    renderMissionPlanner();
  });
  $('btnAddDay').addEventListener('click', () => {
    const n = state.campDays.length + 1;
    if (n > 14) { alert('最多可建立 14 天營隊課表喔！'); return; }
    state.campDays.push({
      id: `day-${Date.now().toString(36)}`,
      label: `Day ${n}`,
      theme: `第 ${n} 天自訂課程`,
      missions: [],
    });
    state.selectedDayIdx = state.campDays.length - 1;
    persistCampDays(`已新增「Day ${n}」課表分頁！`);
    renderMissionPlanner();
  });
  $('btnEditDayMeta').addEventListener('click', () => {
    const d = state.campDays[state.selectedDayIdx];
    $('editDayLabel').value = d.label;
    $('editDayTheme').value = d.theme;
    $('dayMetaView').style.display = 'none';
    $('dayMetaEdit').style.display = 'grid';
    $('editDayLabel').focus();
  });
  $('btnCancelDayMeta').addEventListener('click', () => {
    $('dayMetaView').style.display = 'flex';
    $('dayMetaEdit').style.display = 'none';
  });
  $('btnSaveDayMeta').addEventListener('click', () => {
    const d = state.campDays[state.selectedDayIdx];
    d.label = $('editDayLabel').value.trim().slice(0, 14) || d.label;
    d.theme = $('editDayTheme').value.trim().slice(0, 28);
    persistCampDays(`已更新「${d.label}」名稱與主題！`);
    renderMissionPlanner();
  });
  $('btnDeleteDay').addEventListener('click', () => {
    if (state.campDays.length <= 1) return;
    const d = state.campDays[state.selectedDayIdx];
    if (!confirm(`確定要刪除「${d.label}」以及這天底下的 ${d.missions.length} 項任務嗎？`)) return;
    state.campDays.splice(state.selectedDayIdx, 1);
    state.selectedDayIdx = Math.max(0, state.selectedDayIdx - 1);
    persistCampDays(`已刪除「${d.label}」。`);
    renderMissionPlanner();
  });

  // Mission cards click delegation (Send / Edit / Reorder / Duplicate / Delete)
  $('missionMenu').addEventListener('click', async e => {
    if (e.target.closest('[data-empty-add]')) {
      openMissionEditor({ dayIdx: state.selectedDayIdx, isNew: true });
      return;
    }
    const btn = e.target.closest('[data-m-act]');
    if (!btn) return;
    const day = state.campDays[state.selectedDayIdx];
    const idx = Number(btn.dataset.mIdx);
    const m = day?.missions[idx];
    if (!m) return;
    const act = btn.dataset.mAct;
    if (act === 'send') {
      if (state.mission && state.mission.sourceId === m.id) await resendActiveMission();
      else await sendMissionObj(m);
    } else if (act === 'edit') {
      openMissionEditor({ dayIdx: state.selectedDayIdx, missionIdx: idx, isNew: false });
    } else if (act === 'up' && idx > 0) {
      [day.missions[idx - 1], day.missions[idx]] = [day.missions[idx], day.missions[idx - 1]];
      persistCampDays();
      renderMissionCards();
    } else if (act === 'down' && idx < day.missions.length - 1) {
      [day.missions[idx + 1], day.missions[idx]] = [day.missions[idx], day.missions[idx + 1]];
      persistCampDays();
      renderMissionCards();
    } else if (act === 'dup') {
      const copy = {
        ...m,
        id: `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        slot: m.slot,
      };
      day.missions.splice(idx + 1, 0, copy);
      persistCampDays(`已複製任務「${m.title}」，點「✏️ 修改」即可微調！`);
      renderMissionPlanner();
    } else if (act === 'del') {
      if (!confirm(`確定要刪除任務「${m.title}」嗎？`)) return;
      day.missions.splice(idx, 1);
      persistCampDays(`已刪除任務「${m.title}」。`);
      renderMissionPlanner();
    }
  });

  // Top planner actions: Sync Day Book / Hand Approvals / Add / Export / Import / Reset / Active controls
  $('btnSyncDayBook').addEventListener('click', syncDayToQuestBook);
  $('btnApproveAllHands').addEventListener('click', approveAllHands);
  $('handRaiseList').addEventListener('click', e => {
    const btn = e.target.closest('[data-hand-act]');
    if (!btn) return;
    handleHandDecision(btn.dataset.handKey, btn.dataset.handAct === 'approve');
  });
  $('btnAddMission').addEventListener('click', () => openMissionEditor({ dayIdx: state.selectedDayIdx, isNew: true }));
  $('btnExportMissions').addEventListener('click', () => {
    const blob = new Blob([exportMissionScheduleJson(state.campDays)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'blockpoke-camp-missions.json';
    a.click();
    URL.revokeObjectURL(a.href);
    notify('已匯出每日任務課表（blockpoke-camp-missions.json）！');
  });
  $('btnImportMissions').addEventListener('click', () => $('missionImportFile').click());
  $('missionImportFile').addEventListener('change', async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      state.campDays = importMissionScheduleJson(text);
      state.selectedDayIdx = 0;
      persistCampDays(`已成功匯入「${file.name}」（共 ${state.campDays.length} 天課表）！`);
      renderMissionPlanner();
    } catch (err) {
      alert(`匯入失敗：${err.message || err}`);
    }
  });
  $('btnResetMissions').addEventListener('click', () => {
    if (!confirm('確定要還原成出廠預設的 5 天營隊任務課表嗎？\n（建議先按「匯出課表」備份您修改過的內容）')) return;
    state.campDays = makeDefaultCampDays();
    state.selectedDayIdx = 0;
    persistCampDays('已還原為預設 5 天營隊任務課表。');
    renderMissionPlanner();
  });
  $('btnResendMission').addEventListener('click', resendActiveMission);
  $('btnMissionProjector').addEventListener('click', () => openProjector('mission'));
  $('btnClearMission').addEventListener('click', async () => {
    state.mission = null;
    state.missionWinners = [];
    await dispatchDownlink(buildMission({ classId: state.classId, seq: nextSeq(), missionId: 0 }), { repeat: 2 });
    notify('已結束目前的班級任務。');
    renderMissionLeaderboard();
    renderMissionPlanner();
    renderSummary();
  });

  // Mission Editor Modal events
  $('edKindPicker').addEventListener('click', e => {
    const btn = e.target.closest('[data-pick-kind]');
    if (!btn || !state.editingMission) return;
    const nextKind = Number(btn.dataset.pickKind);
    const prevKind = state.editingMission.draft.kind;
    state.editingMission.draft.kind = nextKind;
    if (prevKind !== nextKind) {
      const meta = MISSION_KIND_META[nextKind];
      if (meta) $('edTarget').value = String(meta.defaultTarget);
    }
    renderEditorPickers();
  });
  $('edRewardPicker').addEventListener('click', e => {
    const btn = e.target.closest('[data-pick-reward]');
    if (!btn || !state.editingMission) return;
    const nextRk = Number(btn.dataset.pickReward);
    state.editingMission.draft.rewardKind = nextRk;
    if (nextRk === REWARD_KIND.EGG && Number($('edRewardAmount').value) > 20) $('edRewardAmount').value = '2';
    if (nextRk === REWARD_KIND.ENERGY && Number($('edRewardAmount').value) < 10) $('edRewardAmount').value = '50';
    renderEditorPickers();
  });
  $('edTargetQuick').addEventListener('click', e => {
    const btn = e.target.closest('[data-qtarget]');
    if (!btn) return;
    $('edTarget').value = btn.dataset.qtarget;
    syncEditorPreview();
  });
  $('edDurationQuick').addEventListener('click', e => {
    const btn = e.target.closest('[data-dur]');
    if (!btn) return;
    $('edDuration').value = btn.dataset.dur;
    syncEditorPreview();
  });
  $('edRewardQuick').addEventListener('click', e => {
    const btn = e.target.closest('[data-qreward]');
    if (!btn) return;
    $('edRewardAmount').value = btn.dataset.qreward;
    syncEditorPreview();
  });
  ['edTitle', 'edDesc', 'edTarget', 'edDuration', 'edRewardAmount', 'edRewardBook'].forEach(id => {
    $(id).addEventListener('input', syncEditorPreview);
    $(id).addEventListener('change', syncEditorPreview);
  });
  $('btnCloseMissionEditor').addEventListener('click', closeMissionEditor);
  $('btnCancelMissionEditor').addEventListener('click', closeMissionEditor);
  $('missionEditorModal').addEventListener('click', e => {
    if (e.target === $('missionEditorModal')) closeMissionEditor();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('missionEditorModal').classList.contains('open')) closeMissionEditor();
  });
  $('btnSaveMissionEditor').addEventListener('click', () => saveMissionFromEditor({ andSend: false }));
  $('btnSaveAndSendMission').addEventListener('click', () => saveMissionFromEditor({ andSend: true }));
  $('btnDeleteInModal').addEventListener('click', () => {
    const ed = state.editingMission;
    if (!ed || ed.isNew) return;
    const m = state.campDays[ed.dayIdx]?.missions[ed.missionIdx];
    if (!m || !confirm(`確定要刪除任務「${m.title}」嗎？`)) return;
    state.campDays[ed.dayIdx].missions.splice(ed.missionIdx, 1);
    persistCampDays(`已刪除任務「${m.title}」。`);
    closeMissionEditor();
    renderMissionPlanner();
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
    renderBossPanel();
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
  $('btnProjector').addEventListener('click', () => openProjector(state.quiz ? 'quiz' : (state.mission && !state.boss.active ? 'mission' : 'boss')));
  $('btnBossProjector').addEventListener('click', () => openProjector('boss'));
  $('btnQuizProjector').addEventListener('click', () => openProjector('quiz'));
  $('btnProjNextBeh').addEventListener('click', () => cinema.nextBehavior());
  $('btnProjUlt').addEventListener('click', triggerProjectorUltimate);
  $('btnProjSwitchMode').addEventListener('click', () => {
    const order = ['boss', 'mission', 'quiz'];
    const next = order[(order.indexOf(state.projectorView) + 1) % order.length];
    openProjector(next);
  });
  $('btnProjClose').addEventListener('click', () => $('projectorOverlay').classList.remove('open'));

  setInterval(renderLockStatus, 1000);
  renderMissionPlanner();
  renderHandRaises();
  renderMissionLeaderboard();
  renderQuizBars();
  renderLockStatus();
  renderSummary();
  renderBossPanel();
  updateConnectionUI();
}

initUI();
