#include <cassert>
#include <cstdio>
#include <vector>
#include <random>
#include "link_core.h"

using namespace LinkGame;

struct Net4 {
  struct Message { int from, to; Packet p; uint32_t due; };
  struct Endpoint { Net4 *n; int side; };
  Session a, b; Endpoint ea{this, 0}, eb{this, 1};
  std::vector<Message> q;
  uint8_t mac[2][6] = {{2, 0, 0, 0, 0, 1}, {2, 0, 0, 0, 0, 2}};
  uint32_t now = 0; std::mt19937 rng;
  unsigned loss = 30, duplicates = 35, maxDelay = 450;

  Net4(uint32_t seed) : rng(seed) { a.reset(send, &ea); b.reset(send, &eb); }

  static void send(void *ctx, const uint8_t *dest, const Packet &p) {
    auto &e = *static_cast<Endpoint *>(ctx); auto &n = *e.n; int to = 1 - e.side;
    assert(dest[0] == 255 || sameMac(dest, n.mac[to]));
    uint8_t bytes[WIRE_BYTES]; encode(p, bytes);
    Packet decoded; assert(decode(bytes, sizeof bytes, decoded));
    if (n.rng() % 100 < n.loss) return;
    auto due = [&]() { return n.now + (n.maxDelay ? n.rng() % (n.maxDelay + 1) : 0); };
    n.q.push_back({e.side, to, decoded, due()});
    if (n.rng() % 100 < n.duplicates) n.q.push_back({e.side, to, decoded, due()});
  }

  void step(unsigned dt = 40) {
    now += dt; a.tick(now); b.tick(now);
    for (unsigned i = 0; i < q.size();) {
      if (int32_t(now - q[i].due) < 0) { ++i; continue; }
      auto m = q[i]; q.erase(q.begin() + i);
      (m.to ? b : a).receive(mac[m.from], m.p, now);
    }
  }

  void pair(uint16_t spA, uint16_t lvA, const uint16_t mvA[4], uint16_t spB, uint16_t lvB, const uint16_t mvB[4]) {
    assert(a.setMoves(mvA)); assert(a.setLevel(lvA));
    assert(b.setMoves(mvB)); assert(b.setLevel(lvB));
    a.hosting(spA, 0xABCDEF123456ULL, 9001 + spA, now);
    b.search(spB);
    for (int i = 0; i < 600; ++i) {
      step();
      if (b.phase == Searching && b.rooms[0].session) b.join(0, 0x5566778899AAULL, now);
      if (a.phase == Pairing && a.profilesReady() && !a.confirmed) a.confirm(now);
      if (b.phase == Pairing && b.profilesReady() && !b.confirmed) b.confirm(now);
      if (a.phase == Battle && b.phase == Battle) return;
    }
    assert(!"4-move pair timeout");
  }

  void select4(Session &s) {
    if (s.phase != Battle || s.choice || s.awaitAck || s.engine.result != BattleGame::Playing) return;
    uint16_t c[4] = {}; BattleGame::choices4(s.engine.f[s.side()], s.engine.f[1 - s.side()], c);
    uint16_t valid[4]; int n = 0;
    for (int i = 0; i < 4; ++i) if (c[i]) valid[n++] = c[i];
    assert(n > 0);
    assert(s.choose(valid[rng() % n], now));
  }
};

int main() {
  // 1. Reject invalid move IDs in setMoves()
  {
    Session s;
    uint16_t bad[4] = {84, 9999, 53, 85};
    assert(!s.setMoves(bad));
    uint16_t good[4] = {84, 98, 53, 85};
    assert(s.setMoves(good));
  }

  // 2. 50 complete lossy/duplicate/reordered 4-move Skill-Book Link PK battles!
  const uint16_t loadouts[][4] = {
    {84, 98, 53, 85},   // Pikachu w/ Flamethrower + Thunderbolt
    {247, 122, 94, 58}, // Gengar w/ Shadow Ball + Psychic + Ice Beam
    {52, 53, 126, 337}, // Charizard w/ Fire Blast + Dragon Claw
    {55, 56, 58, 127},  // Blastoise w/ Hydro Pump + Ice Beam + Waterfall
    {22, 75, 72, 14},   // Venusaur w/ Razor Leaf + Giga Drain + Swords Dance
    {225, 434, 85, 89}, // Dragonite w/ Draco Meteor + Thunderbolt + Earthquake
  };
  const uint16_t speciesPool[] = {25, 94, 6, 9, 3, 149};
  const uint16_t levelPool[] = {14, 18, 22, 26, 35, 42};

  for (unsigned seed = 1; seed <= 50; ++seed) {
    Net4 n(seed * 73 + 7);
    int ia = seed % 6, ib = (seed + 2) % 6;
    uint16_t lvA = levelPool[ia], lvB = levelPool[ib];
    n.pair(speciesPool[ia], lvA, loadouts[ia], speciesPool[ib], lvB, loadouts[ib]);
    // Verify BOTH boards hold identical synced REAL levels & 4-move loadouts!
    assert(n.a.engine.f[0].level == lvA && n.a.engine.f[1].level == lvB);
    assert(n.b.engine.f[0].level == lvA && n.b.engine.f[1].level == lvB);
    for (int k = 0; k < 4; ++k) {
      assert(n.a.engine.f[0].moves[k] == loadouts[ia][k]);
      assert(n.a.engine.f[1].moves[k] == loadouts[ib][k]);
      assert(n.b.engine.f[0].moves[k] == loadouts[ia][k]);
      assert(n.b.engine.f[1].moves[k] == loadouts[ib][k]);
    }
    for (int i = 0; i < 20000; ++i) {
      n.step();
      assert(n.a.phase == Battle && n.b.phase == Battle);
      if (!n.a.paused(n.now)) n.select4(n.a);
      if (!n.b.paused(n.now)) n.select4(n.b);
      if (n.a.engine.result != BattleGame::Playing && n.b.engine.result != BattleGame::Playing && !n.a.awaitAck) break;
      assert(i < 19999);
    }
    assert(digest(n.a.engine) == digest(n.b.engine));
    assert(n.a.engine.rounds == n.b.engine.rounds);
  }

  std::printf("PASS test_link_moves: 50 complete lossy/reordered REAL-LEVEL + 4-move Link PK battles verified!\n");
  return 0;
}
