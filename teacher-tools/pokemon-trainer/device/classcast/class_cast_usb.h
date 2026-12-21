#pragma once
#include "class_cast.h"
#include <stdio.h>
#include <stdlib.h>

// ============================================================================
// USB side of ClassCast: "TP <token> CAST <verb> ..." lines from the teacher
// web page. Same envelope as the artwork protocol (trainer_transfer.cpp), so
// the browser reuses one request/response channel. Pure C++ (host-testable).
//
//   CAST BEGIN <castId:8hex> <issued:dec> <day:0-9> <pages:1-3> <crc:8hex>
//        -> CAST ready <received>
//   CAST DATA <offset:dec> <hex, 1..256 bytes>      -> CAST ack <received>
//   CAST START <seconds:5..600>                     -> CAST on <castId:8hex>
//   CAST STATUS            -> CAST status on=<0|1> seen=<n> left=<s> cast=<8hex>
//   CAST WHO <index>       -> CAST who <index> <mac:12hex> <name hex | ->
//   CAST STOP                                       -> CAST off <seen>
//   errors                                          -> ERR <code>
// ============================================================================
namespace ClassCast {

struct UsbHost {
  virtual ~UsbHost() {}
  virtual bool screenFree() = 0;      // handheld is on a screen that may be replaced
  virtual uint8_t *uploadBuffer() = 0; // MAX_BYTES scratch, nullptr when unavailable
  virtual bool startBroadcast(const Card &card, const uint8_t *image, uint32_t seconds) = 0;
  virtual void stopBroadcast() = 0;
  virtual bool broadcasting() = 0;
  virtual uint32_t broadcastCast() = 0;
  virtual uint32_t leftSeconds() = 0;
  virtual unsigned seenCount() = 0;
  virtual bool seenAt(unsigned index, Sender::Seen &out) = 0;
};

class Usb {
public:
  // Returns false when the line is not a CAST command (caller keeps parsing).
  bool handle(const char *line, UsbHost &host, char *out, size_t cap) {
    if (!line || !out || cap < 96 || strncmp(line, "TP ", 3)) return false;
    size_t len = strlen(line);
    if (len > 600) return false;
    char text[601];
    memcpy(text, line, len + 1);
    char *save = nullptr;
    strtok_r(text, " ", &save);
    char *token = strtok_r(nullptr, " ", &save), *family = strtok_r(nullptr, " ", &save);
    if (!token || !family || strcmp(family, "CAST")) return false;
    if (!tokenOk(token)) { out[0] = 0; return true; } // malformed envelope: swallow silently, like TP
    char *verb = strtok_r(nullptr, " ", &save);
    char *a[6] = {};
    for (auto &arg : a) arg = strtok_r(nullptr, " ", &save);
    auto fail = [&](const char *code) { snprintf(out, cap, "TP %s ERR %s", token, code); return true; };
    if (!verb) return fail("invalid_command");

    if (!strcmp(verb, "BEGIN")) {
      uint32_t castId, issued, day, pages, crc;
      if (a[5] || !hex8(a[0], castId) || !number(a[1], issued) || !number(a[2], day) || !number(a[3], pages) || !hex8(a[4], crc))
        return fail("invalid_cast");
      Card c;
      c.castId = castId; c.issued = issued; c.crc = crc;
      c.day = uint8_t(day > 255 ? 255 : day); c.pages = uint8_t(pages > 255 ? 255 : pages);
      c.bytes = uint16_t(pages <= MAX_PAGES ? pages * PAGE_BYTES : 0);
      if (!cardShapeOk(c)) return fail("invalid_cast");
      if (uploading && same(c, pending)) { snprintf(out, cap, "TP %s CAST ready %u", token, unsigned(received)); return true; }
      buffer = host.uploadBuffer();
      if (!buffer) { uploading = false; return fail("memory"); }
      pending = c; received = 0; uploading = true;
      snprintf(out, cap, "TP %s CAST ready 0", token);
      return true;
    }
    if (!strcmp(verb, "DATA")) {
      if (!uploading || !buffer) return fail("no_session");
      uint32_t offset;
      size_t chars = a[1] ? strlen(a[1]) : 0;
      uint8_t chunk[256];
      if (a[2] || !number(a[0], offset) || !chars || chars % 2 || chars > 512 || offset > pending.bytes || chars / 2 > size_t(pending.bytes) - offset)
        return fail("invalid_chunk");
      for (size_t i = 0; i < chars / 2; ++i) {
        int hi = nibble(a[1][2 * i]), lo = nibble(a[1][2 * i + 1]);
        if (hi < 0 || lo < 0) return fail("invalid_hex");
        chunk[i] = uint8_t(hi << 4 | lo);
      }
      size_t size = chars / 2;
      if (offset == received) { memcpy(buffer + offset, chunk, size); received += uint16_t(size); }
      else if (offset > received || size > size_t(received) - offset || memcmp(buffer + offset, chunk, size)) return fail("offset");
      snprintf(out, cap, "TP %s CAST ack %u", token, unsigned(received));
      return true;
    }
    if (!strcmp(verb, "START")) {
      uint32_t seconds;
      if (a[1] || !number(a[0], seconds) || seconds < 5 || seconds > 600) return fail("invalid_time");
      if (!uploading || !buffer) return fail("no_session");
      if (received != pending.bytes) return fail("incomplete");
      if (crc32(buffer, pending.bytes) != pending.crc) { uploading = false; return fail("invalid_package"); }
      if (!host.broadcasting() && !host.screenFree()) return fail("game_busy");
      if (!host.startBroadcast(pending, buffer, seconds)) return fail("radio");
      uploading = false; // the host copied the image; the scratch buffer is free again
      snprintf(out, cap, "TP %s CAST on %08lx", token, (unsigned long)pending.castId);
      return true;
    }
    if (!strcmp(verb, "STATUS") && !a[0]) {
      snprintf(out, cap, "TP %s CAST status on=%d seen=%u left=%lu cast=%08lx", token, host.broadcasting() ? 1 : 0,
               host.seenCount(), (unsigned long)host.leftSeconds(), (unsigned long)host.broadcastCast());
      return true;
    }
    if (!strcmp(verb, "WHO")) {
      uint32_t index;
      Sender::Seen s;
      if (a[1] || !number(a[0], index) || index >= host.seenCount() || !host.seenAt(index, s)) return fail("invalid_index");
      int n = snprintf(out, cap, "TP %s CAST who %lu %02x%02x%02x%02x%02x%02x ", token, (unsigned long)index,
                       s.mac[0], s.mac[1], s.mac[2], s.mac[3], s.mac[4], s.mac[5]);
      size_t nameLen = s.nameLen > NAME_BYTES ? NAME_BYTES : s.nameLen;
      if (n < 0 || size_t(n) + nameLen * 2 + 2 > cap) return fail("invalid_index");
      if (!nameLen) { out[n++] = '-'; }
      for (size_t i = 0; i < nameLen; ++i) n += snprintf(out + n, cap - size_t(n), "%02x", s.name[i]);
      out[n] = 0;
      return true;
    }
    if (!strcmp(verb, "STOP") && !a[0]) {
      unsigned seen = host.seenCount();
      host.stopBroadcast();
      snprintf(out, cap, "TP %s CAST off %u", token, seen);
      return true;
    }
    return fail("invalid_command");
  }
  // The scratch buffer was taken away (handheld started listening).
  void dropUpload() { uploading = false; buffer = nullptr; received = 0; }

private:
  static int nibble(char c) { return c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1; }
  static bool number(const char *s, uint32_t &value) {
    if (!s || !*s) return false;
    uint64_t n = 0;
    for (; *s; ++s) { if (*s < '0' || *s > '9') return false; n = n * 10 + uint64_t(*s - '0'); if (n > 0xffffffffu) return false; }
    value = uint32_t(n);
    return true;
  }
  static bool hex8(const char *s, uint32_t &value) {
    if (!s || strlen(s) != 8) return false;
    uint32_t n = 0;
    for (int i = 0; i < 8; ++i) { int d = nibble(s[i]); if (d < 0) return false; n = n << 4 | uint32_t(d); }
    value = n;
    return true;
  }
  static bool tokenOk(const char *s) { uint32_t ignored; return hex8(s, ignored); }
  static bool same(const Card &x, const Card &y) {
    return x.castId == y.castId && x.issued == y.issued && x.crc == y.crc && x.bytes == y.bytes && x.pages == y.pages && x.day == y.day;
  }

  Card pending;
  uint8_t *buffer = nullptr;
  uint16_t received = 0;
  bool uploading = false;
};

} // namespace ClassCast
