import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

import {
  WIRE_BYTES, CMD, LOCK_MODE, MISSION_KIND, REWARD_KIND,
  bytesToHex, hexToBytes, decodePacket,
  buildPing, buildLock, buildMute, buildMission, buildAnnounce,
  buildAirdrop, buildQuiz, buildBoss, buildSetClass, buildClassroomJson,
} from '../../classroom-hub/protocol.js';
import { ClassroomSimulator } from '../../classroom-hub/simulator.js';
import {
  MAX_TITLE_BYTES, MAX_DESC_BYTES, utf8ByteLength, trimToUtf8Bytes,
  makeDefaultCampDays, loadMissionSchedule, saveMissionSchedule,
  exportMissionScheduleJson, importMissionScheduleJson, formatRewardText,
} from '../../classroom-hub/mission-store.js';

const FW_DIR = '/Users/laibaihan/Documents/ChatGPT/blockpoke/Handoff.nosync/BlockPoke-AI-Handoff-20261209/firmware/TamaPoke_Waveshare175G_dev/firmware/TamaPoke';

test('JS protocol.js <-> C++ classroom_core.h byte-for-byte parity, lock/RTC/NFC/PIN, quiz, boss & Plan C JSON', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'bp-classroom-test-'));
  try {
    const cpp = `
#include "classroom_core.h"
#include "quest_core.h"
#include <cassert>
#include <cstdio>
#include <cstring>
#include <string>
#include <iostream>

static bool parseHex(const std::string &h, uint8_t *out, size_t n) {
  if (h.size() != n * 2) return false;
  auto hv = [](char c) -> int {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
  };
  for (size_t i = 0; i < n; ++i) {
    int a = hv(h[2 * i]), b = hv(h[2 * i + 1]);
    if (a < 0 || b < 0) return false;
    out[i] = uint8_t((a << 4) | b);
  }
  return true;
}

static std::string toHex(const uint8_t *b, size_t n) {
  static const char H[] = "0123456789abcdef";
  std::string s; s.reserve(n * 2);
  for (size_t i = 0; i < n; ++i) { s.push_back(H[b[i] >> 4]); s.push_back(H[b[i] & 0xf]); }
  return s;
}

int main() {
  // 1. Verify Teacher NFC Unlock token parsing in quest_core.h
  assert(Quest::token(reinterpret_cast<const uint8_t*>("BP-UNLOCK"), 9) == Quest::TEACHER_UNLOCK);
  assert(Quest::token(reinterpret_cast<const uint8_t*>("TPQ1:UNLOCK"), 11) == Quest::TEACHER_UNLOCK);
  assert(Quest::token(reinterpret_cast<const uint8_t*>("TPQ1:01"), 7) == 0);
  assert(Quest::token(reinterpret_cast<const uint8_t*>("WRONG"), 5) == Quest::NONE);

  Classroom::Engine eng;
  eng.load();
  const uint8_t selfMac[6] = {0xAA, 0xBB, 0xCC, 0x01, 0x02, 0x03};
  const uint8_t teacherMac[6] = {0x11, 0x22, 0x33, 0x44, 0x55, 0x66};
  eng.setSelfMac(selfMac);
  assert(eng.rec.classId == 1);
  assert(eng.rec.teacherPin == 2468);
  assert(!eng.isLocked());

  uint32_t rtcNow = 1797930000u;
  uint32_t nowMs = 10000u;

  std::string line;
  while (std::getline(std::cin, line)) {
    if (line.rfind("PKT ", 0) == 0) {
      uint8_t raw[Classroom::WIRE_BYTES];
      assert(parseHex(line.substr(4), raw, Classroom::WIRE_BYTES));
      Classroom::Packet pkt;
      assert(Classroom::decode(raw, Classroom::WIRE_BYTES, pkt));
      // Re-encode must be 100% byte-for-byte identical!
      uint8_t re[Classroom::WIRE_BYTES];
      Classroom::encode(pkt, re);
      assert(memcmp(raw, re, Classroom::WIRE_BYTES) == 0);

      auto ev = eng.applyDownlink(teacherMac, pkt, rtcNow, nowMs);
      if (pkt.cmd == Classroom::CMD_PING) {
        auto st = eng.makeStatusPacket(88, false, false, 25, 14, 120, 450, "小智", "皮卡丘");
        uint8_t out[Classroom::WIRE_BYTES];
        Classroom::encode(st, out);
        std::cout << "STATUS " << toHex(out, Classroom::WIRE_BYTES) << "\\n";
      } else if (pkt.cmd == Classroom::CMD_LOCK) {
        std::cout << "LOCKED " << (eng.isLocked() ? 1 : 0) << " MODE " << int(eng.rec.lockMode)
                  << " REM " << eng.lockRemainingSec(rtcNow, nowMs) << "\\n";
      } else if (pkt.cmd == Classroom::CMD_MUTE) {
        std::cout << "MUTED " << (eng.isMuted() ? 1 : 0) << "\\n";
      } else if (pkt.cmd == Classroom::CMD_MISSION) {
        auto ev2 = eng.recordAction(Classroom::MK_STEPS, 150, rtcNow, nowMs + 5000u);
        assert(ev2.missionJustDone);
        auto donePkt = eng.makeMissionDonePacket(rtcNow + 7u, nowMs + 7000u, "小智", "皮卡丘");
        uint8_t out[Classroom::WIRE_BYTES];
        Classroom::encode(donePkt, out);
        std::cout << "MDONE " << toHex(out, Classroom::WIRE_BYTES) << "\\n";
      } else if (pkt.cmd == Classroom::CMD_QUIZ) {
        Classroom::Packet qOut;
        Classroom::EventFlags qEv{};
        assert(eng.answerQuiz(1, nowMs + 1234u, qOut, "小智", qEv));
        assert(qEv.reward.valid && qEv.reward.amount == 30);
        uint8_t out[Classroom::WIRE_BYTES];
        Classroom::encode(qOut, out);
        std::cout << "QANS " << toHex(out, Classroom::WIRE_BYTES) << "\\n";
      } else if (pkt.cmd == Classroom::CMD_BOSS_START) {
        Classroom::Packet bOut;
        assert(eng.attackBoss(14, true, nowMs + 300u, 42u, bOut, 25, "小智"));
        uint8_t out[Classroom::WIRE_BYTES];
        Classroom::encode(bOut, out);
        std::cout << "BHIT " << toHex(out, Classroom::WIRE_BYTES) << "\\n";
      } else if (pkt.cmd == Classroom::CMD_SET_CLASS) {
        std::cout << "CFG " << int(eng.rec.classId) << " " << eng.rec.teacherPin << " " << eng.rec.wifiFeedUrl << "\\n";
      } else if (pkt.cmd == Classroom::CMD_AIRDROP) {
        std::cout << "DROP " << (ev.reward.valid ? 1 : 0) << " " << int(ev.reward.kind) << " " << ev.reward.amount << "\\n";
      } else if (pkt.cmd == Classroom::CMD_ANNOUNCE) {
        std::cout << "ANN " << (eng.announce.active ? 1 : 0) << " " << eng.announce.title << "\\n";
      }
    } else if (line == "TEST_UNLOCKS") {
      // Timed lock expiry via RTC
      eng.rec.lockMode = Classroom::LOCK_TIMED;
      eng.rec.unlockEpoch = rtcNow + 60u;
      assert(!eng.tick(rtcNow + 59u, nowMs));
      assert(eng.isLocked());
      assert(eng.tick(rtcNow + 60u, nowMs));
      assert(!eng.isLocked());

      // NFC emergency unlock
      eng.rec.lockMode = Classroom::LOCK_MANUAL;
      assert(eng.tryNfcUnlock());
      assert(!eng.isLocked());

      // Hidden 5-tap + 4-digit PIN unlock (PIN was changed to 9527)
      eng.rec.lockMode = Classroom::LOCK_MANUAL;
      for (int i = 0; i < 5; ++i) eng.tapLockIcon(nowMs + uint32_t(i * 100));
      assert(eng.pinOpen);
      // Wrong PIN fails
      assert(eng.pushPinDigit('1', nowMs + 600) == 0);
      assert(eng.pushPinDigit('1', nowMs + 700) == 0);
      assert(eng.pushPinDigit('1', nowMs + 800) == 0);
      assert(eng.pushPinDigit('1', nowMs + 900) == -1);
      assert(eng.isLocked());
      // Correct PIN (9527) unlocks!
      assert(eng.pushPinDigit('9', nowMs + 1000) == 0);
      assert(eng.pushPinDigit('5', nowMs + 1100) == 0);
      assert(eng.pushPinDigit('2', nowMs + 1200) == 0);
      assert(eng.pushPinDigit('7', nowMs + 1300) == 1);
      assert(!eng.isLocked());
      std::cout << "UNLOCKS_OK\\n";
    } else if (line.rfind("JSON ", 0) == 0) {
      auto ev = eng.applyWifiJson(line.substr(5).c_str(), rtcNow, nowMs);
      std::cout << "JSON_OK locked=" << (eng.isLocked() ? 1 : 0) << " muted=" << (eng.isMuted() ? 1 : 0)
                << " mid=" << eng.rec.lastMissionId << " sync=" << (ev.timeSynced ? 1 : 0) << "\\n";
    }
  }
  return 0;
}
`;
    const src = join(dir, 'test_classroom.cpp');
    const bin = join(dir, 'test_classroom');
    await writeFile(src, cpp);
    execFileSync('c++', ['-std=c++17', '-Wall', '-Wextra', '-fsanitize=address,undefined', `-I${FW_DIR}`, src, '-o', bin], { stdio: 'inherit' });

    const rtcNow = 1797930000;
    const planCJson = JSON.stringify(buildClassroomJson({
      classId: 7,
      lockMode: LOCK_MODE.MANUAL,
      lockReason: 'Wi-Fi 同步上課中',
      muted: true,
      mission: { missionId: 777, kind: MISSION_KIND.CHECKIN, target: 1, rewardKind: REWARD_KIND.ENERGY, rewardAmount: 50, title: '雲端打卡', desc: 'Wi-Fi 同步' },
    }));

    const scriptLines = [
      `PKT ${bytesToHex(buildPing({ classId: 1, seq: 1, epoch: rtcNow }))}`,
      `PKT ${bytesToHex(buildLock({ classId: 1, seq: 2, mode: LOCK_MODE.TIMED, unlockEpoch: rtcNow + 900, nowEpoch: rtcNow, durationSec: 900, reason: '上課專心！' }))}`,
      `PKT ${bytesToHex(buildMute({ classId: 1, seq: 3, muted: true }))}`,
      `PKT ${bytesToHex(buildMission({ classId: 1, seq: 4, missionId: 42, kind: MISSION_KIND.STEPS, target: 150, rewardKind: REWARD_KIND.ENERGY, rewardAmount: 60, title: '走 150 步', desc: '動一動！' }))}`,
      `PKT ${bytesToHex(buildQuiz({ classId: 1, seq: 5, quizId: 88, phase: 1, correctIdx: 1, rewardEnergy: 30, durationSec: 30, question: '水剋哪一屬性？' }))}`,
      `PKT ${bytesToHex(buildBoss({ classId: 1, seq: 6, isStart: true, bossId: 99, phase: 1, species: 150, maxHp: 6000, curHp: 6000, rewardEnergy: 80, title: '超夢降臨！' }))}`,
      `PKT ${bytesToHex(buildAirdrop({ classId: 1, seq: 7, dropId: 501, rewardKind: REWARD_KIND.BOOK, amount: 2, message: '送你急凍光線！' }))}`,
      `PKT ${bytesToHex(buildAnnounce({ classId: 1, seq: 8, durationSec: 15, title: '集合通知', body: '五分鐘後集合' }))}`,
      `PKT ${bytesToHex(buildSetClass({ classId: 1, seq: 9, newClassId: 7, newPin: 9527, wifiFeedUrl: 'https://blockplanetcamp.com/c.json' }))}`,
      'TEST_UNLOCKS',
      `JSON ${planCJson}`,
    ].join('\n') + '\n';

    const out = execFileSync(bin, { input: scriptLines, encoding: 'utf8' }).trim().split('\n');
    const map = Object.fromEntries(out.map(l => {
      const i = l.indexOf(' ');
      return i < 0 ? [l, ''] : [l.slice(0, i), l.slice(i + 1)];
    }));

    // Verify JS decodes every single C++-encoded uplink packet cleanly!
    const statusPkt = decodePacket(hexToBytes(map.STATUS));
    assert.equal(statusPkt.cmd, CMD.RSP_STATUS);
    assert.equal(statusPkt.parsed.batPct, 88);
    assert.equal(statusPkt.parsed.speciesId, 25);
    assert.equal(statusPkt.parsed.level, 14);
    assert.equal(statusPkt.parsed.trainerName, '小智');
    assert.equal(statusPkt.parsed.petName, '皮卡丘');

    assert.equal(map.LOCKED, '1 MODE 2 REM 900');
    assert.equal(map.MUTED, '1');

    const mdonePkt = decodePacket(hexToBytes(map.MDONE));
    assert.equal(mdonePkt.cmd, CMD.RSP_MISSION_DONE);
    assert.equal(mdonePkt.parsed.missionId, 42);
    assert.equal(mdonePkt.parsed.trainerName, '小智');

    const qansPkt = decodePacket(hexToBytes(map.QANS));
    assert.equal(qansPkt.cmd, CMD.RSP_QUIZ_ANS);
    assert.equal(qansPkt.parsed.quizId, 88);
    assert.equal(qansPkt.parsed.choice, 1);
    assert.equal(qansPkt.parsed.correct, 1);

    const bhitPkt = decodePacket(hexToBytes(map.BHIT));
    assert.equal(bhitPkt.cmd, CMD.RSP_BOSS_HIT);
    assert.equal(bhitPkt.parsed.bossId, 99);
    assert.equal(bhitPkt.parsed.crit, true);
    assert.ok(bhitPkt.parsed.damage >= 30);

    assert.equal(map.DROP, '1 1 2');
    assert.equal(map.ANN, '1 集合通知');
    assert.equal(map.CFG, '7 9527 https://blockplanetcamp.com/c.json');
    assert.ok('UNLOCKS_OK' in map);
    assert.equal(map.JSON_OK, 'locked=1 muted=1 mid=777 sync=1');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('12-student live simulator responds to PING and LOCK over real BPC1 packets', async () => {
  const seen = new Map();
  const sim = new ClassroomSimulator({
    onPacket: (mac, pkt) => {
      if (pkt.cmd === CMD.RSP_STATUS) seen.set(mac, pkt.parsed);
    },
  });
  sim.start(1);
  sim.receiveDownlink(buildPing({ classId: 1, seq: 1 }));
  await new Promise(r => setTimeout(r, 850));
  assert.equal(seen.size, 12);

  sim.receiveDownlink(buildLock({ classId: 1, seq: 2, mode: LOCK_MODE.MANUAL }));
  await new Promise(r => setTimeout(r, 600));
  assert.ok([...seen.values()].every(s => s.locked === true));
  sim.stop();
});

test('editable 5-day camp mission schedule fits BPC1 UTF-8 limits, persists edits, and round-trips JSON export/import', () => {
  const defaults = makeDefaultCampDays();
  assert.equal(defaults.length, 5);
  for (const day of defaults) {
    assert.ok(day.missions.length >= 4, `${day.label} should have at least 4 preset missions`);
    for (const m of day.missions) {
      assert.ok(utf8ByteLength(m.title) <= MAX_TITLE_BYTES, `Title too long in bytes: ${m.title}`);
      assert.ok(utf8ByteLength(m.desc) <= MAX_DESC_BYTES, `Desc too long in bytes: ${m.desc}`);
      // Must encode cleanly into a 128B BPC1 packet without throwing
      const pkt = buildMission({ classId: 1, seq: 1, missionId: 101, ...m });
      assert.equal(pkt.length, WIRE_BYTES);
    }
  }

  // Simulate editing Day 1 name/theme + editing an item + adding Day 6 + saving to localStorage mock
  const mem = new Map();
  const mockStorage = {
    getItem: k => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };
  const edited = makeDefaultCampDays();
  edited[0].label = '第一天上午';
  edited[0].theme = '暖身相見歡';
  edited[0].missions[0].title = '營隊超級報到打卡';
  edited[0].missions[0].rewardKind = REWARD_KIND.BOOK;
  edited[0].missions[0].rewardAmount = 10;
  edited[0].missions[0].durationMin = 15;
  edited.push({ id: 'day-6', label: 'Day 6', theme: '彩蛋加碼日', missions: [] });

  saveMissionSchedule(edited, mockStorage);
  const reloaded = loadMissionSchedule(mockStorage);
  assert.equal(reloaded.length, 6);
  assert.equal(reloaded[0].label, '第一天上午');
  assert.equal(reloaded[0].theme, '暖身相見歡');
  assert.equal(reloaded[0].missions[0].title, '營隊超級報到打卡');
  assert.equal(reloaded[0].missions[0].rewardKind, REWARD_KIND.BOOK);
  assert.equal(reloaded[0].missions[0].rewardAmount, 10);
  assert.equal(reloaded[0].missions[0].durationMin, 15);
  assert.match(formatRewardText(REWARD_KIND.BOOK, 10), /TM11 流星群/);

  // Export & re-import round trip
  const json = exportMissionScheduleJson(reloaded);
  const imported = importMissionScheduleJson(json);
  assert.equal(imported.length, 6);
  assert.equal(imported[0].missions[0].title, '營隊超級報到打卡');
  assert.throws(() => importMissionScheduleJson('{}'));

  // Multi-byte UTF-8 trimming never splits a Chinese character
  const trimmed = trimToUtf8Bytes('超長的一句繁體中文任務標題測試測試測試', MAX_TITLE_BYTES);
  assert.ok(utf8ByteLength(trimmed) <= MAX_TITLE_BYTES);
  assert.ok(!trimmed.includes('\uFFFD'));
});
