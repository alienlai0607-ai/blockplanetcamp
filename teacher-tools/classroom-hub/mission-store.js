// BlockPoke 1.75G Classroom Hub — Editable Multi-Day Camp Mission Planner Store
// Supports per-day schedules (Day 1 ~ Day 5+), full per-item editing, reordering,
// localStorage auto-save, JSON export/import, and exact BPC1 UTF-8 byte checks.

import {
  MISSION_KIND, MISSION_KIND_LABEL, REWARD_KIND, REWARD_KIND_LABEL, SKILL_BOOKS,
} from './protocol.js';

export const MISSION_STORAGE_KEY = 'blockpoke.classroom.missionSchedule.v1';
export const MAX_TITLE_BYTES = 39; // 40-byte NUL-terminated buffer in classroom_core.h
export const MAX_DESC_BYTES = 47;  // 48-byte NUL-terminated buffer in classroom_core.h

export const MISSION_KIND_META = Object.freeze({
  [MISSION_KIND.CHECKIN]: { label: '課堂打卡', icon: '📍', unit: '次', color: '#2563eb', soft: '#eff6ff', defaultTarget: 1, hint: '小朋友在圓屏按一下打卡即可完成' },
  [MISSION_KIND.STEPS]:   { label: '計步運動', icon: '👟', unit: '步', color: '#059669', soft: '#ecfdf5', defaultTarget: 150, hint: '起身走動累積指定步數（IMU 計步）' },
  [MISSION_KIND.FEED]:    { label: '照顧餵食', icon: '🍎', unit: '次', color: '#ea580c', soft: '#fff7ed', defaultTarget: 1, hint: '打開照顧選單餵夥伴吃點心' },
  [MISSION_KIND.BATH]:    { label: '清潔洗澡', icon: '🛁', unit: '次', color: '#0284c7', soft: '#f0f9ff', defaultTarget: 1, hint: '幫夥伴完成清潔洗澡' },
  [MISSION_KIND.BATTLE]:         { label: '對戰勝場', icon: '⚔️', unit: '場', color: '#dc2626', soft: '#fef2f2', defaultTarget: 1, hint: '探索遇怪或 PK 並取得指定勝場（自動回報）' },
  [MISSION_KIND.NFC]:            { label: 'NFC 尋寶', icon: '📡', unit: '張', color: '#7c3aed', soft: '#f5f3ff', defaultTarget: 1, hint: '找到教室 NFC 任務卡並感應完成（自動回報）' },
  [MISSION_KIND.TEACHER_VERIFY]: { label: '老師確認', icon: '👩‍🏫', unit: '次', color: '#d97706', soft: '#fffbeb', defaultTarget: 1, hint: '特別任務：老師 NFC 蓋章卡 (BP-STAMP)、學生舉手後台核准、或助教輸 4 碼密語過關' },
});

const textEncoder = new TextEncoder();

export function utf8ByteLength(str) {
  return textEncoder.encode(String(str || '')).length;
}

export function trimToUtf8Bytes(str, maxBytes) {
  const s = String(str || '');
  const raw = textEncoder.encode(s);
  if (raw.length <= maxBytes) return s;
  let n = maxBytes;
  while (n > 0 && (raw[n] & 0xc0) === 0x80) n--;
  return new TextDecoder('utf-8', { fatal: false }).decode(raw.subarray(0, n));
}

export function formatRewardText(rewardKind, rewardAmount) {
  const rk = Number(rewardKind);
  const amt = Math.max(0, Number(rewardAmount) || 0);
  if (rk === REWARD_KIND.ENERGY) return `+${amt || 50} 能量`;
  if (rk === REWARD_KIND.BOOK) {
    const book = SKILL_BOOKS[amt] || SKILL_BOOKS[0];
    return `${book.code} ${book.name}`;
  }
  if (rk === REWARD_KIND.EGG) return `神秘蛋盲盒 ×${Math.max(1, amt || 1)}`;
  if (rk === REWARD_KIND.FULLHEAL) return '體力心情全滿';
  return REWARD_KIND_LABEL[rk] || '特別獎勵';
}

export function formatTargetText(kind, target) {
  const k = Number(kind);
  const meta = MISSION_KIND_META[k] || MISSION_KIND_META[MISSION_KIND.CHECKIN];
  const n = Math.max(1, Number(target) || 1);
  if (k === MISSION_KIND.CHECKIN && n === 1) return '圓屏按一下打卡';
  if (k === MISSION_KIND.TEACHER_VERIFY) return 'NFC蓋章／舉手核准／4碼密語';
  return `${meta.label} ${n} ${meta.unit}`;
}

export function makeDefaultCampDays() {
  return [
    {
      id: 'day-1',
      label: 'Day 1',
      theme: '開營啟程・認識夥伴',
      missions: [
        { id: 'd1-m1', slot: '09:00 早晨開場', title: '訓練家報到打卡！', desc: '點選圓屏立即打卡領開營能量', kind: MISSION_KIND.CHECKIN, target: 1, rewardKind: REWARD_KIND.ENERGY, rewardAmount: 40, durationMin: 0 },
        { id: 'd1-m2', slot: '10:30 養成教學', title: '餵夥伴吃美味點心', desc: '打開照顧選單餵食夥伴 1 次', kind: MISSION_KIND.FEED, target: 1, rewardKind: REWARD_KIND.ENERGY, rewardAmount: 35, durationMin: 0 },
        { id: 'd1-m3', slot: '14:00 好習慣課', title: '幫夥伴洗香香澡', desc: '幫夥伴完成 1 次清潔洗澡', kind: MISSION_KIND.BATH, target: 1, rewardKind: REWARD_KIND.FULLHEAL, rewardAmount: 1, durationMin: 0 },
        { id: 'd1-m4', slot: '15:30 課間暖身', title: '教室健康走 150 步', desc: '起身活動走滿 150 步領大獎！', kind: MISSION_KIND.STEPS, target: 150, rewardKind: REWARD_KIND.ENERGY, rewardAmount: 60, durationMin: 10 },
        { id: 'd1-m5', slot: '16:30 作品驗收', title: '完成夥伴開營作品', desc: '做完找老師蓋章或舉手核准！', kind: MISSION_KIND.TEACHER_VERIFY, target: 1, rewardKind: REWARD_KIND.BOOK, rewardAmount: 0, durationMin: 0, pinCode: 2468 },
      ],
    },
    {
      id: 'day-2',
      label: 'Day 2',
      theme: '特訓展開・對戰與商店',
      missions: [
        { id: 'd2-m1', slot: '09:00 早晨簽到', title: 'Day 2 元氣簽到打卡', desc: '早安訓練家！按一下領早餐能量', kind: MISSION_KIND.CHECKIN, target: 1, rewardKind: REWARD_KIND.ENERGY, rewardAmount: 45, durationMin: 0 },
        { id: 'd2-m2', slot: '10:30 對戰入門', title: '贏得 1 場夥伴對戰', desc: '探索遇怪並取得 1 場勝利！', kind: MISSION_KIND.BATTLE, target: 1, rewardKind: REWARD_KIND.BOOK, rewardAmount: 0, durationMin: 15 },
        { id: 'd2-m3', slot: '14:00 體能特訓', title: '特訓探索走 250 步', desc: '和夥伴在教室巡航 250 步', kind: MISSION_KIND.STEPS, target: 250, rewardKind: REWARD_KIND.ENERGY, rewardAmount: 70, durationMin: 10 },
        { id: 'd2-m4', slot: '15:30 下午點心', title: '餵夥伴吃點心 2 次', desc: '訓練辛苦了，幫夥伴補充體力！', kind: MISSION_KIND.FEED, target: 2, rewardKind: REWARD_KIND.ENERGY, rewardAmount: 50, durationMin: 0 },
        { id: 'd2-m5', slot: '16:30 好習慣認證', title: '團隊桌面整理認證', desc: '收拾乾淨舉手等老師核准！', kind: MISSION_KIND.TEACHER_VERIFY, target: 1, rewardKind: REWARD_KIND.ENERGY, rewardAmount: 60, durationMin: 0, pinCode: 2468 },
      ],
    },
    {
      id: 'day-3',
      label: 'Day 3',
      theme: 'NFC 道館尋寶日',
      missions: [
        { id: 'd3-m1', slot: '09:00 探險集結', title: 'Day 3 尋寶隊集合！', desc: '圓屏打卡準備開始 NFC 尋寶', kind: MISSION_KIND.CHECKIN, target: 1, rewardKind: REWARD_KIND.ENERGY, rewardAmount: 50, durationMin: 0 },
        { id: 'd3-m2', slot: '10:30 實體尋寶', title: '破解 1 張 NFC 道館卡', desc: '找到教室 NFC 任務卡並答對題目', kind: MISSION_KIND.NFC, target: 1, rewardKind: REWARD_KIND.EGG, rewardAmount: 2, durationMin: 20 },
        { id: 'd3-m3', slot: '14:00 道館對決', title: '連勝 2 場屬性對戰', desc: '善用屬性相剋贏下 2 場戰鬥！', kind: MISSION_KIND.BATTLE, target: 2, rewardKind: REWARD_KIND.BOOK, rewardAmount: 1, durationMin: 20 },
        { id: 'd3-m4', slot: '15:30 夥伴放鬆', title: '戰後幫夥伴洗香香澡', desc: '打完道館幫夥伴泡個放鬆澡', kind: MISSION_KIND.BATH, target: 1, rewardKind: REWARD_KIND.FULLHEAL, rewardAmount: 1, durationMin: 0 },
        { id: 'd3-m5', slot: '16:30 創意展示', title: '創意積木展示過關', desc: '向老師展示作品蓋章領秘笈！', kind: MISSION_KIND.TEACHER_VERIFY, target: 1, rewardKind: REWARD_KIND.BOOK, rewardAmount: 2, durationMin: 0, pinCode: 2468 },
      ],
    },
    {
      id: 'day-4',
      label: 'Day 4',
      theme: '特訓衝刺・神獸備戰',
      missions: [
        { id: 'd4-m1', slot: '09:00 冠軍暖身', title: 'Day 4 備戰集結打卡', desc: '準備強化絕招迎接神獸 BOSS！', kind: MISSION_KIND.CHECKIN, target: 1, rewardKind: REWARD_KIND.ENERGY, rewardAmount: 55, durationMin: 0 },
        { id: 'd4-m2', slot: '10:30 遠征挑戰', title: '足跡地圖衝刺 400 步', desc: '累積 400 步解鎖秘笈獎勵！', kind: MISSION_KIND.STEPS, target: 400, rewardKind: REWARD_KIND.BOOK, rewardAmount: 2, durationMin: 15 },
        { id: 'd4-m3', slot: '14:00 進階尋寶', title: '收集 2 張 NFC 魔法卡', desc: '和同學合作掃描 2 張任務卡', kind: MISSION_KIND.NFC, target: 2, rewardKind: REWARD_KIND.EGG, rewardAmount: 3, durationMin: 25 },
        { id: 'd4-m4', slot: '15:30 模擬大賽', title: '贏得 3 場特訓對戰', desc: '強化等級與絕招迎戰大魔王！', kind: MISSION_KIND.BATTLE, target: 3, rewardKind: REWARD_KIND.BOOK, rewardAmount: 10, durationMin: 20 },
        { id: 'd4-m5', slot: '16:30 團隊闖關', title: '小組合作通關認證', desc: '完成小組任務找老師蓋章！', kind: MISSION_KIND.TEACHER_VERIFY, target: 1, rewardKind: REWARD_KIND.EGG, rewardAmount: 2, durationMin: 0, pinCode: 2468 },
      ],
    },
    {
      id: 'day-5',
      label: 'Day 5',
      theme: '成果發表・終極榮耀',
      missions: [
        { id: 'd5-m1', slot: '09:00 結業簽到', title: 'Day 5 成果發表報到', desc: '最後一天打卡領結業大紅包！', kind: MISSION_KIND.CHECKIN, target: 1, rewardKind: REWARD_KIND.ENERGY, rewardAmount: 80, durationMin: 0 },
        { id: 'd5-m2', slot: '10:30 最後整裝', title: '出發前餵夥伴吃飽飽', desc: '餵點心 2 次讓夥伴元氣滿滿', kind: MISSION_KIND.FEED, target: 2, rewardKind: REWARD_KIND.FULLHEAL, rewardAmount: 1, durationMin: 0 },
        { id: 'd5-m3', slot: '13:30 終極尋寶', title: '找到隱藏 NFC 結業卡', desc: '感應終極道館卡領破壞光線！', kind: MISSION_KIND.NFC, target: 1, rewardKind: REWARD_KIND.BOOK, rewardAmount: 23, durationMin: 20 },
        { id: 'd5-m4', slot: '15:00 慶功遊行', title: '畢業巡禮走 200 步', desc: '帶著夥伴完成最後 200 步冒險', kind: MISSION_KIND.STEPS, target: 200, rewardKind: REWARD_KIND.EGG, rewardAmount: 5, durationMin: 15 },
        { id: 'd5-m5', slot: '16:00 榮耀登台', title: '成果發表登台分享', desc: '上台分享獲得老師認證大獎！', kind: MISSION_KIND.TEACHER_VERIFY, target: 1, rewardKind: REWARD_KIND.BOOK, rewardAmount: 23, durationMin: 0, pinCode: 2468 },
      ],
    },
  ];
}

export function sanitizeMissionItem(raw, fallbackId = '') {
  const kindNum = Number(raw?.kind);
  const kind = Number.isInteger(kindNum) && kindNum >= 0 && kindNum <= 6 ? kindNum : MISSION_KIND.CHECKIN;
  const rkNum = Number(raw?.rewardKind);
  const rewardKind = Number.isInteger(rkNum) && rkNum >= 0 && rkNum <= 3 ? rkNum : REWARD_KIND.ENERGY;
  let rewardAmount = Math.round(Number(raw?.rewardAmount));
  if (rewardKind === REWARD_KIND.BOOK) {
    rewardAmount = Number.isFinite(rewardAmount) ? Math.max(0, Math.min(SKILL_BOOKS.length - 1, rewardAmount)) : 0;
  } else if (rewardKind === REWARD_KIND.FULLHEAL) {
    rewardAmount = 1;
  } else if (rewardKind === REWARD_KIND.EGG) {
    rewardAmount = Number.isFinite(rewardAmount) ? Math.max(1, Math.min(20, rewardAmount)) : 1;
  } else {
    rewardAmount = Number.isFinite(rewardAmount) ? Math.max(5, Math.min(500, rewardAmount)) : 50;
  }
  const target = Math.max(1, Math.min(5000, Math.round(Number(raw?.target) || 1)));
  const durationMin = Math.max(0, Math.min(180, Math.round(Number(raw?.durationMin) || 0)));
  const pinRaw = Number(raw?.pinCode);
  const pinCode = kind === MISSION_KIND.TEACHER_VERIFY
    ? (Number.isInteger(pinRaw) && pinRaw >= 1 && pinRaw <= 9999 ? pinRaw : 2468)
    : (Number.isInteger(pinRaw) && pinRaw >= 0 && pinRaw <= 9999 ? pinRaw : 0);
  const title = trimToUtf8Bytes(String(raw?.title || '老師的新任務').trim() || '老師的新任務', MAX_TITLE_BYTES);
  const desc = trimToUtf8Bytes(String(raw?.desc || '').trim(), MAX_DESC_BYTES);
  const slot = String(raw?.slot || '課堂任務').trim().slice(0, 20) || '課堂任務';
  const id = String(raw?.id || fallbackId || `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
  return { id, slot, title, desc, kind, target, rewardKind, rewardAmount, durationMin, pinCode };
}

export function sanitizeSchedule(raw) {
  const srcDays = Array.isArray(raw) ? raw : (Array.isArray(raw?.days) ? raw.days : null);
  if (!srcDays || !srcDays.length) return makeDefaultCampDays();
  const days = [];
  srcDays.slice(0, 14).forEach((d, di) => {
    const id = String(d?.id || `day-${di + 1}`);
    const label = String(d?.label || `Day ${di + 1}`).trim().slice(0, 14) || `Day ${di + 1}`;
    const theme = String(d?.theme || '').trim().slice(0, 28);
    const list = Array.isArray(d?.missions) ? d.missions : [];
    const missions = list.slice(0, 30).map((m, mi) => sanitizeMissionItem(m, `${id}-m${mi + 1}`));
    days.push({ id, label, theme, missions });
  });
  return days.length ? days : makeDefaultCampDays();
}

export function loadMissionSchedule(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(MISSION_STORAGE_KEY);
    if (!raw) return makeDefaultCampDays();
    return sanitizeSchedule(JSON.parse(raw));
  } catch {
    return makeDefaultCampDays();
  }
}

export function saveMissionSchedule(days, storage = globalThis.localStorage) {
  const clean = sanitizeSchedule(days);
  const payload = {
    schema: 'blockpoke-mission-schedule-v1',
    updatedAt: new Date().toISOString(),
    days: clean,
  };
  try {
    storage?.setItem(MISSION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / private mode errors cleanly
  }
  return payload;
}

export function exportMissionScheduleJson(days) {
  return JSON.stringify({
    schema: 'blockpoke-mission-schedule-v1',
    updatedAt: new Date().toISOString(),
    days: sanitizeSchedule(days),
  }, null, 2);
}

export function importMissionScheduleJson(jsonText) {
  const parsed = JSON.parse(String(jsonText || ''));
  const srcDays = Array.isArray(parsed) ? parsed : parsed?.days;
  if (!Array.isArray(srcDays) || !srcDays.length) {
    throw new Error('找不到有效的每日任務資料（需要包含 days 陣列）');
  }
  return sanitizeSchedule(srcDays);
}

export { MISSION_KIND_LABEL };
