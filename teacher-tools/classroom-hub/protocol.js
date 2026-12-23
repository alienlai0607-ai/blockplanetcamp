// BlockPoke 1.75G Classroom Hub Binary Protocol ("BPC1", 128 bytes)
// Exact byte-for-byte mirror of firmware/TamaPoke/classroom_core.h

export const MAGIC = [0x42, 0x50, 0x43, 0x31]; // "BPC1"
export const PROTO_VER = 1;
export const WIRE_BYTES = 128;
export const PAYLOAD_OFFSET = 20;
export const PAYLOAD_BYTES = 104;
export const CRC_OFFSET = 124;

export const CMD = Object.freeze({
  PING: 1,
  LOCK: 2,
  MUTE: 3,
  MISSION: 4,
  ANNOUNCE: 5,
  AIRDROP: 6,
  QUIZ: 7,
  BOSS_START: 8,
  BOSS_SYNC: 9,
  SET_CLASS: 10,
  MISSION_APPROVE: 11,

  RSP_STATUS: 101,
  RSP_MISSION_DONE: 102,
  RSP_QUIZ_ANS: 103,
  RSP_BOSS_HIT: 104,
  RSP_ACK: 105,
  RSP_HAND_RAISE: 106,
});

export const FLAG = Object.freeze({
  TARGETED: 1 << 0,
  ACK_REQ: 1 << 1,
});

export const LOCK_MODE = Object.freeze({
  NONE: 0,
  MANUAL: 1,
  TIMED: 2,
});

export const MISSION_KIND = Object.freeze({
  STEPS: 0,
  FEED: 1,
  BATH: 2,
  BATTLE: 3,
  NFC: 4,
  CHECKIN: 5,
  TEACHER_VERIFY: 6,
});

export const MISSION_KIND_LABEL = Object.freeze({
  0: '計步運動',
  1: '照顧餵食',
  2: '清潔洗澡',
  3: '對戰勝場',
  4: 'NFC 尋寶',
  5: '課堂打卡',
  6: '老師確認',
});

export const REWARD_KIND = Object.freeze({
  ENERGY: 0,
  BOOK: 1,
  EGG: 2,
  FULLHEAL: 3,
});

export const REWARD_KIND_LABEL = Object.freeze({
  0: '探索能量',
  1: '技能書秘笈',
  2: '神秘蛋盲盒',
  3: '體力心情全滿',
});

export const SKILL_BOOKS = Object.freeze([
  { idx: 0, code: 'TM01', name: '噴射火焰秘笈' },
  { idx: 1, code: 'TM02', name: '十萬伏特秘笈' },
  { idx: 2, code: 'TM03', name: '急凍光線秘笈' },
  { idx: 3, code: 'TM04', name: '水之波動秘笈' },
  { idx: 4, code: 'TM05', name: '水炮秘笈' },
  { idx: 5, code: 'TM06', name: '飛葉快刀秘笈' },
  { idx: 6, code: 'TM07', name: '超級吸取秘笈' },
  { idx: 7, code: 'TM08', name: '精神強念秘笈' },
  { idx: 8, code: 'TM09', name: '暗影球秘笈' },
  { idx: 9, code: 'TM10', name: '龍爪秘笈' },
  { idx: 10, code: 'TM11', name: '流星群秘笈' },
  { idx: 11, code: 'TM12', name: '地震秘笈' },
  { idx: 12, code: 'TM13', name: '岩石封鎖秘笈' },
  { idx: 13, code: 'TM14', name: '劈瓦秘笈' },
  { idx: 14, code: 'TM15', name: '燕返秘笈' },
  { idx: 15, code: 'TM16', name: '毒擊秘笈' },
  { idx: 16, code: 'TM17', name: '十字剪秘笈' },
  { idx: 17, code: 'TM18', name: '加農光炮秘笈' },
  { idx: 18, code: 'TM19', name: '月亮之力秘笈' },
  { idx: 19, code: 'TM20', name: '吸取之吻秘笈' },
  { idx: 20, code: 'TM21', name: '大字爆炎秘笈' },
  { idx: 21, code: 'TM22', name: '劍舞秘笈' },
  { idx: 22, code: 'TM23', name: '守住秘笈' },
  { idx: 23, code: 'TM24', name: '破壞光線秘笈' },
]);

export const MISSION_PRESETS = Object.freeze([
  { id: 'morning-checkin', tag: 'Day 1 開場', title: '訓練家報到打卡！', desc: '點選圓屏立即打卡領取開營能量', kind: MISSION_KIND.CHECKIN, target: 1, rewardKind: REWARD_KIND.ENERGY, rewardAmount: 40 },
  { id: 'feed-partner', tag: '照顧養成', title: '餵夥伴吃美味點心', desc: '打開照顧選單餵食夥伴 1 次', kind: MISSION_KIND.FEED, target: 1, rewardKind: REWARD_KIND.ENERGY, rewardAmount: 35 },
  { id: 'bath-clean', tag: '好習慣', title: '幫夥伴洗香香澡', desc: '幫夥伴完成 1 次清潔洗澡', kind: MISSION_KIND.BATH, target: 1, rewardKind: REWARD_KIND.FULLHEAL, rewardAmount: 1 },
  { id: 'walk-150', tag: '課間活動', title: '教室健康走 150 步', desc: '起身活動走滿 150 步領大獎！', kind: MISSION_KIND.STEPS, target: 150, rewardKind: REWARD_KIND.ENERGY, rewardAmount: 60 },
  { id: 'battle-1', tag: '對戰挑戰', title: '贏得 1 場夥伴對戰', desc: '探索遇怪並取得 1 場勝利！', kind: MISSION_KIND.BATTLE, target: 1, rewardKind: REWARD_KIND.BOOK, rewardAmount: 0 },
  { id: 'nfc-hunt', tag: '實體尋寶', title: '完成 1 個 NFC 道館任務', desc: '在教室找到 NFC 任務卡並答對題目', kind: MISSION_KIND.NFC, target: 1, rewardKind: REWARD_KIND.EGG, rewardAmount: 3 },
]);

export const BOSS_PRESETS = Object.freeze([
  {
    species: 150, gen: 'Gen 1', name: '超夢', subtitle: '基因覺醒・超夢',
    title: '基因覺醒超夢降臨！', types: ['超能力'], stars: '★★★★☆',
    signatureMove: '精神擊破', hp: 6000, reward: 80,
    art: './assets/bosses/150.png', accent: '#a855f7',
    arenaBg: 'radial-gradient(circle at 35% 25%, #3b1768 0%, #110b29 68%, #070514 100%)',
  },
  {
    species: 151, gen: 'Gen 1', name: '夢幻', subtitle: '奇蹟幻獸・夢幻（獎勵王）',
    title: '奇蹟幻獸夢幻現身！', types: ['超能力', '幻獸'], stars: '★★★☆☆',
    signatureMove: '星光創世波', hp: 4500, reward: 120,
    art: './assets/bosses/151.png', accent: '#f472b6',
    arenaBg: 'radial-gradient(circle at 35% 25%, #5c1a49 0%, #190c2b 68%, #090616 100%)',
  },
  {
    species: 384, gen: 'Gen 3', name: '烈空坐', subtitle: '天空龍神・烈空坐',
    title: '天空龍神烈空坐來襲！', types: ['龍', '飛行'], stars: '★★★★★',
    signatureMove: '畫龍點睛', hp: 7500, reward: 95,
    art: './assets/bosses/384.png', accent: '#10b981',
    arenaBg: 'radial-gradient(circle at 35% 25%, #0d4a3a 0%, #071e22 68%, #040d12 100%)',
  },
  {
    species: 493, gen: 'Gen 4', name: '阿爾宙斯', subtitle: '創世之神・阿爾宙斯',
    title: '創世神阿爾宙斯降臨！', types: ['創世神'], stars: '★★★★★',
    signatureMove: '制裁光礫', hp: 9000, reward: 130,
    art: './assets/bosses/493.png', accent: '#facc15',
    arenaBg: 'radial-gradient(circle at 35% 25%, #4b3912 0%, #181426 68%, #090812 100%)',
  },
  {
    species: 718, gen: 'Gen 6', name: '基格爾德', subtitle: '完全體・基格爾德 100%',
    title: '完全體基格爾德覺醒！', types: ['龍', '地面'], stars: '★★★★★',
    signatureMove: '核心懲罰者', hp: 7500, reward: 100,
    art: './assets/bosses/718.png', accent: '#22c55e',
    arenaBg: 'radial-gradient(circle at 35% 25%, #0f3f26 0%, #0a181c 68%, #050a0d 100%)',
  },
  {
    species: 888, gen: 'Gen 8', name: '蒼響', subtitle: '蒼穹劍王・蒼響',
    title: '劍之王蒼響拔劍登場！', types: ['妖精', '鋼'], stars: '★★★★★',
    signatureMove: '巨獸斬', hp: 7000, reward: 95,
    art: './assets/bosses/888.png', accent: '#38bdf8',
    arenaBg: 'radial-gradient(circle at 35% 25%, #0e3a6e 0%, #0a1530 68%, #050a18 100%)',
  },
  {
    species: 890, gen: 'Gen 8', name: '無極汰那', subtitle: '極巨魔王・無極汰那',
    title: '極巨魔王無極汰那襲來！', types: ['毒', '龍'], stars: '★★★★★',
    signatureMove: '極巨砲', hp: 8500, reward: 115,
    art: './assets/bosses/890.png', accent: '#f43f5e',
    arenaBg: 'radial-gradient(circle at 35% 25%, #5c1031 0%, #180924 68%, #090412 100%)',
  },
  {
    species: 1007, gen: 'Gen 9', name: '故勒頓', subtitle: '太古羽王・故勒頓',
    title: '太古神獸故勒頓現身！', types: ['格鬥', '龍'], stars: '★★★★★',
    signatureMove: '全開猛撞', hp: 7200, reward: 95,
    art: './assets/bosses/1007.png', accent: '#ef4444',
    arenaBg: 'radial-gradient(circle at 35% 25%, #661717 0%, #1e0b16 68%, #0d050a 100%)',
  },
  {
    species: 1008, gen: 'Gen 9', name: '密勒頓', subtitle: '未來雷龍・密勒頓',
    title: '未來雷龍密勒頓降臨！', types: ['電', '龍'], stars: '★★★★★',
    signatureMove: '閃電猛衝', hp: 7200, reward: 95,
    art: './assets/bosses/1008.png', accent: '#6366f1',
    arenaBg: 'radial-gradient(circle at 35% 25%, #24216e 0%, #0c1030 68%, #050718 100%)',
  },
]);

export const SPECIES_NAME = Object.freeze({
  1: '妙蛙種子', 4: '小火龍', 6: '噴火龍', 7: '傑尼龜', 25: '皮卡丘',
  26: '雷丘', 39: '胖丁', 94: '耿鬼', 130: '暴鯉龍', 131: '拉普拉斯',
  133: '伊布', 143: '卡比獸', 147: '迷你龍', 149: '快龍', 150: '超夢', 151: '夢幻',
});

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: false });

export function crc32(bytes, len = bytes.length) {
  let c = 0xffffffff;
  for (let i = 0; i < len; i++) {
    c ^= bytes[i];
    for (let b = 0; b < 8; b++) {
      c = (c & 1) ? ((c >>> 1) ^ 0xedb88320) : (c >>> 1);
    }
  }
  return (~c) >>> 0;
}

export function hexToBytes(hex) {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  if (clean.length % 2 !== 0) throw new Error('Invalid hex length');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToHex(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) {
    s += bytes[i].toString(16).padStart(2, '0');
  }
  return s;
}

export function parseMac(macStr) {
  if (!macStr || macStr === 'broadcast') return new Uint8Array([0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
  const b = hexToBytes(macStr);
  if (b.length !== 6) throw new Error('MAC must be 6 bytes');
  return b;
}

export function formatMac(bytes) {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(':').toUpperCase();
}

export function localWallEpoch(date = new Date()) {
  const tzMin = -date.getTimezoneOffset();
  return Math.floor(date.getTime() / 1000) + tzMin * 60;
}

function writeUtf8(buf, offset, maxBytes, text) {
  buf.fill(0, offset, offset + maxBytes);
  if (!text || maxBytes <= 1) return;
  const raw = enc.encode(String(text));
  // Trim cleanly without splitting a UTF-8 multi-byte sequence
  let n = Math.min(raw.length, maxBytes - 1);
  while (n > 0 && (raw[n] & 0xc0) === 0x80) n--;
  buf.set(raw.subarray(0, n), offset);
}

function readUtf8(buf, offset, maxBytes) {
  let end = offset;
  const limit = offset + maxBytes;
  while (end < limit && buf[end] !== 0) end++;
  return dec.decode(buf.subarray(offset, end));
}

export function encodePacket({
  classId = 1,
  cmd,
  flags = 0,
  seq = 1,
  targetMac = null,
  aux = 0,
  payload = new Uint8Array(PAYLOAD_BYTES),
}) {
  const buf = new Uint8Array(WIRE_BYTES);
  const dv = new DataView(buf.buffer);
  buf.set(MAGIC, 0);
  buf[4] = PROTO_VER;
  buf[5] = classId & 0xff;
  buf[6] = cmd & 0xff;
  buf[7] = flags & 0xff;
  dv.setUint32(8, seq >>> 0, true);
  buf.set(targetMac ? (targetMac instanceof Uint8Array ? targetMac : parseMac(targetMac)) : new Uint8Array(6).fill(0xff), 12);
  dv.setUint16(18, aux & 0xffff, true);
  buf.set(payload.subarray(0, PAYLOAD_BYTES), PAYLOAD_OFFSET);
  dv.setUint32(CRC_OFFSET, crc32(buf, CRC_OFFSET), true);
  return buf;
}

export function decodePacket(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== WIRE_BYTES) return null;
  for (let i = 0; i < 4; i++) if (bytes[i] !== MAGIC[i]) return null;
  if (bytes[4] !== PROTO_VER) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(CRC_OFFSET, true) !== crc32(bytes, CRC_OFFSET)) return null;
  const payload = bytes.slice(PAYLOAD_OFFSET, PAYLOAD_OFFSET + PAYLOAD_BYTES);
  const pkt = {
    version: bytes[4],
    classId: bytes[5],
    cmd: bytes[6],
    flags: bytes[7],
    seq: dv.getUint32(8, true),
    targetMac: formatMac(bytes.subarray(12, 18)),
    aux: dv.getUint16(18, true),
    payload,
    parsed: null,
  };
  const pv = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);

  switch (pkt.cmd) {
    case CMD.RSP_STATUS: {
      const fl = payload[1];
      pkt.parsed = {
        batPct: payload[0] === 255 ? null : payload[0],
        locked: Boolean(fl & 1),
        muted: Boolean(fl & 2),
        charging: Boolean(fl & 4),
        missionDone: Boolean(fl & 8),
        sleeping: Boolean(fl & 16),
        speciesId: pv.getUint16(2, true),
        level: pv.getUint16(4, true),
        missionId: pv.getUint32(6, true),
        missionProgress: pv.getUint16(10, true),
        missionTarget: pv.getUint16(12, true),
        energy: pv.getUint32(14, true),
        dailySteps: pv.getUint32(18, true),
        trainerName: readUtf8(payload, 22, 24) || '訓練家',
        petName: readUtf8(payload, 46, 24) || '夥伴',
        activeQuests: pkt.aux & 0x0f,
        doneQuests: (pkt.aux >> 4) & 0x0f,
      };
      break;
    }
    case CMD.RSP_MISSION_DONE: {
      pkt.parsed = {
        missionId: pv.getUint32(0, true),
        elapsedSec: pv.getUint32(4, true),
        trainerName: readUtf8(payload, 8, 24) || '訓練家',
        petName: readUtf8(payload, 32, 24) || '夥伴',
      };
      break;
    }
    case CMD.RSP_QUIZ_ANS: {
      pkt.parsed = {
        quizId: pv.getUint32(0, true),
        choice: payload[4],
        correct: payload[5],
        answerMs: pv.getUint32(6, true),
        trainerName: readUtf8(payload, 10, 24) || '訓練家',
      };
      break;
    }
    case CMD.RSP_BOSS_HIT: {
      pkt.parsed = {
        bossId: pv.getUint32(0, true),
        damage: pv.getUint16(4, true),
        crit: payload[6] !== 0,
        speciesId: pv.getUint16(7, true),
        trainerName: readUtf8(payload, 9, 24) || '訓練家',
      };
      break;
    }
    case CMD.RSP_ACK: {
      pkt.parsed = {
        ackedCmd: payload[0],
        ackedSeq: pv.getUint32(1, true),
        ok: payload[5] !== 0,
      };
      break;
    }
    case CMD.RSP_HAND_RAISE: {
      pkt.parsed = {
        missionId: pv.getUint32(0, true),
        slotIdx: payload[4],
        trainerName: readUtf8(payload, 5, 24) || '訓練家',
        petName: readUtf8(payload, 29, 24) || '夥伴',
        missionTitle: readUtf8(payload, 53, 40) || '特別任務',
      };
      break;
    }
    default:
      break;
  }
  return pkt;
}

// ---- High-level Downlink Command Builders ----
export function buildPing({ classId = 1, seq = 1, epoch = localWallEpoch(), tzOffsetMin = 480, syncLock = false, locked = false, unlockEpoch = 0, syncMute = false, muted = false, activeMissionId = 0 } = {}) {
  const pl = new Uint8Array(PAYLOAD_BYTES);
  const dv = new DataView(pl.buffer);
  dv.setUint32(0, epoch >>> 0, true);
  let pf = 0;
  if (syncLock) pf |= 1;
  if (locked) pf |= 2;
  if (syncMute) pf |= 4;
  if (muted) pf |= 8;
  pl[4] = pf;
  dv.setUint32(5, unlockEpoch >>> 0, true);
  dv.setUint32(9, activeMissionId >>> 0, true);
  return encodePacket({ classId, cmd: CMD.PING, seq, aux: tzOffsetMin & 0xffff, payload: pl });
}

export function buildLock({ classId = 1, seq = 1, targetMac = null, mode = LOCK_MODE.MANUAL, unlockEpoch = 0, nowEpoch = localWallEpoch(), durationSec = 0, reason = '上課專心聽老師講解！' } = {}) {
  const pl = new Uint8Array(PAYLOAD_BYTES);
  const dv = new DataView(pl.buffer);
  pl[0] = mode & 0xff;
  dv.setUint32(1, unlockEpoch >>> 0, true);
  dv.setUint32(5, nowEpoch >>> 0, true);
  dv.setUint32(9, durationSec >>> 0, true);
  writeUtf8(pl, 13, 48, reason);
  const flags = targetMac ? FLAG.TARGETED : 0;
  return encodePacket({ classId, cmd: CMD.LOCK, flags, seq, targetMac, payload: pl });
}

export function buildMute({ classId = 1, seq = 1, targetMac = null, muted = true } = {}) {
  const pl = new Uint8Array(PAYLOAD_BYTES);
  pl[0] = muted ? 1 : 0;
  const flags = targetMac ? FLAG.TARGETED : 0;
  return encodePacket({ classId, cmd: CMD.MUTE, flags, seq, targetMac, payload: pl });
}

export function buildMission({
  classId = 1, seq = 1, missionId, kind = MISSION_KIND.CHECKIN, target = 1,
  rewardKind = REWARD_KIND.ENERGY, rewardAmount = 50, expireEpoch = 0,
  title = '', desc = '', slotIdx = 0, dayNum = 0, clearOthers = false, pinCode = 0,
} = {}) {
  const pl = new Uint8Array(PAYLOAD_BYTES);
  const dv = new DataView(pl.buffer);
  dv.setUint32(0, missionId >>> 0, true);
  pl[4] = kind & 0xff;
  dv.setUint16(5, target & 0xffff, true);
  pl[7] = rewardKind & 0xff;
  dv.setUint16(8, rewardAmount & 0xffff, true);
  dv.setUint32(10, expireEpoch >>> 0, true);
  writeUtf8(pl, 14, 40, title);
  writeUtf8(pl, 54, 48, desc);
  if (pinCode > 0 && pinCode <= 9999) dv.setUint16(102, pinCode & 0xffff, true);
  const aux = (slotIdx & 0x0f) | ((dayNum & 0x0f) << 4) | (clearOthers ? 0x0100 : 0);
  return encodePacket({ classId, cmd: CMD.MISSION, seq, aux, payload: pl });
}

export function buildMissionApprove({
  classId = 1, seq = 1, targetMac = null, missionId = 0, approve = true, method = 1, note = '',
} = {}) {
  const pl = new Uint8Array(PAYLOAD_BYTES);
  const dv = new DataView(pl.buffer);
  dv.setUint32(0, missionId >>> 0, true);
  pl[4] = approve ? 1 : 0;
  pl[5] = method & 0xff;
  writeUtf8(pl, 6, 48, note);
  const flags = targetMac ? FLAG.TARGETED : 0;
  return encodePacket({ classId, cmd: CMD.MISSION_APPROVE, flags, seq, targetMac, payload: pl });
}

export function buildAnnounce({ classId = 1, seq = 1, durationSec = 15, title = '老師廣播', body = '' } = {}) {
  const pl = new Uint8Array(PAYLOAD_BYTES);
  const dv = new DataView(pl.buffer);
  dv.setUint16(0, durationSec & 0xffff, true);
  writeUtf8(pl, 2, 40, title);
  writeUtf8(pl, 42, 56, body);
  return encodePacket({ classId, cmd: CMD.ANNOUNCE, seq, payload: pl });
}

export function buildAirdrop({ classId = 1, seq = 1, targetMac = null, dropId, rewardKind = REWARD_KIND.ENERGY, amount = 50, message = '老師空投獎勵！' } = {}) {
  const pl = new Uint8Array(PAYLOAD_BYTES);
  const dv = new DataView(pl.buffer);
  dv.setUint32(0, dropId >>> 0, true);
  pl[4] = rewardKind & 0xff;
  dv.setUint16(5, amount & 0xffff, true);
  writeUtf8(pl, 7, 48, message);
  const flags = targetMac ? FLAG.TARGETED : 0;
  return encodePacket({ classId, cmd: CMD.AIRDROP, flags, seq, targetMac, payload: pl });
}

export function buildQuiz({ classId = 1, seq = 1, quizId, phase = 1, correctIdx = 255, rewardEnergy = 30, durationSec = 30, question = '', optHints = 'A|B|C|D' } = {}) {
  const pl = new Uint8Array(PAYLOAD_BYTES);
  const dv = new DataView(pl.buffer);
  dv.setUint32(0, quizId >>> 0, true);
  pl[4] = phase & 0xff;
  pl[5] = correctIdx & 0xff;
  dv.setUint16(6, rewardEnergy & 0xffff, true);
  dv.setUint16(8, durationSec & 0xffff, true);
  writeUtf8(pl, 10, 64, question);
  writeUtf8(pl, 74, 28, optHints);
  return encodePacket({ classId, cmd: CMD.QUIZ, seq, payload: pl });
}

export function buildBoss({ classId = 1, seq = 1, isStart = true, bossId, phase = 1, species = 150, maxHp = 5000, curHp = 5000, rewardEnergy = 60, title = '全班世界 BOSS 戰！' } = {}) {
  const pl = new Uint8Array(PAYLOAD_BYTES);
  const dv = new DataView(pl.buffer);
  dv.setUint32(0, bossId >>> 0, true);
  pl[4] = phase & 0xff;
  dv.setUint16(5, species & 0xffff, true);
  dv.setUint32(7, maxHp >>> 0, true);
  dv.setUint32(11, curHp >>> 0, true);
  dv.setUint16(15, rewardEnergy & 0xffff, true);
  writeUtf8(pl, 17, 40, title);
  return encodePacket({ classId, cmd: isStart ? CMD.BOSS_START : CMD.BOSS_SYNC, seq, payload: pl });
}

export function buildSetClass({ classId = 0, seq = 1, targetMac = null, newClassId = 1, newPin = 65535, wifiFeedUrl = '' } = {}) {
  const pl = new Uint8Array(PAYLOAD_BYTES);
  const dv = new DataView(pl.buffer);
  pl[0] = newClassId & 0xff;
  dv.setUint16(1, newPin & 0xffff, true);
  writeUtf8(pl, 3, 64, wifiFeedUrl);
  const flags = targetMac ? FLAG.TARGETED : 0;
  return encodePacket({ classId, cmd: CMD.SET_CLASS, flags, seq, targetMac, payload: pl });
}

// ---- Plan C Wi-Fi Assist: classroom.json builder ----
export function buildClassroomJson({
  classId = 1,
  lockMode = LOCK_MODE.NONE,
  unlockEpoch = 0,
  lockReason = '上課專心聽課中！',
  muted = false,
  mission = null,
} = {}) {
  return {
    schema: 'blockpoke-classroom-v1',
    updatedAt: new Date().toISOString(),
    epoch: localWallEpoch(),
    classId,
    lockMode,
    unlockEpoch,
    lockReason,
    muted: muted ? 1 : 0,
    missionId: mission ? mission.missionId : 0,
    missionKind: mission ? mission.kind : MISSION_KIND.CHECKIN,
    missionTarget: mission ? mission.target : 1,
    rewardKind: mission ? mission.rewardKind : REWARD_KIND.ENERGY,
    rewardAmount: mission ? mission.rewardAmount : 50,
    missionTitle: mission ? mission.title : '',
    missionDesc: mission ? mission.desc : '',
    pinCode: mission ? (mission.pinCode || 0) : 0,
  };
}
