const $ = id => document.getElementById(id);
const workspace = document.querySelector('.workspace');
const viewButtons = [...document.querySelectorAll('[data-view]')];
for (const button of viewButtons) button.addEventListener('click', () => {
  const preview = button.dataset.view === 'preview';
  workspace.classList.toggle('view-preview', preview);
  for (const item of viewButtons) item.setAttribute('aria-pressed', String(item === button));
});

$('openTransfer').addEventListener('click', () => $('transferDialog').showModal());
const gameOpen = () => document.body.classList.contains('game-open');
$('ballPreview')?.addEventListener('click', () => $(gameOpen() ? 'arcade-play' : 'playAnimation').click());

// ---- 3-Tab BlockPoke 1.75G Hub Modal Switcher ----
const hubTabs = [...document.querySelectorAll('#hubTabBar [data-hubtab]')];
const hubPanels = [...document.querySelectorAll('[data-hubpanel]')];
const hubSteps = $('hubStepsStrip');
function selectHubTab(key) {
  for (const btn of hubTabs) {
    const on = btn.dataset.hubtab === key;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', String(on));
  }
  for (const panel of hubPanels) panel.hidden = panel.dataset.hubpanel !== key;
  if (hubSteps) hubSteps.hidden = key !== 'send';
}
for (const btn of hubTabs) btn.addEventListener('click', () => selectHubTab(btn.dataset.hubtab));

// ---- Hardware Bezel Color Switcher (Pokeball / Matte Black / Warm Cream) ----
const BEZEL_KEY = 'blockpoke.bezel.v1';
const bezelShell = $('consoleBezel');
const bezelBtns = [...document.querySelectorAll('#bezelPicker [data-bezel]')];
function applyBezel(cls) {
  if (!bezelShell) return;
  const valid = ['bezel-pokeball', 'bezel-matte', 'bezel-cream'].includes(cls) ? cls : 'bezel-pokeball';
  bezelShell.classList.remove('bezel-pokeball', 'bezel-matte', 'bezel-cream');
  bezelShell.classList.add(valid);
  for (const b of bezelBtns) {
    const on = b.dataset.bezel === valid;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  }
  try { localStorage.setItem(BEZEL_KEY, valid); } catch {}
}
for (const b of bezelBtns) b.addEventListener('click', () => applyBezel(b.dataset.bezel));
try { applyBezel(localStorage.getItem(BEZEL_KEY) || localStorage.getItem('blockpokki.bezel.v1') || 'bezel-pokeball'); } catch {}

// ---- Official Xiaobu 3-View Interactive Mascot Guide ----
const XIAOBU_GUIDES = {
  trainer:    { img: './assets/xiaobu-front.png', html: '嗨！我是<strong>小布</strong>！快畫一張帥氣的自己，我們一起住進木屋裡！' },
  character:  { img: './assets/xiaobu-front.png', html: '畫好夥伴後，點下方「<strong>✨ 魔法動畫師</strong>」1 秒讓牠活起來，還能用「🎵 神曲作曲」做配樂！' },
  background: { img: './assets/xiaobu-back.png',  html: '小布正望著窗外！把最美的風景畫在<strong>青色拱窗框</strong>裡，木屋窗景超美！' },
  food:       { img: './assets/xiaobu-side.png',  html: '小布偷看你在畫什麼好吃的～畫完點右側「試餵夥伴」看我咬三口！' },
  arcade:     { img: './assets/xiaobu-side.png',  html: '用左邊的 <strong>Scratch 積木</strong> 拼出你的遊戲，做完還能下載「🏷️ 卡匣封面貼紙」喔！' }
};
function syncXiaobuGuide(modeKey) {
  const g = XIAOBU_GUIDES[modeKey] || XIAOBU_GUIDES.character;
  const img = $('xiaobuGuideImg'), txt = $('xiaobuGuideText');
  if (img) img.src = g.img;
  if (txt) txt.innerHTML = g.html;
}
for (const btn of document.querySelectorAll('.drawing-modes [data-mode]')) {
  btn.addEventListener('click', () => syncXiaobuGuide(btn.dataset.mode));
}

// ---- Arcade Theater Mode ----
const theater = $('arcadeTheater');
const shell = document.querySelector('.pokeball-console');
const transport = $('arcadeTransport');
$('arcade-expand').onclick = () => {
  if (theater.open || $('arcade-play').disabled) return;
  theater.append(shell, transport);
  theater.showModal();
  $('arcadePanel').contentWindow.arcadeCommand('start');
};
$('closeTheater').onclick = () => theater.close();
theater.addEventListener('close', () => {
  $('bezelPicker').before(shell);
  $('arcadeTools').prepend(transport);
  $('arcadePanel').contentWindow.arcadeCommand?.('pause');
  $('arcade-expand').focus();
});

const syncDeviceState = () => {
  const connected = !$('usbSend').disabled || !$('usbDisconnect').hidden;
  $('deviceConnection').classList.toggle('connected', connected);
  $('deviceConnection').textContent = connected ? '● BlockPoke 1.75G 已連接' : '○ 尚未連接 BlockPoke 1.75G';
  if ($('ballPreview')) $('ballPreview').disabled = $(gameOpen() ? 'arcade-play' : 'playAnimation').disabled;
};
const observer = new MutationObserver(syncDeviceState);
for (const id of ['usbSend', 'usbDisconnect', 'playAnimation', 'arcade-play']) observer.observe($(id), {attributes: true, attributeFilter: ['disabled', 'hidden']});
syncDeviceState();
