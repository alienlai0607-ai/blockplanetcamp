#include "trainer_transfer.h"
#include "arcade_device.h"
#include "arcade_cart.h"
#include "trainer_store.h"
#include "trainer_scene.h"
#include "wifi_ota.h"
#include <esp_partition.h>
#include <esp_system.h>

extern bool trainerArtworkBusy();
extern bool trainerHasCustomSlot();
extern bool trainerBgFullMode();
extern void trainerSetBgFullMode(bool full);
extern void trainerNotifyArtworkSynced();
extern void trainerSyncTimeFromUsb(uint32_t localEpoch, int16_t tzOffsetMin);
extern bool classroomUsbStart(uint8_t classId);
extern void classroomUsbStop();
extern bool classroomUsbTx(const uint8_t bytes[128]);
extern void classroomUsbInfo(char *out, size_t cap);
namespace {
class PartitionFlash:public TrainerStore::Flash {
 public:
  const esp_partition_t *partition=nullptr;
  bool range(uint32_t offset,size_t size){return partition&&offset<=partition->size&&size<=partition->size-offset;}
  bool artworkRange(uint32_t offset,size_t size){return range(offset,size)&&offset<=TrainerStore::RESERVED_SIZE&&size<=TrainerStore::RESERVED_SIZE-offset;}
  bool read(uint32_t o,uint8_t*p,size_t n)override{return range(o,n)&&esp_partition_read(partition,o,p,n)==ESP_OK;}
  bool erase(uint32_t o,size_t n)override{return artworkRange(o,n)&&esp_partition_erase_range(partition,o,n)==ESP_OK;}
  bool write(uint32_t o,const uint8_t*p,size_t n)override{return artworkRange(o,n)&&esp_partition_write(partition,o,p,n)==ESP_OK;}
  void breathe()override{delay(1);}
} flash;
TrainerStore::Store store(flash);
uint8_t *incoming=nullptr;
uint32_t expected=0,received=0,expectedCRC=0,lastActivity=0;
char session[9]={},committed[9]={};
bool gameUpload=false;
bool partitionOK=false,storageLoaded=false;
void abortTransfer(){free(incoming);incoming=nullptr;expected=received=expectedCRC=0;session[0]=0;}
bool number(const char*s,uint32_t&value,int base=10){
  if(!s||!*s)return false;uint64_t n=0;
  for(;*s;s++){int digit=*s>='0'&&*s<='9'?*s-'0':*s>='a'&&*s<='f'?*s-'a'+10:*s>='A'&&*s<='F'?*s-'A'+10:99;if(digit>=base)return false;n=n*base+digit;if(n>0xffffffffu)return false;}
  value=uint32_t(n);return true;
}
bool tokenOK(const char*s){uint32_t ignored;return s&&strlen(s)==8&&number(s,ignored,16);}
void reply(const char*token,const char*kind,const char*message){Serial.printf("TP %s %s %s\n",token,kind,message);}
void info(const char*token,const char*version){
  Serial.printf("TP %s INFO protocol=1 board=waveshare-175g fw=%s max=65536 chunk=256 storage=%s size=%lu crc=%08lx generation=%lu bgmode=%s capabilities=backgrounds,trainer-v1,companion-v1,food-v1,arcade-v1,bgmode-v1,time-v1,wifi-v1,ota-v1,classroom-v1\n",token,version,
    partitionOK&&storageLoaded?store.state():"blocked",(unsigned long)store.active.size,(unsigned long)store.active.crc,(unsigned long)store.active.sequence,
    trainerBgFullMode()?"full":"window");
}
}
void trainerTransferBegin(){
  flash.partition=esp_partition_find_first(ESP_PARTITION_TYPE_DATA,ESP_PARTITION_SUBTYPE_DATA_FAT,"ffat");
  partitionOK=flash.partition&&flash.partition->address==TrainerStore::PARTITION_ADDRESS&&flash.partition->size==TrainerStore::PARTITION_SIZE&&!flash.partition->encrypted;
  if(!partitionOK){flash.partition=nullptr;return;}
  arcadeBoot(flash.partition);
  auto *scratch=static_cast<uint8_t*>(ps_malloc(TrainerAssets::MAX_BYTES));
  if(!scratch)return;
  size_t size=store.load(scratch,TrainerAssets::MAX_BYTES);storageLoaded=true;
  if(size){auto *scene=trainerScenePrepare(scratch,size);if(scene)trainerScenePublish(scene);}
  free(scratch);
}
void trainerTransferTick(uint32_t now){if(incoming&&uint32_t(now-lastActivity)>30000)abortTransfer();}
bool trainerTransferCommand(const String &line,const char *version){
  if(!line.startsWith("TP "))return false;
  // At most one 256-byte hex chunk per line. No command can name a flash offset.
  if(line.length()>600)return true;
  char text[601];memcpy(text,line.c_str(),line.length()+1);char*save=nullptr;
  strtok_r(text," ",&save);char *token=strtok_r(nullptr," ",&save),*command=strtok_r(nullptr," ",&save);
  if(!tokenOK(token)||!command)return true;
  char *a=strtok_r(nullptr," ",&save),*b=strtok_r(nullptr," ",&save),*extra=strtok_r(nullptr," ",&save);
  if(!strcmp(command,"HELLO")&&!a){info(token,version);return true;}
  if(!strcmp(command,"BGMODE")&&!b){
    if(!a){reply(token,"BGMODE",trainerBgFullMode()?"full":"window");return true;}
    if(!strcmp(a,"window")){trainerSetBgFullMode(false);reply(token,"BGMODE","window");return true;}
    if(!strcmp(a,"full")){trainerSetBgFullMode(true);reply(token,"BGMODE","full");return true;}
    reply(token,"ERR","invalid_bgmode");return true;
  }
  if(!strcmp(command,"TIME")){
    uint32_t ep=0;
    if(!a||!number(a,ep)||ep<1735689600u){reply(token,"ERR","invalid_time");return true;}
    int16_t tz=480;
    if(b){ long v=strtol(b,nullptr,10); if(v>=-720&&v<=840)tz=int16_t(v); }
    trainerSyncTimeFromUsb(ep,tz);
    Serial.printf("TP %s TIME %lu %d\n",token,(unsigned long)ep,(int)tz);
    return true;
  }
  if(!strcmp(command,"WIFI")){
    char ssid[33]={},pass[65]={},url[129]={};
    if(!a||!WifiOta::decodeHexStr(a,ssid,sizeof ssid)||!WifiOta::decodeHexStr(b,pass,sizeof pass)||!WifiOta::decodeHexStr(extra,url,sizeof url)){
      reply(token,"ERR","invalid_wifi");return true;
    }
    if(!WifiOta::setConfig(ssid,pass,extra?url:nullptr,WifiOta::config().tzOffsetMin)){
      reply(token,"ERR","storage_write");return true;
    }
    reply(token,"WIFI","ok");return true;
  }
  if(!strcmp(command,"HUB")){
    if(!a||!strcmp(a,"INFO")){
      char infoBuf[128]={};
      classroomUsbInfo(infoBuf,sizeof infoBuf);
      reply(token,"HUB",infoBuf);return true;
    }
    if(!strcmp(a,"START")){
      uint32_t cid=1;
      if(b&&(!number(b,cid)||cid<1||cid>99)){reply(token,"ERR","invalid_class");return true;}
      if(!classroomUsbStart(uint8_t(cid))){reply(token,"ERR","radio_fail");return true;}
      char infoBuf[128]={};
      classroomUsbInfo(infoBuf,sizeof infoBuf);
      reply(token,"HUB",infoBuf);return true;
    }
    if(!strcmp(a,"STOP")){
      classroomUsbStop();
      reply(token,"HUB","stopped");return true;
    }
    if(!strcmp(a,"TX")){
      size_t chars=b?strlen(b):0;
      if(extra||chars!=256){reply(token,"ERR","invalid_hub_tx");return true;}
      uint8_t pkt[128];
      for(size_t i=0;i<128;i++){
        char h[3]={b[2*i],b[2*i+1],0};uint32_t v=0;
        if(!number(h,v,16)){reply(token,"ERR","invalid_hex");return true;}
        pkt[i]=uint8_t(v);
      }
      if(!classroomUsbTx(pkt)){reply(token,"ERR","tx_full");return true;}
      reply(token,"HUB","sent");return true;
    }
    reply(token,"ERR","invalid_hub");return true;
  }
  if(!strcmp(command,"ABORT")&&!a){if(!incoming||!strcmp(token,session)){abortTransfer();reply(token,"ABORTED","ok");}else reply(token,"ERR","busy");return true;}
  if(!strcmp(command,"GAMEINFO")&&!a){uint32_t n,sum;arcadeStatus(n,sum);Serial.printf("TP %s GAME %lu %08lx\n",token,(unsigned long)n,(unsigned long)sum);return true;}
  bool wantGame=!strcmp(command,"GBEGIN");
  if(wantGame||!strcmp(command,"BEGIN")){
    uint32_t size,crc;
    if(extra||!number(a,size)||!b||strlen(b)!=8||!number(b,crc,16)||size<TrainerAssets::HEADER||size>(wantGame?Arcade::MaxCart:TrainerAssets::MAX_BYTES)){reply(token,"ERR","invalid_size");return true;}
    if(!partitionOK||(!wantGame&&(!storageLoaded||!store.available()))){reply(token,"ERR","storage_blocked");return true;}
    if(incoming){if(wantGame==gameUpload&&!strcmp(token,session)&&size==expected&&crc==expectedCRC){Serial.printf("TP %s READY %lu\n",token,(unsigned long)received);lastActivity=millis();}else reply(token,"ERR","busy");return true;}
    incoming=static_cast<uint8_t*>(ps_malloc(size));if(!incoming){reply(token,"ERR","memory");return true;}
    gameUpload=wantGame;expected=size;expectedCRC=crc;received=0;strcpy(session,token);committed[0]=0;lastActivity=millis();reply(token,"READY","0");return true;
  }
  if(!strcmp(command,"COMMIT")&&!a&&!incoming&&!strcmp(token,committed)){
    if(gameUpload){uint32_t n,sum;arcadeStatus(n,sum);Serial.printf("TP %s STORED %lu %08lx\n",token,(unsigned long)n,(unsigned long)sum);return true;}
    Serial.printf("TP %s STORED %lu %08lx\n",token,(unsigned long)store.active.size,(unsigned long)store.active.crc);return true;
  }
  if(!incoming||strcmp(token,session)){reply(token,"ERR","no_session");return true;}
  lastActivity=millis();
  if(!strcmp(command,"DATA")){
    uint32_t offset;size_t chars=b?strlen(b):0;uint8_t chunk[256];
    if(extra||!number(a,offset)||!chars||chars%2||chars>512||offset>expected||chars/2>expected-offset){reply(token,"ERR","invalid_chunk");return true;}
    for(size_t i=0;i<chars/2;i++){char hex[3]={b[2*i],b[2*i+1],0};uint32_t n;if(!number(hex,n,16)){reply(token,"ERR","invalid_hex");return true;}chunk[i]=uint8_t(n);}
    size_t size=chars/2;
    if(offset==received){memcpy(incoming+offset,chunk,size);received+=size;}
    else if(offset>received||size>received-offset||memcmp(incoming+offset,chunk,size)){reply(token,"ERR","offset");return true;}
    Serial.printf("TP %s ACK %lu\n",token,(unsigned long)received);return true;
  }
  if(!strcmp(command,"COMMIT")&&!a){
    if(gameUpload){
      if(received!=expected||Arcade::word(incoming+8)!=expectedCRC){reply(token,"ERR","invalid_package");abortTransfer();return true;}
      const char*error=trainerArtworkBusy()?"game_busy":arcadeInstall(incoming,expected);
      if(error)reply(token,"ERR",error);else{strcpy(committed,token);Serial.printf("TP %s STORED %lu %08lx\n",token,(unsigned long)expected,(unsigned long)expectedCRC);}
      abortTransfer();return true;
    }
    TrainerAssets::Package p;
    if(received!=expected){reply(token,"ERR","incomplete");return true;}
    if(!p.load(incoming,expected)||TrainerAssets::u32(incoming+12)!=expectedCRC){reply(token,"ERR","invalid_package");abortTransfer();return true;}
    if(trainerArtworkBusy()){reply(token,"ERR","game_busy");abortTransfer();return true;}
    if(trainerHasCustomSlot()&&!p.companion){reply(token,"ERR","companion_required");abortTransfer();return true;}
    auto *scene=trainerScenePrepare(incoming,expected);
    if(!scene){reply(token,"ERR","memory");abortTransfer();return true;}
    if(!store.commit(incoming,expected)){free(scene);reply(token,"ERR",store.available()?"storage_write":"storage_blocked");abortTransfer();return true;}
    trainerScenePublish(scene);strcpy(committed,token);abortTransfer();
    trainerNotifyArtworkSynced();
    Serial.printf("TP %s STORED %lu %08lx\n",token,(unsigned long)store.active.size,(unsigned long)store.active.crc);return true;
  }
  reply(token,"ERR","invalid_command");return true;
}
