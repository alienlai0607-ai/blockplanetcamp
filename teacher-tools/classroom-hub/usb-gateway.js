// BlockPoke 1.75G Teacher USB Gateway Driver (Web Serial -> ESP-NOW Channel 6)
// Talks TP <token> HUB START/STOP/TX/INFO and receives asynchronous HUB RX <mac> <hex> uplinks.

import { bytesToHex, hexToBytes, decodePacket, formatMac } from './protocol.js';

const newToken = () => crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0');

export class UsbClassroomGateway {
  constructor({ onPacket = () => {}, onDisconnect = () => {}, onLog = () => {} } = {}) {
    this.onPacket = onPacket;
    this.onDisconnect = onDisconnect;
    this.onLog = onLog;
    this.port = null;
    this.reader = null;
    this.writer = null;
    this.waiter = null;
    this.token = newToken();
    this.closed = true;
    this.info = null;
    this.hubInfo = {};
    this.txQueue = Promise.resolve();
  }

  get connected() {
    return !this.closed && Boolean(this.writer);
  }

  async connect(classId = 1) {
    if (!('serial' in navigator)) {
      throw new Error('此瀏覽器不支援 Web Serial，請使用桌面版 Chrome 或 Edge。');
    }
    const port = await navigator.serial.requestPort();
    await this.openPort(port, classId);
    return { info: this.info, hub: this.hubInfo };
  }

  async openPort(port, classId = 1) {
    this.port = port;
    await port.open({ baudRate: 115200, bufferSize: 16384 });
    this.closed = false;
    try {
      await port.setSignals?.({ dataTerminalReady: true, requestToSend: false });
      this.writer = port.writable.getWriter();
      this.reader = port.readable.getReader();
      this.pump = this.readLoop();
      const hello = await this.request('HELLO', kind => kind === 'INFO', { retries: 2 });
      const fields = Object.fromEntries(hello.body.trim().split(/\s+/).map(x => x.split('=')));
      if (!fields.capabilities?.split(',').includes('classroom-v1')) {
        throw new Error(`此台 BlockPoke 1.75G 韌體版本 (${fields.fw || '未知'}) 尚未支援老師廣播基地台，請先更新至 classroom-hub 新版韌體。`);
      }
      this.info = fields;
      const started = await this.startHub(classId);
      this.onLog(`已啟動老師廣播基地台（班級 ${String(classId).padStart(2, '0')}，MAC ${started.mac || '--'}）`);
    } catch (err) {
      await this.close();
      throw err;
    }
  }

  async readLoop() {
    let buffer = '';
    const decoder = new TextDecoder();
    try {
      while (!this.closed) {
        const { value, done } = await this.reader.read();
        if (done) break;
        for (const ch of decoder.decode(value, { stream: true })) {
          if (ch === '\n') {
            this.handleLine(buffer.trim());
            buffer = '';
          } else if (buffer.length < 1024) {
            buffer += ch;
          }
        }
      }
    } catch (err) {
      if (!this.closed) this.onLog(`USB 連線中斷：${err.message || err}`);
    } finally {
      try { this.reader?.releaseLock(); } catch {}
      this.reader = null;
      if (!this.closed) {
        this.closed = true;
        this.rejectWaiter(new Error('老師機 USB 已中斷連線'));
        queueMicrotask(() => this.close());
        this.onDisconnect();
      }
    }
  }

  handleLine(line) {
    if (!line) return;
    // Asynchronous student uplink: HUB RX <12hexMac> <256hexPayload>
    if (line.startsWith('HUB RX ')) {
      const parts = line.split(/\s+/);
      if (parts.length >= 4 && parts[2].length === 12 && parts[3].length === 256) {
        try {
          const mac = formatMac(hexToBytes(parts[2]));
          const raw = hexToBytes(parts[3]);
          const pkt = decodePacket(raw);
          if (pkt) this.onPacket(mac, pkt);
        } catch {}
      }
      return;
    }
    const m = /^TP ([0-9a-fA-F]{8}) ([A-Z]+)(?: (.*))?$/.exec(line);
    const w = this.waiter;
    if (!m || !w || m[1] !== w.token) return;
    if (m[2] === 'ERR') {
      this.rejectWaiter(new Error(`老師機回應錯誤：${m[3] || 'unknown'}`));
      return;
    }
    if (w.accept(m[2], m[3] || '')) {
      this.waiter = null;
      clearTimeout(w.timer);
      w.resolve({ type: m[2], body: m[3] || '' });
    }
  }

  rejectWaiter(err) {
    if (!this.waiter) return;
    const w = this.waiter;
    this.waiter = null;
    clearTimeout(w.timer);
    w.reject(err);
  }

  request(command, accept, { timeout = 3500, retries = 0 } = {}) {
    const run = async () => {
      for (let attempt = 0; ; attempt++) {
        if (this.closed || !this.writer) throw new Error('尚未連接老師機 USB');
        const response = new Promise((resolve, reject) => {
          const timer = setTimeout(() => this.rejectWaiter(new Error('老師機回應逾時，請確認 USB 線與開機狀態')), timeout);
          this.waiter = { resolve, reject, timer, token: this.token, accept };
        });
        response.catch(() => {});
        try {
          await Promise.race([
            this.writer.write(new TextEncoder().encode(`TP ${this.token} ${command}\n`)),
            response,
          ]);
          return await response;
        } catch (err) {
          this.rejectWaiter(err);
          if (attempt >= retries) throw err;
        }
      }
    };
    const next = this.txQueue.then(run, run);
    this.txQueue = next.catch(() => {});
    return next;
  }

  async startHub(classId = 1) {
    const r = await this.request(`HUB START ${classId}`, kind => kind === 'HUB', { retries: 1 });
    this.hubInfo = Object.fromEntries(r.body.trim().split(/\s+/).map(x => x.split('=')));
    return this.hubInfo;
  }

  async stopHub() {
    if (!this.connected) return;
    try {
      await this.request('HUB STOP', kind => kind === 'HUB', { timeout: 1500 });
    } catch {}
  }

  async sendPacket(bytes, { repeat = 2, gapMs = 45 } = {}) {
    const hex = bytesToHex(bytes);
    for (let i = 0; i < repeat; i++) {
      await this.request(`HUB TX ${hex}`, kind => kind === 'HUB', { retries: 1 });
      if (i + 1 < repeat) await new Promise(r => setTimeout(r, gapMs));
    }
  }

  async close() {
    if (!this.closed) {
      await this.stopHub();
    }
    this.closed = true;
    this.rejectWaiter(new Error('已關閉連線'));
    if (this.reader) { try { await this.reader.cancel(); } catch {} }
    if (this.pump) { try { await this.pump; } catch {} }
    if (this.writer) { try { this.writer.releaseLock(); } catch {} this.writer = null; }
    if (this.port) { try { await this.port.close(); } catch {} this.port = null; }
  }
}
