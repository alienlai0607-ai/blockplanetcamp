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

// ---- Arcade Theater Mode ----
const theater = $('arcadeTheater');
const shell = document.querySelector('.pokeball-console');
const previewHeader = document.querySelector('.preview-header');
const transport = $('arcadeTransport');
$('arcade-expand').onclick = () => {
  if (theater.open || $('arcade-play').disabled) return;
  theater.append(shell, transport);
  theater.showModal();
  $('arcadePanel').contentWindow.arcadeCommand('start');
};
$('closeTheater').onclick = () => theater.close();
theater.addEventListener('close', () => {
  previewHeader?.after(shell);
  $('arcadeTools').prepend(transport);
  $('arcadePanel').contentWindow.arcadeCommand?.('pause');
  $('arcade-expand').focus();
});

const syncDeviceState = () => {
  const connected = !$('usbSend').disabled || !$('usbDisconnect').hidden;
  $('deviceConnection').classList.toggle('connected', connected);
  $('deviceConnection').textContent = connected ? '● BlockPoke 1.75G 已連接' : '○ 未連接裝置';
  if ($('ballPreview')) $('ballPreview').disabled = $(gameOpen() ? 'arcade-play' : 'playAnimation').disabled;
};
const observer = new MutationObserver(syncDeviceState);
for (const id of ['usbSend', 'usbDisconnect', 'playAnimation', 'arcade-play']) observer.observe($(id), {attributes: true, attributeFilter: ['disabled', 'hidden']});
syncDeviceState();
