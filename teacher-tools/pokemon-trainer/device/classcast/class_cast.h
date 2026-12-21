#pragma once
#include <stdint.h>
#include <stddef.h>
#include <string.h>

// ============================================================================
// BlockPoke classroom broadcast (ClassCast - "TPB1", 200-byte frames, CRC32)
// A teacher handheld broadcasts a 1-bit "clue card" on ESP-NOW channel 6;
// every listening handheld assembles it and answers with its trainer name.
// Frames are told apart from LinkGame (240 B) and CoopNet (64 B) by length.
// Pure C++: no Arduino dependency, so the whole protocol runs in host tests.
// ============================================================================
namespace ClassCast {

constexpr uint32_t MAGIC = 0x31425054u; // "TPB1"
constexpr size_t WIRE_BYTES = 200, HEADER_BYTES = 28, DATA_BYTES = 168;
constexpr unsigned PAGE_W = 200, PAGE_H = 80, MAX_PAGES = 3;
constexpr size_t PAGE_BYTES = PAGE_W * PAGE_H / 8; // 2000, LSB-first, row-major
constexpr size_t MAX_BYTES = PAGE_BYTES * MAX_PAGES; // 6000
constexpr unsigned MAX_CHUNKS = 36;                  // ceil(6000 / 168)
constexpr size_t NAME_BYTES = 32;
constexpr unsigned ROSTER_MAX = 48;

constexpr uint32_t CHUNK_GAP_MS = 14, CYCLE_GAP_MS = 90;
constexpr uint32_t LISTEN_MS = 180000, STALL_MS = 20000, LINGER_MS = 3000, DONE_MAX_MS = 15000;

enum Type : uint8_t { Chunk = 1, Ack = 2 };

// One clue card. castId names it; issued (teacher PC clock, seconds) orders it.
struct Card {
  uint32_t castId = 0, issued = 0, crc = 0;
  uint16_t bytes = 0;
  uint8_t pages = 0, day = 0;
};

struct Packet {
  Type type = Chunk;
  uint8_t pages = 0, day = 0, index = 0, count = 0, dataLen = 0;
  uint16_t total = 0;
  uint32_t castId = 0, issued = 0, imageCrc = 0;
  uint8_t data[DATA_BYTES] = {};
};

inline void put16(uint8_t *p, uint16_t v) { p[0] = uint8_t(v); p[1] = uint8_t(v >> 8); }
inline uint16_t get16(const uint8_t *p) { return uint16_t(p[0] | (uint16_t(p[1]) << 8)); }
inline void put32(uint8_t *p, uint32_t v) { for (int i = 0; i < 4; ++i) p[i] = uint8_t(v >> (i * 8)); }
inline uint32_t get32(const uint8_t *p) { uint32_t v = 0; for (int i = 0; i < 4; ++i) v |= uint32_t(p[i]) << (i * 8); return v; }
inline uint32_t crc32(const uint8_t *p, size_t n) {
  uint32_t c = ~0u;
  while (n--) { c ^= *p++; for (int i = 0; i < 8; ++i) c = (c >> 1) ^ ((c & 1) ? 0xedb88320u : 0); }
  return ~c;
}

inline unsigned chunkCount(size_t total) { return unsigned((total + DATA_BYTES - 1) / DATA_BYTES); }
inline size_t chunkLen(size_t total, unsigned index) {
  size_t at = size_t(index) * DATA_BYTES;
  return at >= total ? 0 : (total - at < DATA_BYTES ? total - at : DATA_BYTES);
}
inline bool cardShapeOk(const Card &c) {
  return c.castId && c.pages >= 1 && c.pages <= MAX_PAGES && c.bytes == c.pages * PAGE_BYTES && c.day <= 9;
}

inline void encode(const Packet &pk, uint8_t out[WIRE_BYTES]) {
  memset(out, 0, WIRE_BYTES);
  put32(out + 0, MAGIC);
  out[4] = 1; // version
  out[5] = uint8_t(pk.type);
  out[6] = pk.pages;
  out[7] = pk.day;
  put32(out + 8, pk.castId);
  put32(out + 12, pk.issued);
  put32(out + 16, pk.imageCrc);
  put16(out + 20, pk.total);
  out[22] = pk.index;
  out[23] = pk.count;
  out[24] = pk.dataLen;
  memcpy(out + HEADER_BYTES, pk.data, pk.dataLen <= DATA_BYTES ? pk.dataLen : DATA_BYTES);
  put32(out + WIRE_BYTES - 4, crc32(out, WIRE_BYTES - 4));
}

// Rejects anything that is not a well-formed frame of this exact protocol
// version; a decoded Chunk is always safe to copy into a MAX_BYTES buffer.
inline bool decode(const uint8_t *in, size_t n, Packet &pk) {
  if (!in || n != WIRE_BYTES || get32(in) != MAGIC || in[4] != 1) return false;
  if (get32(in + WIRE_BYTES - 4) != crc32(in, WIRE_BYTES - 4)) return false;
  if (in[25] || in[26] || in[27]) return false;
  pk.type = Type(in[5]);
  pk.pages = in[6];
  pk.day = in[7];
  pk.castId = get32(in + 8);
  pk.issued = get32(in + 12);
  pk.imageCrc = get32(in + 16);
  pk.total = get16(in + 20);
  pk.index = in[22];
  pk.count = in[23];
  pk.dataLen = in[24];
  if (!pk.castId || pk.dataLen > DATA_BYTES) return false;
  if (pk.type == Chunk) {
    if (pk.pages < 1 || pk.pages > MAX_PAGES || pk.day > 9) return false;
    if (pk.total != pk.pages * PAGE_BYTES || pk.count != chunkCount(pk.total)) return false;
    if (pk.index >= pk.count || pk.dataLen != chunkLen(pk.total, pk.index)) return false;
  } else if (pk.type == Ack) {
    if (pk.pages || pk.day || pk.total || pk.index || pk.count || pk.dataLen > NAME_BYTES) return false;
  } else {
    return false;
  }
  memset(pk.data, 0, DATA_BYTES);
  memcpy(pk.data, in + HEADER_BYTES, pk.dataLen);
  return true;
}

// ---------------------------------------------------------------------------
// Receiver: a student handheld waiting on the mission screen.
// ---------------------------------------------------------------------------
class Receiver {
public:
  enum State : uint8_t { Idle, Listening, Receiving, Complete, Current, TimedOut };
  using SendFn = void (*)(void *, const Packet &);

  State state = Idle;
  Card incoming;
  uint8_t got = 0, count = 0;

  void bind(SendFn fn, void *ctx) { send = fn; sendCtx = ctx; }
  void setName(const uint8_t *utf8, size_t len) {
    nameLen = uint8_t(len > NAME_BYTES ? NAME_BYTES : len);
    if (nameLen) memcpy(name, utf8, nameLen);
  }
  // The card this handheld already shows (castId 0 = none).
  void setHeld(const Card &c) { held = c; }

  // work must hold MAX_BYTES and stay valid until the next listen()/cancel().
  bool listen(uint8_t *workBuffer, uint32_t now) {
    if (!workBuffer) return false;
    work = workBuffer;
    state = Listening;
    incoming = Card();
    mask = 0; got = count = 0;
    fresh = false; ackPending = false; acksSent = 0; burstLeft = 0;
    startedAt = lastHeard = doneAt = now;
    return true;
  }
  void cancel() { state = Idle; ackPending = false; fresh = false; }

  void receive(const Packet &p, uint32_t now, uint32_t rng) {
    if (p.type != Chunk || state == Idle || state == TimedOut || !work) return;
    if (held.castId && p.castId == held.castId) { // already on screen: just answer the roll call
      lastHeard = now;
      if (state == Listening || state == Receiving) { state = Current; doneAt = now; }
      requestAck(p.castId, now, rng);
      return;
    }
    if (held.castId && p.issued < held.issued) return; // an older card being re-shared
    if (state == Complete) return;                     // caller has not collected this one yet
    if (state != Receiving || p.castId != incoming.castId) {
      if (state == Receiving && p.issued < incoming.issued) return;
      incoming.castId = p.castId; incoming.issued = p.issued; incoming.crc = p.imageCrc;
      incoming.bytes = p.total; incoming.pages = p.pages; incoming.day = p.day;
      mask = 0; got = 0; count = p.count;
      state = Receiving;
    } else if (p.total != incoming.bytes || p.imageCrc != incoming.crc || p.issued != incoming.issued ||
               p.pages != incoming.pages || p.day != incoming.day) {
      return; // same id, different card: never mix chunks
    }
    lastHeard = now;
    const uint64_t bit = uint64_t(1) << p.index;
    if (!(mask & bit)) {
      memcpy(work + size_t(p.index) * DATA_BYTES, p.data, p.dataLen);
      mask |= bit; ++got;
    }
    if (got != count) return;
    if (crc32(work, incoming.bytes) != incoming.crc) { mask = 0; got = 0; return; } // rebuild from scratch
    state = Complete; fresh = true; doneAt = now;
    requestAck(incoming.castId, now, rng);
  }

  void tick(uint32_t now) {
    if (state == Listening && uint32_t(now - startedAt) >= LISTEN_MS) state = TimedOut;
    if (state == Receiving && uint32_t(now - lastHeard) >= STALL_MS) state = TimedOut;
    if (!ackPending || int32_t(now - ackAt) < 0) return;
    ackPending = false;
    if (send) {
      Packet a;
      a.type = Ack; a.castId = ackCast; a.dataLen = nameLen;
      memcpy(a.data, name, nameLen);
      send(sendCtx, a);
    }
    ++acksSent; lastAck = now;
    if (burstLeft && --burstLeft) { ackPending = true; ackAt = now + 420 + (jitter = jitter * 1103515245u + 12345u) % 380; }
  }

  // True exactly once per newly completed card; copy work -> card then setHeld().
  bool takeCompleted(Card &out) {
    if (state != Complete || !fresh) return false;
    fresh = false; out = incoming;
    return true;
  }
  // The radio may be switched off again.
  bool finished(uint32_t now) const {
    if (state == Idle || state == TimedOut) return true;
    if (state != Complete && state != Current) return false;
    if (fresh) return false;
    if (uint32_t(now - doneAt) >= DONE_MAX_MS) return true;
    return !ackPending && uint32_t(now - lastHeard) >= LINGER_MS;
  }

private:
  void requestAck(uint32_t castId, uint32_t now, uint32_t rng) {
    if (ackPending) return;
    if (acksSent == 0) { burstLeft = 3; }                                 // first answer: three tries
    else if (burstLeft || acksSent >= 12 || uint32_t(now - lastAck) < 2000) return; // later: at most one every 2 s
    else burstLeft = 1;
    ackCast = castId; jitter = rng ? rng : 1;
    ackPending = true; ackAt = now + 60 + rng % 640; // spread 30 handhelds across the cycle gap
  }

  SendFn send = nullptr;
  void *sendCtx = nullptr;
  uint8_t *work = nullptr;
  Card held;
  uint64_t mask = 0;
  uint8_t name[NAME_BYTES] = {}, nameLen = 0;
  bool fresh = false, ackPending = false;
  uint8_t acksSent = 0, burstLeft = 0;
  uint32_t ackCast = 0, ackAt = 0, lastAck = 0, jitter = 1;
  uint32_t startedAt = 0, lastHeard = 0, doneAt = 0;
};

// ---------------------------------------------------------------------------
// Sender: the teacher handheld (USB-driven) or a student sharing with a teammate.
// ---------------------------------------------------------------------------
class Sender {
public:
  struct Seen { uint8_t mac[6]; uint8_t nameLen; uint8_t name[NAME_BYTES]; };

  // image must stay valid and unchanged until stop().
  bool start(const uint8_t *image, const Card &c, uint32_t now, uint32_t durationMs) {
    if (!image || !cardShapeOk(c) || !durationMs || crc32(image, c.bytes) != c.crc) return false;
    if (c.castId != card.castId) seenCount = 0;
    img = image; card = c; on = true;
    index = 0; nextAt = now; deadline = now + durationMs;
    return true;
  }
  void stop() { on = false; }
  bool active() const { return on; }
  const Card &current() const { return card; }
  uint32_t leftMs(uint32_t now) const { return on && int32_t(deadline - now) > 0 ? deadline - now : 0; }
  unsigned seen() const { return seenCount; }
  const Seen &seenAt(unsigned i) const { return roster[i < seenCount ? i : 0]; }

  // Fills the next frame when it is time to transmit one.
  bool next(Packet &out, uint32_t now) {
    if (!on) return false;
    if (int32_t(now - deadline) >= 0) { on = false; return false; }
    if (int32_t(now - nextAt) < 0) return false;
    const unsigned total = chunkCount(card.bytes);
    out = Packet();
    out.type = Chunk; out.pages = card.pages; out.day = card.day;
    out.castId = card.castId; out.issued = card.issued; out.imageCrc = card.crc;
    out.total = card.bytes; out.index = uint8_t(index); out.count = uint8_t(total);
    out.dataLen = uint8_t(chunkLen(card.bytes, index));
    memcpy(out.data, img + size_t(index) * DATA_BYTES, out.dataLen);
    index = (index + 1) % total;
    nextAt = now + (index ? CHUNK_GAP_MS : CYCLE_GAP_MS);
    return true;
  }

  void receive(const uint8_t mac[6], const Packet &p) {
    if (p.type != Ack || !card.castId || p.castId != card.castId) return;
    for (unsigned i = 0; i < seenCount; ++i)
      if (!memcmp(roster[i].mac, mac, 6)) { // a renamed trainer keeps one row
        roster[i].nameLen = p.dataLen; memcpy(roster[i].name, p.data, NAME_BYTES);
        return;
      }
    if (seenCount >= ROSTER_MAX) return;
    Seen &s = roster[seenCount++];
    memcpy(s.mac, mac, 6); s.nameLen = p.dataLen; memcpy(s.name, p.data, NAME_BYTES);
  }

private:
  const uint8_t *img = nullptr;
  Card card;
  bool on = false;
  unsigned index = 0, seenCount = 0;
  uint32_t nextAt = 0, deadline = 0;
  Seen roster[ROSTER_MAX] = {};
};

} // namespace ClassCast
