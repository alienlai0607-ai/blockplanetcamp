#pragma once
#include <stdint.h>
#include <stddef.h>
#include <string.h>
#include <new>
#include "battle_core.h"
#include "trainer_profile.h"

// Same wire format and battle rules on both boards. No persistent game data is written.
namespace LinkGame {
constexpr uint32_t RULES = 0x334C5031; // bump whenever battle rules or wire semantics change
constexpr unsigned WIRE_BYTES=240, FRIEND_LEVEL=50;
constexpr uint32_t RETRY_MS=400, PAUSE_MS=3000, TIMEOUT_MS=20000;
enum Type:uint8_t { Advertise=1, Join, Offer, Confirm, Start, StartAck, Move, Turn, TurnAck, Heartbeat, Quit, ProfileData, ProfileAck, MoveSet, MoveSetAck };
enum Phase:uint8_t { Closed, Searching, Waiting, Pairing, Starting, Battle, Cancelled, Failed };
enum Error:uint8_t { None, Timeout, Desync, OtherLeft, RadioError };
struct Packet {
  Type type=Advertise;uint8_t flags=0;
  uint64_t session=0,guest=0;
  uint32_t seed=0,round=0,hash=0,before=0;
  uint16_t species[2]={},moves[2]={};uint32_t profileHash=0;uint8_t data[176]={};
};
inline void put32(uint8_t*p,uint32_t n){for(int i=0;i<4;i++)p[i]=uint8_t(n>>(i*8));}
inline uint32_t get32(const uint8_t*p){uint32_t n=0;for(int i=0;i<4;i++)n|=uint32_t(p[i])<<(i*8);return n;}
inline uint32_t crc(const uint8_t*p,size_t n){uint32_t c=~0u;while(n--){c^=*p++;for(int i=0;i<8;i++)c=(c>>1)^((c&1)?0xedb88320u:0);}return ~c;}
inline void encode(const Packet&p,uint8_t*out){
  memset(out,0,WIRE_BYTES);put32(out,0x314c5054);out[4]=3;out[5]=p.type;out[6]=p.flags;out[7]=WIRE_BYTES;
  put32(out+8,RULES);put32(out+12,p.session);put32(out+16,p.session>>32);put32(out+20,p.guest);put32(out+24,p.guest>>32);
  put32(out+28,p.seed);put32(out+32,p.round);put32(out+36,p.hash);put32(out+40,p.before);
  for(int i=0;i<2;i++){out[44+i*2]=p.species[i];out[45+i*2]=p.species[i]>>8;out[48+i*2]=p.moves[i];out[49+i*2]=p.moves[i]>>8;}
  put32(out+52,p.profileHash);memcpy(out+60,p.data,176);put32(out+236,crc(out,236));
}
inline bool decode(const uint8_t*in,size_t n,Packet&p){
  if(n!=WIRE_BYTES||get32(in)!=0x314c5054||in[4]!=3||in[5]<Advertise||in[5]>MoveSetAck||in[6]>3||in[7]!=WIRE_BYTES||get32(in+8)!=RULES||get32(in+236)!=crc(in,236))return false;
  for(int i=56;i<60;i++)if(in[i])return false;
  if(in[5]!=ProfileData)for(unsigned i=60;i<236;i++)if(in[i])return false;
  p={};p.profileHash=get32(in+52);memcpy(p.data,in+60,176);p.type=Type(in[5]);p.flags=in[6];p.session=uint64_t(get32(in+12))|(uint64_t(get32(in+16))<<32);p.guest=uint64_t(get32(in+20))|(uint64_t(get32(in+24))<<32);
  p.seed=get32(in+28);p.round=get32(in+32);p.hash=get32(in+36);p.before=get32(in+40);
  for(int i=0;i<2;i++){p.species[i]=uint16_t(in[44+i*2])|(uint16_t(in[45+i*2])<<8);p.moves[i]=uint16_t(in[48+i*2])|(uint16_t(in[49+i*2])<<8);}
  return p.session!=0;
}
inline uint32_t digest(const BattleGame::Engine&e){
  uint32_t h=2166136261u;
  auto add=[&](uint32_t n){for(int i=0;i<4;i++){h^=uint8_t(n>>(i*8));h*=16777619u;}};
  add(e.rounds);add(e.rng);add(e.result);
  for(auto &f:e.f){add(f.species);add(f.level);add(f.form);add(f.hp);add(f.maxHp);for(auto n:f.types)add(n);for(auto n:f.moves)add(n);for(auto n:f.stats)add(n);for(auto n:f.cooldown)add(n);
    add(f.burn);add(f.poison);add(f.slow);add(f.defDown);add(f.spaDown);add(f.spdDown);add(f.guard);add(f.transformed);add(f.atkUp);add(f.confusion);}
  return h;
}
inline bool validSpecies(uint16_t id){return id>=1&&id<=151;}
inline bool sameMac(const uint8_t*a,const uint8_t*b){return memcmp(a,b,6)==0;}
inline bool legalMove(const BattleGame::Engine&e,unsigned who,uint16_t move){uint16_t c[4];BattleGame::choices4(e.f[who],e.f[1-who],c);if(!move)return false;for(int i=0;i<4;i++)if(move==c[i])return true;return false;}
struct Room {uint8_t mac[6]={};uint64_t session=0;uint32_t seed=0,seen=0,profileHash=0;uint16_t species=0;};
using Send=void(*)(void*,const uint8_t*,const Packet&);
struct Session {
  Phase phase=Closed;Error error=None;bool host=false,offered=false,confirmed=false,peerConfirmed=false,awaitAck=false;
  uint16_t ownSpecies=0,species[2]={},choice=0,remoteChoice=0;
  uint64_t session=0,guest=0;uint32_t seed=0,lastSeen=0,lastTx=0,serial=0;
  uint8_t peer[6]={};Room rooms[4];BattleGame::Engine engine;Packet lastTurn;
  static constexpr unsigned CHUNK=176,PROFILE_BYTES=TrainerProfile::BYTES*2,CHUNKS=(PROFILE_BYTES+CHUNK-1)/CHUNK;
  static constexpr uint32_t ALL_CHUNKS=(1u<<CHUNKS)-1;
  const uint8_t*localProfile=TrainerProfile::fallback();const uint8_t*localCustom=nullptr;
  static uint32_t identityHash(const uint8_t*p,const uint8_t*art){uint32_t c=~0u;for(unsigned i=0;i<PROFILE_BYTES;i++){c^=i<TrainerProfile::BYTES?p[i]:art?art[i-TrainerProfile::BYTES]:0;for(int b=0;b<8;b++)c=(c>>1)^((c&1)?0xedb88320u:0);}return ~c;}
  bool peerCustom()const{return peerReady&&peerProfile[TrainerProfile::BYTES]!=0;}
  bool setCompanion(const uint8_t*p){if(phase!=Closed||(p&&!TrainerProfile::valid(p)))return false;localCustom=p;localHash=identityHash(localProfile,p);return true;}
  uint32_t localHash=identityHash(TrainerProfile::fallback(),nullptr),peerHash=0,rxMask=0,txMask=0,lastProfileTx=0,lastMoveTx=0;
  unsigned nextChunk=0;bool peerReady=false;uint8_t peerProfile[PROFILE_BYTES]={};
  bool customMovesEnabled=false,localMovesAcked=false,peerMovesReceived=false;
  uint16_t localMoves[4]={},peerMoves[4]={};
  uint16_t localLevel=FRIEND_LEVEL,peerLevel=FRIEND_LEVEL;
  bool setLevel(uint16_t lv){
    if(phase!=Closed)return false;
    if(lv<1)lv=1; if(lv>999)lv=999;
    localLevel=lv; customMovesEnabled=true; return true;
  }
  bool setMoves(const uint16_t *m){
    if(phase!=Closed)return false;
    if(!m){customMovesEnabled=false;memset(localMoves,0,sizeof localMoves);return true;}
    for(int i=0;i<4;i++){if(m[i]&&!BattleGame::moveExists(m[i]))return false;}
    for(int i=0;i<4;i++)localMoves[i]=m[i];
    customMovesEnabled=true;return true;
  }
  bool movesReady()const{return !customMovesEnabled||(localMovesAcked&&peerMovesReceived);}
  bool profilesReady()const{return peerReady&&txMask==ALL_CHUNKS&&movesReady();}
  bool setProfile(const uint8_t*p){if(phase!=Closed||!TrainerProfile::valid(p))return false;localProfile=p;localHash=identityHash(p,localCustom);return true;}
  Send output=nullptr;void* context=nullptr;
  void reset(Send send,void*ctx){
    const uint8_t*keep=localProfile,*art=localCustom;
    bool keepMv=customMovesEnabled;uint16_t savedMv[4];memcpy(savedMv,localMoves,sizeof savedMv);
    uint16_t savedLv=localLevel;
    this->~Session();new(this) Session();
    localProfile=keep;localCustom=art;localHash=identityHash(keep,art);
    customMovesEnabled=keepMv;memcpy(localMoves,savedMv,sizeof savedMv);
    localLevel=savedLv;peerLevel=FRIEND_LEVEL;
    output=send;context=ctx;
  }
  bool connected()const{return phase==Pairing||phase==Starting||phase==Battle;}
  bool paused(uint32_t now)const{return connected()&&uint32_t(now-lastSeen)>PAUSE_MS;}
  unsigned side()const{return host?0:1;}
  Packet packet(Type t)const{Packet p;p.type=t;p.profileHash=localHash;p.session=session;p.guest=guest;p.seed=seed;p.species[0]=species[0];p.species[1]=species[1];p.flags=(host?confirmed:peerConfirmed)?1:0;p.flags|=(host?peerConfirmed:confirmed)?2:0;p.round=engine.rounds;p.hash=digest(engine);return p;}
  void emit(const Packet&p,bool broadcast=false){static const uint8_t all[6]={255,255,255,255,255,255};if(output)output(context,broadcast?all:peer,p);}
  void hosting(uint16_t id,uint64_t room,uint32_t random,uint32_t now){auto fn=output;auto ctx=context;reset(fn,ctx);if(!validSpecies(id)||!room)return;host=true;phase=Waiting;ownSpecies=species[0]=id;session=room;seed=random?random:1;lastSeen=now;lastTx=now-RETRY_MS;}
  void search(uint16_t id){auto fn=output;auto ctx=context;reset(fn,ctx);if(validSpecies(id)){phase=Searching;ownSpecies=id;}}
  bool join(unsigned index,uint64_t nonce,uint32_t now){
    if(phase!=Searching||index>=4||!rooms[index].session||uint32_t(now-rooms[index].seen)>PAUSE_MS||!nonce)return false;
    const auto&r=rooms[index];memcpy(peer,r.mac,6);session=r.session;seed=r.seed;peerHash=r.profileHash;guest=nonce;species[0]=r.species;species[1]=ownSpecies;phase=Pairing;lastSeen=now;lastTx=now-RETRY_MS;return true;
  }
  void confirm(uint32_t now){if(phase!=Pairing||!offered||!profilesReady()||paused(now))return;confirmed=true;lastTx=now-RETRY_MS;maybeStart(now);}
  void maybeStart(uint32_t now){
    if(host&&phase==Pairing&&confirmed&&peerConfirmed&&profilesReady()){
      const uint16_t *hm=customMovesEnabled?localMoves:nullptr;
      const uint16_t *gm=customMovesEnabled?peerMoves:nullptr;
      uint16_t hLv=customMovesEnabled?localLevel:FRIEND_LEVEL;
      uint16_t gLv=customMovesEnabled?peerLevel:FRIEND_LEVEL;
      engine.init(species[0],hLv,species[1],gLv,seed,hm,gm);
      phase=Starting;lastTx=now-RETRY_MS;
    }
  }
  bool choose(uint16_t move,uint32_t now){if(phase!=Battle||engine.result!=BattleGame::Playing||choice||awaitAck||paused(now)||!legalMove(engine,side(),move))return false;choice=move;lastTx=now-RETRY_MS;resolve(now);return true;}
  void resolve(uint32_t now){
    if(!host||phase!=Battle||awaitAck||!choice||!remoteChoice||paused(now))return;
    Packet p=packet(Turn);p.before=digest(engine);p.moves[0]=choice;p.moves[1]=remoteChoice;
    if(!engine.turn(choice,remoteChoice)){fail(Desync);return;}
    p.round=engine.rounds;p.hash=digest(engine);lastTurn=p;awaitAck=true;++serial;lastTx=now-RETRY_MS;
  }
  void fail(Error why){error=why;phase=Failed;}
  void cancel(){if(connected())emit(packet(Quit));phase=Cancelled;}
  void receive(const uint8_t*from,const Packet&p,uint32_t now){
    if(phase==Searching&&p.type==Advertise&&validSpecies(p.species[0])&&!p.guest&&p.seed){
      unsigned slot=4;for(unsigned i=0;i<4;i++)if(rooms[i].session==p.session&&sameMac(rooms[i].mac,from)){slot=i;break;}
      if(slot==4)for(unsigned i=0;i<4;i++)if(!rooms[i].session||uint32_t(now-rooms[i].seen)>PAUSE_MS){slot=i;break;}
      if(slot<4){auto&r=rooms[slot];memcpy(r.mac,from,6);r.session=p.session;r.species=p.species[0];r.seed=p.seed;r.seen=now;r.profileHash=p.profileHash;}return;
    }
    if(phase==Waiting&&host&&p.type==Join&&p.session==session&&p.seed==seed&&p.species[0]==ownSpecies&&validSpecies(p.species[1])&&p.guest){
      memcpy(peer,from,6);peerHash=p.profileHash;guest=p.guest;species[1]=p.species[1];offered=true;phase=Pairing;lastSeen=now;lastTx=now-RETRY_MS;return;
    }
    if(!connected()||!sameMac(from,peer)||p.session!=session||p.guest!=guest||p.seed!=seed||p.species[0]!=species[0]||p.species[1]!=species[1]||p.profileHash!=peerHash)return;
    if(p.type==ProfileAck){if(p.hash==localHash&&!(p.before&~ALL_CHUNKS)){txMask|=p.before;lastSeen=now;}return;}
    if(p.type==MoveSetAck){
      if(customMovesEnabled&&p.round==localLevel&&p.moves[0]==localMoves[0]&&p.moves[1]==localMoves[1]&&p.before==(uint32_t(localMoves[2])|(uint32_t(localMoves[3])<<16))){localMovesAcked=true;lastSeen=now;}
      return;
    }
    if(p.type==MoveSet){
      uint16_t mv[4]={p.moves[0],p.moves[1],uint16_t(p.before&0xffffu),uint16_t(p.before>>16)};
      uint16_t lv=(p.round>=1&&p.round<=999)?uint16_t(p.round):FRIEND_LEVEL;
      for(int i=0;i<4;i++)if(mv[i]&&!BattleGame::moveExists(mv[i]))return;
      if(peerMovesReceived&&(memcmp(peerMoves,mv,sizeof mv)!=0||peerLevel!=lv)){fail(Desync);return;}
      memcpy(peerMoves,mv,sizeof mv);peerLevel=lv;peerMovesReceived=true;lastSeen=now;
      auto ack=packet(MoveSetAck);ack.round=lv;ack.moves[0]=p.moves[0];ack.moves[1]=p.moves[1];ack.before=p.before;emit(ack);return;
    }
    if(p.type==ProfileData){
      if(p.hash!=peerHash||p.before!=PROFILE_BYTES||p.round>=CHUNKS)return;
      unsigned offset=p.round*CHUNK,n=PROFILE_BYTES-offset;if(n>CHUNK)n=CHUNK;
      if(p.moves[0]!=n||p.moves[1])return;for(unsigned i=n;i<CHUNK;i++)if(p.data[i])return;
      if((rxMask&(1u<<p.round))&&memcmp(peerProfile+offset,p.data,n)){fail(Desync);return;}
      memcpy(peerProfile+offset,p.data,n);rxMask|=1u<<p.round;
      if(rxMask==ALL_CHUNKS){bool empty=true;for(unsigned i=TrainerProfile::BYTES;i<PROFILE_BYTES;i++)empty&=peerProfile[i]==0;if(crc(peerProfile,PROFILE_BYTES)!=peerHash||!TrainerProfile::valid(peerProfile)||(!empty&&!TrainerProfile::valid(peerProfile+TrainerProfile::BYTES))){fail(Desync);return;}peerReady=true;}
      lastSeen=now;auto ack=packet(ProfileAck);ack.hash=peerHash;ack.before=rxMask;emit(ack);return;
    }
    if(p.type==Quit){lastSeen=now;fail(OtherLeft);return;}
    if(phase==Pairing){
      if(host&&(p.type==Join||p.type==Confirm)){lastSeen=now;if(p.type==Confirm&&(p.flags&2))peerConfirmed=true;maybeStart(now);return;}
      if(!host&&p.type==Offer){lastSeen=now;offered=true;peerConfirmed=peerConfirmed||(p.flags&1);return;}
      if(!host&&p.type==Start&&offered&&confirmed&&profilesReady()&&p.flags==3&&p.round==0){
        const uint16_t *hm=customMovesEnabled?peerMoves:nullptr;
        const uint16_t *gm=customMovesEnabled?localMoves:nullptr;
        uint16_t hLv=customMovesEnabled?peerLevel:FRIEND_LEVEL;
        uint16_t gLv=customMovesEnabled?localLevel:FRIEND_LEVEL;
        BattleGame::Engine e;e.init(species[0],hLv,species[1],gLv,seed,hm,gm);if(p.hash!=digest(e)){fail(Desync);return;}
        engine=e;peerConfirmed=true;phase=Battle;lastSeen=now;emit(packet(StartAck));return;
      }
      return;
    }
    if(host&&phase==Starting){if(p.type==StartAck&&p.round==0&&p.hash==digest(engine)){phase=Battle;lastSeen=now;lastTx=now-RETRY_MS;}return;}
    if(phase!=Battle)return;
    if(!host&&p.type==Start&&p.round==0){if(engine.rounds==0&&p.hash==digest(engine)){lastSeen=now;emit(packet(StartAck));}return;}
    if(p.type==Heartbeat){
      if(p.round==engine.rounds&&p.hash!=digest(engine)){fail(Desync);return;}
      if(p.round==engine.rounds||(p.round+1==engine.rounds)||(engine.rounds+1==p.round))lastSeen=now;
      return;
    }
    if(host&&p.type==Move){
      if(p.round==engine.rounds&&!awaitAck&&p.hash==digest(engine)&&legalMove(engine,1,p.moves[1])){
        if(remoteChoice&&remoteChoice!=p.moves[1]){fail(Desync);return;}
        remoteChoice=p.moves[1];lastSeen=now;resolve(now);
      }else if(awaitAck&&p.round+1==engine.rounds&&p.hash==lastTurn.before&&p.moves[1]==lastTurn.moves[1]){lastSeen=now;emit(lastTurn);}
      return;
    }
    if(!host&&p.type==Turn){
      if(p.round==engine.rounds&&p.hash==digest(engine)&&p.before==lastTurn.before&&p.moves[0]==lastTurn.moves[0]&&p.moves[1]==lastTurn.moves[1]){lastSeen=now;emit(packet(TurnAck));return;}
      if(p.round!=engine.rounds+1)return;
      if(!choice||p.moves[1]!=choice||p.before!=digest(engine)||!legalMove(engine,0,p.moves[0])||!legalMove(engine,1,p.moves[1])){fail(Desync);return;}
      auto next=engine;if(!next.turn(p.moves[0],p.moves[1])||p.hash!=digest(next)){fail(Desync);return;}
      engine=next;lastTurn=p;choice=0;++serial;lastSeen=now;emit(packet(TurnAck));return;
    }
    if(host&&p.type==TurnAck&&awaitAck&&p.round==engine.rounds&&p.hash==digest(engine)){awaitAck=false;choice=remoteChoice=0;lastSeen=now;}
  }
  void tick(uint32_t now){
    if(connected()&&uint32_t(now-lastSeen)>TIMEOUT_MS){fail(Timeout);return;}
    if(connected()&&txMask!=ALL_CHUNKS&&uint32_t(now-lastProfileTx)>=80){
      lastProfileTx=now;for(unsigned k=0;k<CHUNKS;k++){unsigned i=(nextChunk+k)%CHUNKS;if(txMask&(1u<<i))continue;
        auto p=packet(ProfileData);p.hash=localHash;p.before=PROFILE_BYTES;p.round=i;unsigned offset=i*CHUNK,n=PROFILE_BYTES-offset;if(n>CHUNK)n=CHUNK;p.moves[0]=n;p.moves[1]=0;for(unsigned j=0;j<n;j++){unsigned at=offset+j;p.data[j]=at<TrainerProfile::BYTES?localProfile[at]:localCustom?localCustom[at-TrainerProfile::BYTES]:0;}emit(p);nextChunk=(i+1)%CHUNKS;break;}
    }
    if(connected()&&customMovesEnabled&&!localMovesAcked&&uint32_t(now-lastMoveTx)>=120){
      lastMoveTx=now;
      auto mp=packet(MoveSet);mp.round=localLevel;mp.moves[0]=localMoves[0];mp.moves[1]=localMoves[1];
      mp.before=uint32_t(localMoves[2])|(uint32_t(localMoves[3])<<16);
      emit(mp);
    }
    if(uint32_t(now-lastTx)<RETRY_MS)return;lastTx=now;
    if(phase==Waiting){auto p=packet(Advertise);p.guest=0;emit(p,true);}
    else if(phase==Pairing){auto p=packet(host?Offer:confirmed?Confirm:Join);emit(p);}
    else if(phase==Starting)emit(packet(Start));
    else if((phase==Cancelled||phase==Failed)&&session&&guest)emit(packet(Quit));
    else if(phase==Battle){emit(packet(Heartbeat));if(host&&awaitAck)emit(lastTurn);else if(!host&&choice){auto p=packet(Move);p.moves[1]=choice;emit(p);}}
  }
};
}
