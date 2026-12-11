#pragma once
#include <stdint.h>
#include <stddef.h>
#include <string.h>

// ============================================================================
// BlockPoke ESP-NOW 3-in-1 Companion Protocol (CoopNet — 64 bytes, CRC32)
// Multiplexes seamlessly alongside LinkGame (240B) on ESP-NOW channel 6:
//   - Wireless Co-op World Boss Raid (RaidHost / RaidJoin / RaidMove / RaidTurn)
//   - Wireless Home Friend Visit (VisitBeacon / VisitAck)
// ============================================================================
namespace CoopNet {

constexpr uint32_t MAGIC = 0x31435054u; // "TPC1"
constexpr size_t WIRE_BYTES = 64;
constexpr uint32_t RETRY_MS = 450, TIMEOUT_MS = 12000;

enum Type : uint8_t {
  VisitBeacon = 1,
  VisitAck = 2,
  RaidHost = 3,
  RaidJoin = 4,
  RaidMove = 5,
  RaidTurn = 6
};

enum Mode : uint8_t { Idle = 0, Visiting, RaidHosting, RaidJoining, RaidSynced };

struct Packet {
  Type type = VisitBeacon;
  uint8_t bossIdx = 0;
  uint8_t species = 25;
  uint8_t giftOrCombo = 0;
  uint16_t level = 1;
  uint16_t moveId = 0;
  uint16_t bossHp = 0;
  uint16_t teamHp = 0;
  uint16_t dmgDealt = 0;
  uint8_t comboGauge = 0;
  uint8_t turnNo = 0;
  uint32_t session = 0;
  char name[12] = {};
};

inline void put16(uint8_t *p, uint16_t v) { p[0] = uint8_t(v); p[1] = uint8_t(v >> 8); }
inline uint16_t get16(const uint8_t *p) { return uint16_t(p[0]) | (uint16_t(p[1]) << 8); }
inline void put32(uint8_t *p, uint32_t v) { for (int i = 0; i < 4; ++i) p[i] = uint8_t(v >> (i * 8)); }
inline uint32_t get32(const uint8_t *p) { uint32_t v = 0; for (int i = 0; i < 4; ++i) v |= uint32_t(p[i]) << (i * 8); return v; }
inline uint32_t crc32(const uint8_t *p, size_t n) {
  uint32_t c = ~0u;
  while (n--) { c ^= *p++; for (int i = 0; i < 8; ++i) c = (c >> 1) ^ ((c & 1) ? 0xedb88320u : 0); }
  return ~c;
}

inline void encode(const Packet &pk, uint8_t out[WIRE_BYTES]) {
  memset(out, 0, WIRE_BYTES);
  put32(out + 0, MAGIC);
  out[4] = 1; // version
  out[5] = uint8_t(pk.type);
  out[6] = pk.bossIdx;
  out[7] = pk.species;
  out[8] = pk.giftOrCombo;
  out[9] = pk.comboGauge;
  out[10] = pk.turnNo;
  put16(out + 12, pk.level);
  put16(out + 14, pk.moveId);
  put16(out + 16, pk.bossHp);
  put16(out + 18, pk.teamHp);
  put16(out + 20, pk.dmgDealt);
  put32(out + 24, pk.session);
  memcpy(out + 28, pk.name, 12);
  put32(out + 60, crc32(out, 60));
}

inline bool decode(const uint8_t *in, size_t n, Packet &pk) {
  if (!in || n != WIRE_BYTES || get32(in) != MAGIC || in[4] != 1) return false;
  if (in[5] < VisitBeacon || in[5] > RaidTurn) return false;
  if (get32(in + 60) != crc32(in, 60)) return false;
  pk = {};
  pk.type = Type(in[5]);
  pk.bossIdx = in[6];
  pk.species = in[7];
  pk.giftOrCombo = in[8];
  pk.comboGauge = in[9];
  pk.turnNo = in[10];
  pk.level = get16(in + 12);
  pk.moveId = get16(in + 14);
  pk.bossHp = get16(in + 16);
  pk.teamHp = get16(in + 18);
  pk.dmgDealt = get16(in + 20);
  pk.session = get32(in + 24);
  memcpy(pk.name, in + 28, 11);
  pk.name[11] = 0;
  return pk.species >= 1 && pk.species <= 151;
}

using SendFn = void (*)(void *ctx, const uint8_t *destMac, const Packet &p);

struct Session {
  Mode mode = Idle;
  uint8_t peerMac[6] = {};
  bool hasPeer = false;
  uint32_t sessionId = 0, lastTx = 0, lastRx = 0;
  uint8_t localSpecies = 25, peerSpecies = 0;
  uint16_t localLevel = 1, peerLevel = 1;
  uint8_t bossIdx = 0, peerGift = 0;
  char localName[12] = {}, peerName[12] = {};
  uint16_t localMove = 0, peerMove = 0;
  bool visitComplete = false;
  bool turnResultReady = false;
  Packet lastTurnResult = {};
  SendFn sendFn = nullptr;
  void *sendCtx = nullptr;

  void bind(SendFn fn, void *ctx) { sendFn = fn; sendCtx = ctx; }

  void reset() {
    auto fn = sendFn; auto ctx = sendCtx;
    *this = Session{};
    sendFn = fn; sendCtx = ctx;
  }

  void setIdentity(uint8_t sp, uint16_t lv, const char *nm) {
    localSpecies = (sp >= 1 && sp <= 151) ? sp : 25;
    localLevel = lv ? lv : 1;
    memset(localName, 0, sizeof localName);
    if (nm && nm[0]) strncpy(localName, nm, 11);
    else strncpy(localName, "好朋友", 11);
  }

  void emit(const Packet &p, bool broadcast) {
    static const uint8_t bcast[6] = {255, 255, 255, 255, 255, 255};
    if (sendFn) sendFn(sendCtx, broadcast ? bcast : peerMac, p);
  }

  // Start wireless Home Visit beacon (two boards near each other auto-exchange partners!)
  void startVisit(uint32_t sid, uint32_t now) {
    uint8_t sp = localSpecies; uint16_t lv = localLevel; char nm[12]; memcpy(nm, localName, 12);
    reset(); setIdentity(sp, lv, nm);
    mode = Visiting; sessionId = sid ? sid : 1; lastTx = now - RETRY_MS; lastRx = now;
  }

  // Start wireless Co-op Raid Host or Guest
  void startRaidHost(uint8_t boss, uint32_t sid, uint32_t now) {
    uint8_t sp = localSpecies; uint16_t lv = localLevel; char nm[12]; memcpy(nm, localName, 12);
    reset(); setIdentity(sp, lv, nm);
    mode = RaidHosting; bossIdx = boss; sessionId = sid ? sid : 1; lastTx = now - RETRY_MS; lastRx = now;
  }
  void startRaidJoin(uint32_t now) {
    uint8_t sp = localSpecies; uint16_t lv = localLevel; char nm[12]; memcpy(nm, localName, 12);
    reset(); setIdentity(sp, lv, nm);
    mode = RaidJoining; lastTx = now - RETRY_MS; lastRx = now;
  }

  void sendRaidMove(uint16_t moveId, uint32_t now) {
    if (mode != RaidSynced || !hasPeer) return;
    localMove = moveId;
    Packet p; p.type = RaidMove; p.session = sessionId; p.species = localSpecies; p.moveId = moveId;
    emit(p, false); lastTx = now;
  }

  void broadcastRaidTurn(uint16_t bossHp, uint16_t teamHp, uint16_t dmg, uint8_t combo, uint8_t gauge, uint8_t turnNo) {
    Packet p; p.type = RaidTurn; p.session = sessionId; p.species = localSpecies;
    p.bossHp = bossHp; p.teamHp = teamHp; p.dmgDealt = dmg; p.giftOrCombo = combo; p.comboGauge = gauge; p.turnNo = turnNo;
    lastTurnResult = p; localMove = 0; peerMove = 0;
    if (hasPeer) emit(p, false);
  }

  void tick(uint32_t now) {
    if (mode == Idle) return;
    if (uint32_t(now - lastTx) < RETRY_MS) return;
    lastTx = now;
    if (mode == Visiting && !visitComplete) {
      Packet p; p.type = VisitBeacon; p.session = sessionId; p.species = localSpecies;
      p.level = localLevel; p.giftOrCombo = 1; memcpy(p.name, localName, 12);
      emit(p, true);
    } else if (mode == RaidHosting && !hasPeer) {
      Packet p; p.type = RaidHost; p.session = sessionId; p.bossIdx = bossIdx;
      p.species = localSpecies; p.level = localLevel; memcpy(p.name, localName, 12);
      emit(p, true);
    } else if (mode == RaidSynced && localMove && hasPeer) {
      Packet p; p.type = RaidMove; p.session = sessionId; p.species = localSpecies; p.moveId = localMove;
      emit(p, false);
    }
  }

  void receive(const uint8_t *fromMac, const Packet &p, uint32_t now) {
    if (mode == Idle || !fromMac) return;
    lastRx = now;
    if (mode == Visiting && (p.type == VisitBeacon || p.type == VisitAck)) {
      memcpy(peerMac, fromMac, 6); hasPeer = true;
      peerSpecies = p.species; peerLevel = p.level; peerGift = p.giftOrCombo;
      memcpy(peerName, p.name, 12);
      if (p.type == VisitBeacon) {
        Packet ack; ack.type = VisitAck; ack.session = p.session; ack.species = localSpecies;
        ack.level = localLevel; ack.giftOrCombo = 1; memcpy(ack.name, localName, 12);
        emit(ack, false);
      }
      visitComplete = true;
      return;
    }
    if (mode == RaidJoining && p.type == RaidHost && !hasPeer) {
      memcpy(peerMac, fromMac, 6); hasPeer = true;
      sessionId = p.session; bossIdx = p.bossIdx; peerSpecies = p.species; peerLevel = p.level;
      memcpy(peerName, p.name, 12);
      Packet j; j.type = RaidJoin; j.session = sessionId; j.bossIdx = bossIdx;
      j.species = localSpecies; j.level = localLevel; memcpy(j.name, localName, 12);
      emit(j, false);
      mode = RaidSynced;
      return;
    }
    if (mode == RaidHosting && p.type == RaidJoin && p.session == sessionId && !hasPeer) {
      memcpy(peerMac, fromMac, 6); hasPeer = true;
      peerSpecies = p.species; peerLevel = p.level; memcpy(peerName, p.name, 12);
      mode = RaidSynced;
      return;
    }
    if (mode == RaidSynced && hasPeer && memcmp(fromMac, peerMac, 6) == 0 && p.session == sessionId) {
      if (p.type == RaidMove && p.moveId) peerMove = p.moveId;
      else if (p.type == RaidTurn) { lastTurnResult = p; turnResultReady = true; localMove = 0; peerMove = 0; }
    }
  }
};

} // namespace CoopNet
