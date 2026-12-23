// Built-in 12-Student Live Classroom Simulator
// Runs through the EXACT same 128-byte BPC1 binary protocol as physical BlockPoke 1.75G hardware!

import {
  CMD, FLAG, LOCK_MODE, MISSION_KIND, PAYLOAD_BYTES,
  encodePacket, decodePacket, formatMac,
} from './protocol.js';

const ROSTER = [
  { mac: 'A4:CF:12:01:10:01', trainer: '小智',   pet: '皮卡丘', species: 25,  lv: 14, bat: 92 },
  { mac: 'A4:CF:12:01:10:02', trainer: '小霞',   pet: '傑尼龜', species: 7,   lv: 12, bat: 85 },
  { mac: 'A4:CF:12:01:10:03', trainer: '小剛',   pet: '妙蛙種子', species: 1, lv: 13, bat: 78 },
  { mac: 'A4:CF:12:01:10:04', trainer: '小光',   pet: '伊布',   species: 133, lv: 11, bat: 96 },
  { mac: 'A4:CF:12:01:10:05', trainer: '莉莉艾', pet: '胖丁',   species: 39,  lv: 10, bat: 64 },
  { mac: 'A4:CF:12:01:10:06', trainer: '小豪',   pet: '小火龍', species: 4,   lv: 15, bat: 88 },
  { mac: 'A4:CF:12:01:10:07', trainer: '竹蘭',   pet: '迷你龍', species: 147, lv: 16, bat: 71 },
  { mac: 'A4:CF:12:01:10:08', trainer: '大吾',   pet: '卡比獸', species: 143, lv: 13, bat: 52 },
  { mac: 'A4:CF:12:01:10:09', trainer: '丹帝',   pet: '噴火龍', species: 6,   lv: 18, bat: 81 },
  { mac: 'A4:CF:12:01:10:0A', trainer: '小春',   pet: '拉普拉斯', species: 131, lv: 12, bat: 90 },
  { mac: 'A4:CF:12:01:10:0B', trainer: '可爾妮', pet: '雷丘',   species: 26,  lv: 14, bat: 44 },
  { mac: 'A4:CF:12:01:10:0C', trainer: '奇巴納', pet: '快龍',   species: 149, lv: 17, bat: 67 },
];

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: false });
function writeStr(buf, off, cap, text) {
  buf.fill(0, off, off + cap);
  const raw = enc.encode(text);
  let n = Math.min(raw.length, cap - 1);
  while (n > 0 && (raw[n] & 0xc0) === 0x80) n--;
  buf.set(raw.subarray(0, n), off);
}
function readStr(buf, off, cap) {
  let end = off;
  while (end < off + cap && buf[end] !== 0) end++;
  return dec.decode(buf.subarray(off, end));
}

export class ClassroomSimulator {
  constructor({ onPacket = () => {} } = {}) {
    this.onPacket = onPacket;
    this.running = false;
    this.classId = 1;
    this.timers = [];
    this.bossInterval = null;
    this.students = [];
  }

  start(classId = 1) {
    this.stop();
    this.running = true;
    this.classId = classId;
    this.students = ROSTER.map(r => ({
      ...r,
      classId,
      locked: false,
      muted: false,
      charging: r.bat < 50,
      energy: 40 + Math.floor(Math.random() * 140),
      steps: 200 + Math.floor(Math.random() * 1800),
      missionId: 0,
      missionTarget: 0,
      missionProgress: 0,
      missionDone: false,
      quests: new Map(),
      bossId: 0,
      bossActive: false,
    }));
  }

  stop() {
    this.running = false;
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
    if (this.bossInterval) { clearInterval(this.bossInterval); this.bossInterval = null; }
  }

  schedule(fn, ms) {
    const id = setTimeout(() => {
      this.timers = this.timers.filter(x => x !== id);
      if (this.running) fn();
    }, ms);
    this.timers.push(id);
  }

  emitStatus(st) {
    const pl = new Uint8Array(PAYLOAD_BYTES);
    const dv = new DataView(pl.buffer);
    pl[0] = st.bat;
    let fl = 0;
    if (st.locked) fl |= 1;
    if (st.muted) fl |= 2;
    if (st.charging) fl |= 4;
    if (st.missionDone) fl |= 8;
    pl[1] = fl;
    dv.setUint16(2, st.species, true);
    dv.setUint16(4, st.lv, true);
    dv.setUint32(6, st.missionId, true);
    dv.setUint16(10, st.missionProgress, true);
    dv.setUint16(12, st.missionTarget, true);
    dv.setUint32(14, st.energy, true);
    dv.setUint32(18, st.steps, true);
    writeStr(pl, 22, 24, st.trainer);
    writeStr(pl, 46, 24, st.pet);
    let activeQ = 0, doneQ = 0;
    for (const q of st.quests.values()) { activeQ++; if (q.done) doneQ++; }
    const aux = (Math.min(15, activeQ) & 0x0f) | ((Math.min(15, doneQ) & 0x0f) << 4);
    const wire = encodePacket({ classId: st.classId, cmd: CMD.RSP_STATUS, aux, payload: pl });
    const decoded = decodePacket(wire);
    if (decoded) this.onPacket(st.mac, decoded);
  }

  emitMissionDone(st, mid, elapsedSec = 5) {
    const pl = new Uint8Array(PAYLOAD_BYTES);
    const d2 = new DataView(pl.buffer);
    d2.setUint32(0, mid >>> 0, true);
    d2.setUint32(4, elapsedSec >>> 0, true);
    writeStr(pl, 8, 24, st.trainer);
    writeStr(pl, 32, 24, st.pet);
    const wire = encodePacket({ classId: st.classId, cmd: CMD.RSP_MISSION_DONE, payload: pl });
    this.onPacket(st.mac, decodePacket(wire));
  }

  emitHandRaise(st, q) {
    const pl = new Uint8Array(PAYLOAD_BYTES);
    const d2 = new DataView(pl.buffer);
    d2.setUint32(0, q.mid >>> 0, true);
    pl[4] = q.slotIdx & 0xff;
    writeStr(pl, 5, 24, st.trainer);
    writeStr(pl, 29, 24, st.pet);
    writeStr(pl, 53, 40, q.title || '老師特別任務');
    const wire = encodePacket({ classId: st.classId, cmd: CMD.RSP_HAND_RAISE, payload: pl });
    this.onPacket(st.mac, decodePacket(wire));
  }

  receiveDownlink(bytes) {
    if (!this.running) return;
    const pkt = decodePacket(bytes);
    if (!pkt) return;
    const dv = new DataView(pkt.payload.buffer, pkt.payload.byteOffset, pkt.payload.byteLength);

    const targets = this.students.filter(st => {
      if (pkt.classId !== 0 && pkt.classId !== st.classId) return false;
      if ((pkt.flags & FLAG.TARGETED) && pkt.targetMac !== 'FF:FF:FF:FF:FF:FF') {
        return pkt.targetMac === st.mac;
      }
      return true;
    });

    switch (pkt.cmd) {
      case CMD.PING: {
        targets.forEach((st, idx) => {
          this.schedule(() => this.emitStatus(st), 80 + idx * 45 + Math.random() * 120);
        });
        break;
      }
      case CMD.LOCK: {
        const mode = pkt.payload[0];
        targets.forEach((st, idx) => {
          st.locked = mode !== LOCK_MODE.NONE;
          this.schedule(() => this.emitStatus(st), 60 + idx * 35);
        });
        break;
      }
      case CMD.MUTE: {
        const m = pkt.payload[0] !== 0;
        targets.forEach((st, idx) => {
          st.muted = m;
          this.schedule(() => this.emitStatus(st), 60 + idx * 35);
        });
        break;
      }
      case CMD.MISSION: {
        const mid = dv.getUint32(0, true);
        const kind = pkt.payload[4];
        const target = Math.max(1, dv.getUint16(5, true));
        const slotIdx = pkt.aux & 0x0f;
        const clearOthers = Boolean(pkt.aux & 0x0100);
        const title = readStr(pkt.payload, 14, 40) || '今日任務';
        targets.forEach((st, idx) => {
          if (clearOthers || mid === 0) st.quests.clear();
          if (mid === 0) {
            st.missionId = 0; st.missionTarget = 0; st.missionProgress = 0; st.missionDone = false;
            this.schedule(() => this.emitStatus(st), 80 + idx * 30);
            return;
          }
          const q = { mid, slotIdx, kind, target, progress: 0, done: false, handRaised: false, title, startedAt: Date.now() };
          st.quests.set(mid, q);
          if (slotIdx === 0 || !st.missionId || clearOthers) {
            st.missionId = mid;
            st.missionTarget = target;
            st.missionProgress = 0;
            st.missionDone = false;
          }
          this.schedule(() => this.emitStatus(st), 80 + idx * 30);

          if (kind === MISSION_KIND.TEACHER_VERIFY) {
            // Simulated students complete physical work and raise hand to wait for teacher approval!
            if (idx < 8) {
              const delayMs = 1200 + idx * 420 + Math.floor(Math.random() * 700);
              this.schedule(() => {
                const cur = st.quests.get(mid);
                if (!cur || cur.done || st.locked) return;
                cur.handRaised = true;
                this.emitHandRaise(st, cur);
              }, delayMs);
            }
          } else {
            const delayMs = 1900 + Math.floor(Math.random() * 6200);
            this.schedule(() => {
              const cur = st.quests.get(mid);
              if (!cur || cur.done || st.locked) return;
              cur.progress = Math.max(1, Math.floor(target / 2));
              if (st.missionId === mid) st.missionProgress = cur.progress;
              this.emitStatus(st);
            }, Math.floor(delayMs * 0.45));
            this.schedule(() => {
              const cur = st.quests.get(mid);
              if (!cur || cur.done || st.locked) return;
              cur.progress = target;
              cur.done = true;
              if (st.missionId === mid) { st.missionProgress = target; st.missionDone = true; }
              st.energy += 40;
              this.emitStatus(st);
              this.emitMissionDone(st, mid, Math.round(delayMs / 1000));
            }, delayMs);
          }
        });
        break;
      }
      case CMD.MISSION_APPROVE: {
        const mid = dv.getUint32(0, true);
        const approve = pkt.payload[4] !== 0;
        targets.forEach((st, idx) => {
          let q = mid ? st.quests.get(mid) : null;
          if (!q && !mid) {
            for (const cand of st.quests.values()) {
              if (!cand.done && cand.kind === MISSION_KIND.TEACHER_VERIFY) { q = cand; break; }
            }
          }
          if (!q || q.done) return;
          if (approve) {
            q.done = true;
            q.handRaised = false;
            q.progress = q.target;
            if (st.missionId === q.mid) { st.missionProgress = q.target; st.missionDone = true; }
            st.energy += 50;
            const elapsed = Math.max(1, Math.round((Date.now() - q.startedAt) / 1000));
            this.schedule(() => {
              this.emitStatus(st);
              this.emitMissionDone(st, q.mid, elapsed);
            }, 60 + idx * 35);
          } else {
            q.handRaised = false;
            this.schedule(() => this.emitStatus(st), 60 + idx * 35);
          }
        });
        break;
      }
      case CMD.AIRDROP: {
        const amt = dv.getUint16(5, true) || 30;
        targets.forEach((st, idx) => {
          st.energy += amt;
          this.schedule(() => this.emitStatus(st), 90 + idx * 35);
        });
        break;
      }
      case CMD.QUIZ: {
        const qid = dv.getUint32(0, true);
        const phase = pkt.payload[4];
        const correctIdx = pkt.payload[5];
        if (qid && phase === 1) {
          targets.forEach(st => {
            if (st.locked) return;
            const ms = 900 + Math.floor(Math.random() * 5200);
            this.schedule(() => {
              // 65% pick correct answer when one is specified
              let choice = Math.floor(Math.random() * 4);
              if (correctIdx < 4 && Math.random() < 0.65) choice = correctIdx;
              const isCorrect = correctIdx === 255 ? 255 : (choice === correctIdx ? 1 : 0);
              const pl = new Uint8Array(PAYLOAD_BYTES);
              const d2 = new DataView(pl.buffer);
              d2.setUint32(0, qid, true);
              pl[4] = choice;
              pl[5] = isCorrect;
              d2.setUint32(6, ms, true);
              writeStr(pl, 10, 24, st.trainer);
              const wire = encodePacket({ classId: st.classId, cmd: CMD.RSP_QUIZ_ANS, payload: pl });
              this.onPacket(st.mac, decodePacket(wire));
            }, ms);
          });
        }
        break;
      }
      case CMD.BOSS_START:
      case CMD.BOSS_SYNC: {
        const bid = dv.getUint32(0, true);
        const phase = pkt.payload[4];
        if (!bid || phase !== 1) {
          if (this.bossInterval) { clearInterval(this.bossInterval); this.bossInterval = null; }
          targets.forEach(st => { st.bossActive = false; });
        } else if (pkt.cmd === CMD.BOSS_START) {
          targets.forEach(st => { st.bossId = bid; st.bossActive = true; });
          if (this.bossInterval) clearInterval(this.bossInterval);
          this.bossInterval = setInterval(() => {
            if (!this.running) return;
            const active = this.students.filter(s => s.bossActive && !s.locked);
            if (!active.length) return;
            // 2-3 students land hits every 350ms
            const hits = 2 + Math.floor(Math.random() * 2);
            for (let i = 0; i < hits; i++) {
              const st = active[Math.floor(Math.random() * active.length)];
              const crit = Math.random() < 0.25;
              const dmg = (24 + st.lv * 2 + Math.floor(Math.random() * 18)) * (crit ? 2 : 1);
              const pl = new Uint8Array(PAYLOAD_BYTES);
              const d2 = new DataView(pl.buffer);
              d2.setUint32(0, bid, true);
              d2.setUint16(4, dmg, true);
              pl[6] = crit ? 1 : 0;
              d2.setUint16(7, st.species, true);
              writeStr(pl, 9, 24, st.trainer);
              const wire = encodePacket({ classId: st.classId, cmd: CMD.RSP_BOSS_HIT, payload: pl });
              this.onPacket(st.mac, decodePacket(wire));
            }
          }, 350);
        }
        break;
      }
      case CMD.SET_CLASS: {
        const newCid = pkt.payload[0];
        if (newCid >= 1 && newCid <= 99) {
          targets.forEach(st => { st.classId = newCid; });
          this.classId = newCid;
        }
        break;
      }
      default:
        break;
    }
  }
}
