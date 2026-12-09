import * as THREE from 'three';
import './styles.css';
import './modes.css';
import { PRESETS, loadSettings, saveSettings, type Quality, type Settings } from './settings';
import { InputManager } from './input';
import { World } from './world';
import { ENVIRONMENTS, TIMES, getEnv, getTime, type EnvDef, type EnvId, type TimeId } from './environments';
import {
  ENV_MIN_LEVEL, MISSIONS, MODE_MIN_LEVEL, envUnlocked, levelFor, levelInfo, modeUnlocked, progressFor,
} from './progress';
import { Car } from './car';
import { Effects } from './effects';
import { Garage } from './garage';
import { carById } from './cars';
import { loadSave, colorOf, levelsOf, writeSave, bestTimeOf, recordTime } from './save';
import { MODES, modeById, bestKey, fmtTime, type ModeId } from './modes';
import { Session, type SessionResult } from './session';
import { SMOKE_DAMAGE } from './damage';
import { NetClient } from './multiplayer';
import { Sound } from './audio';
import { crashLevel } from './audioMath';
import { cleanName, encodeHello, encodeState, type NetPlayer, type ServerMsg } from './netproto';

type Screen = 'menu' | 'settings' | 'modes' | 'drive' | 'garage' | 'multi';

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Elemen #${id} tidak ditemukan di index.html`);
  return node as T;
}

const canvas = el<HTMLCanvasElement>('game');
const menuEl = el('menu');
const settingsEl = el('settings');
const modesEl = el('modes');
const modeListEl = el('mode-list');
const garageEl = el('garage');
const hudEl = el('hud');
const touchEl = el('touch');
const resumeBtn = el<HTMLButtonElement>('btn-resume');
const qualitySel = el<HTMLSelectElement>('set-quality');
const sensInput = el<HTMLInputElement>('set-sens');
const touchCheck = el<HTMLInputElement>('set-touch');
const volumeInput = el<HTMLInputElement>('set-volume');
const envSel = el<HTMLSelectElement>('env-select');
const timeSel = el<HTMLSelectElement>('time-select');
const envDesc = el('env-desc');
const menuLevel = el('menu-level');
const multiEl = el('multi');
const netUrl = el<HTMLInputElement>('net-url');
const netName = el<HTMLInputElement>('net-name');
const netRoom = el<HTMLInputElement>('net-room');
const setName = el<HTMLInputElement>('set-name');
const netConnect = el<HTMLButtonElement>('net-connect');
const netDisconnect = el<HTMLButtonElement>('net-disconnect');
const netStatus = el('net-status');
const netPlayers = el('net-players');
const netCount = el('net-count');
const missionListEl = el('mission-list');
const speedEl = el('speed-value');
const damageFill = el('damage-fill');
const damageWrap = el('damage');
const nitroFill = el('nitro-fill');
const bannerEl = el('banner');
const countdownEl = el('countdown');
const resultEl = el('result');
const resTitle = el('res-title');
const resBody = el('res-body');
const modeRows = [1, 2, 3].map((i) => ({
  wrap: el(`mh-${i}`),
  label: el(`mh-${i}-l`),
  value: el(`mh-${i}-v`),
}));

const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
let settings: Settings = loadSettings(coarsePointer);
let screen: Screen = 'menu';
/** Sesi yang sedang berjalan atau dijeda. null = belum pernah mulai. */
let session: Session | null = null;
/** Hasil yang sudah ditampilkan di overlay, agar overlay tidak diisi ulang tiap frame. */
let filledResult: SessionResult | null = null;

// ---------- Renderer, scene, dan objek permainan ----------

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 600);
const world = new World(scene);
const car = new Car();
scene.add(car.group);
const effects = new Effects(scene);
const input = new InputManager(touchEl);
const sound = new Sound();
sound.setVolume(settings.volume);
const save = loadSave();
car.setLoadout(carById(save.selected), colorOf(save, save.selected), levelsOf(save, save.selected));
const garage = new Garage({
  save,
  onLoadout: (spec, color, levels, changedCar) => {
    car.setLoadout(spec, color, levels);
    if (changedCar) {
      // Mobil diganti: sesi yang sedang berjalan dibatalkan
      session?.dispose();
      session = null;
      car.reset();
    }
  },
  onClose: () => setScreen('menu'),
});

function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  garage.resize(w / h);
}

/** Menerapkan kualitas grafis yang dipilih ke renderer dan scene. */
function applyQuality(): void {
  const p = PRESETS[settings.quality];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio * p.resolutionScale, 2));
  renderer.shadowMap.enabled = p.shadows;
  world.setShadows(p.shadows, p.shadowMapSize);
  world.setFog(p.fogNear, p.fogFar);
  camera.far = p.fogFar + 100;
  camera.updateProjectionMatrix();
  resize();
}

// ---------- Layar dan pengaturan ----------

function updateTouchVisibility(): void {
  touchEl.classList.toggle('hidden', screen !== 'drive' || !settings.showTouch);
}

function setScreen(next: Screen): void {
  screen = next;
  menuEl.classList.toggle('active', next === 'menu');
  settingsEl.classList.toggle('active', next === 'settings');
  modesEl.classList.toggle('active', next === 'modes');
  garageEl.classList.toggle('active', next === 'garage');
  multiEl.classList.toggle('active', next === 'multi');
  if (next === 'garage') garage.open();
  else garage.close();
  if (next === 'modes') renderModes();
  if (next === 'menu') renderLevel();
  hudEl.classList.toggle('hidden', next !== 'drive');
  document.body.classList.toggle('drive', next === 'drive');
  resumeBtn.classList.toggle('hidden', session === null);
  input.enabled = next === 'drive';
  updateTouchVisibility();
  syncResult();
}

function applySettingsToUi(): void {
  qualitySel.value = settings.quality;
  sensInput.value = String(settings.steerSensitivity);
  touchCheck.checked = settings.showTouch;
  volumeInput.value = String(settings.volume);
  setName.value = save.profileName;
  netName.value = save.profileName;
}

/** Menerapkan lingkungan dan waktu yang dipilih. Env yang punya waktu tetap (Kota Malam) memakai waktu itu. */
/** Lingkungan yang dipakai: pilihan pemain bila sudah terbuka, selain itu Kota Modern. */
function effectiveEnv(): EnvDef {
  const env = getEnv(settings.environment);
  return envUnlocked(save.xp, env.id) ? env : getEnv('city');
}

function applyEnvironment(): void {
  const env = effectiveEnv();
  const time = getTime(env.forceTime ?? settings.timeOfDay);
  world.apply(env, time);
  timeSel.disabled = env.forceTime !== undefined;
  timeSel.value = time.id;
  envDesc.textContent = env.desc;
}

/** Mengisi ulang pilihan lingkungan. Lingkungan yang belum terbuka tampil tidak bisa dipilih. */
function fillEnvOptions(): void {
  envSel.replaceChildren();
  for (const e of ENVIRONMENTS) {
    const ok = envUnlocked(save.xp, e.id);
    const opt = new Option(ok ? e.name : `${e.name} (Level ${ENV_MIN_LEVEL[e.id]})`, e.id);
    opt.disabled = !ok;
    envSel.add(opt);
  }
  envSel.value = effectiveEnv().id;
}

function buildEnvControls(): void {
  for (const t of TIMES) {
    timeSel.add(new Option(t.name, t.id));
  }
  fillEnvOptions();
  timeSel.value = settings.timeOfDay;
  envSel.addEventListener('change', () => {
    settings.environment = envSel.value as EnvId;
    saveSettings(settings);
    applyEnvironment();
  });
  timeSel.addEventListener('change', () => {
    settings.timeOfDay = timeSel.value as TimeId;
    saveSettings(settings);
    applyEnvironment();
  });
}

// ---------- Sesi balapan ----------

let bannerTimer = 0;

function showBanner(text: string): void {
  sound.play('chime');
  bannerEl.textContent = text;
  bannerEl.classList.remove('hidden');
  window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => bannerEl.classList.add('hidden'), 2400);
}

function showCountdown(text: string | null): void {
  if (text !== null && /^\d$/.test(text)) sound.play('beep');
  if (text === 'GO!') sound.play('go');
  countdownEl.textContent = text ?? '';
  countdownEl.classList.toggle('hidden', text === null);
}

function startSession(id: ModeId): void {
  if (!modeUnlocked(save.xp, id)) return;
  if (netId !== null && id !== 'freedrive') {
    showBanner('ROOM ONLINE: MODE BEBAS SAJA');
    return;
  }
  session?.dispose();
  effects.clear();
  smokeClock = 0;
  const mode = modeById(id);
  session = new Session({
    mode,
    playerLevel: levelFor(save.xp),
    scene,
    player: car,
    bestSeconds: bestTimeOf(save, bestKey(mode)),
    ui: { banner: showBanner, countdown: showCountdown },
    effects,
  });
  filledResult = null;
  setScreen('drive');
}

/** Mencatat hadiah, XP, misi, dan waktu terbaik sekali per sesi. */
function settle(s: Session): void {
  const res = s.result;
  if (!res || s.settled) return;
  s.settled = true;
  sound.play(res.outcome.won ? 'win' : 'lose');
  const levelBefore = levelFor(save.xp);
  const gain = progressFor(res, save.missions);
  save.money += res.payout + gain.money;
  save.xp += gain.xp;
  save.missions.push(...gain.completed.map((m) => m.id));
  const levelAfter = levelFor(save.xp);
  if (gain.xp > 0) res.lines.push(`XP didapat: +${gain.xp}`);
  for (const m of gain.completed) {
    res.lines.push(`Misi selesai: ${m.text} (+$ ${m.money.toLocaleString('id-ID')}, +${m.xp} XP)`);
  }
  if (levelAfter > levelBefore) {
    res.lines.push(`LEVEL ${levelAfter} TERCAPAI!`);
    showBanner(`LEVEL ${levelAfter}`);
  }
  if (s.mode.id === 'timetrial' && res.timeSeconds !== null) {
    const key = bestKey(s.mode);
    const prev = bestTimeOf(save, key);
    const isRecord = recordTime(save, key, res.timeSeconds);
    if (isRecord) {
      res.note = prev === null ? 'Waktu pertama tersimpan.' : 'REKOR BARU!';
    } else {
      res.note = `Waktu terbaik kamu: ${fmtTime(prev ?? 0)}`;
    }
  }
  writeSave(save);
  renderLevel();
  fillEnvOptions();
  applyEnvironment();
}

/** Menampilkan overlay hasil bila sesi sudah selesai dan layar mengemudi sedang aktif. */
function syncResult(): void {
  const res = screen === 'drive' && session ? session.result : null;
  resultEl.classList.toggle('hidden', res === null);
  if (res === filledResult) return;
  filledResult = res;
  if (!res) return;
  resTitle.textContent = res.title;
  const paras = [...res.lines, ...(res.note ? [res.note] : [])].map((text) => {
    const p = document.createElement('p');
    p.textContent = text;
    return p;
  });
  resBody.replaceChildren(...paras);
}

function updateModeHud(): void {
  if (!session) return;
  const rows = session.hud();
  modeRows.forEach((row, i) => {
    const r = rows[i];
    row.wrap.classList.toggle('hidden', !r);
    if (r) {
      row.label.textContent = r.label;
      row.value.textContent = r.value;
    }
  });
}

/** Teks level dan XP untuk menu dan layar mode. */
function levelText(): string {
  const info = levelInfo(save.xp);
  return info.need === 0
    ? `LEVEL ${info.level}  ·  XP ${save.xp}`
    : `LEVEL ${info.level}  ·  XP ${info.into} / ${info.need}`;
}

function renderLevel(): void {
  menuLevel.textContent = levelText();
}

/** Membangun ulang kartu mode dan daftar misi sesuai level dan progres saat ini. */
function renderModes(): void {
  renderLevel();
  modeListEl.replaceChildren();
  for (const m of MODES) {
    const unlocked = modeUnlocked(save.xp, m.id);
    const card = document.createElement('div');
    card.className = 'mode-card' + (unlocked ? '' : ' locked');
    card.dataset.mode = m.id;
    const title = document.createElement('h3');
    title.textContent = m.name;
    const desc = document.createElement('p');
    desc.textContent = m.desc;
    const info = document.createElement('small');
    info.textContent = unlocked ? m.info : `LEVEL ${MODE_MIN_LEVEL[m.id]} DIPERLUKAN`;
    const btn = document.createElement('button');
    btn.className = 'btn primary small';
    btn.textContent = unlocked ? 'PILIH' : 'TERKUNCI';
    btn.disabled = !unlocked;
    btn.addEventListener('click', () => startSession(m.id));
    card.append(title, desc, info, btn);
    modeListEl.appendChild(card);
  }

  missionListEl.replaceChildren();
  for (const mission of MISSIONS) {
    const done = save.missions.includes(mission.id);
    const row = document.createElement('div');
    row.className = 'mission' + (done ? ' done' : '');
    const text = document.createElement('span');
    text.textContent = `${done ? '✓' : '—'} ${mission.text}`;
    const reward = document.createElement('small');
    const modeName = MODES.find((m) => m.id === mission.mode)?.name ?? mission.mode;
    reward.textContent = `${modeName}  /  $${mission.money.toLocaleString('id-ID')}  /  ${mission.xp} XP`;
    row.append(text, reward);
    missionListEl.appendChild(row);
  }
}

// ---------- Kamera ----------

const camTarget = new THREE.Vector3();
const camLook = new THREE.Vector3();
let orbit = 0;
let fov = 62;

function updateCamera(dt: number, driving: boolean): void {
  const k = 1 - Math.exp(-5 * dt);
  let targetFov: number;

  if (driving) {
    const h = car.group.rotation.y;
    const sp = Math.min(car.speed / 55, 1);
    const back = 7 + sp * 1.5;
    const p = car.group.position;
    camTarget.set(p.x - Math.sin(h) * back, p.y + 2.8 + sp * 0.3, p.z - Math.cos(h) * back);
    camera.position.lerp(camTarget, k);
    camLook.set(p.x + Math.sin(h) * 6, p.y + 1, p.z + Math.cos(h) * 6);
    camera.lookAt(camLook);
    targetFov = 62 + sp * 8 + (car.boosting ? 8 : 0);
  } else {
    // Di menu: kamera berputar pelan mengelilingi mobil
    orbit += dt * 0.25;
    const p = car.group.position;
    camera.position.set(p.x + Math.sin(orbit) * 9, p.y + 3.2, p.z + Math.cos(orbit) * 9);
    camera.lookAt(p.x, p.y + 1, p.z);
    targetFov = 50;
  }

  fov += (targetFov - fov) * k;
  camera.fov = fov;
  camera.updateProjectionMatrix();
}

// ---------- Asap ban ----------

const tmp = new THREE.Vector3();
let smokeClock = 0;

function emitSmoke(dt: number): void {
  smokeClock += dt;
  if (smokeClock < 0.03) return;
  smokeClock = 0;

  // Mobil yang sangat rusak mengeluarkan asap dari bagian depan
  if (car.damage >= SMOKE_DAMAGE && car.speed > 3) {
    tmp.set(0, 0.8, 1.6);
    car.group.localToWorld(tmp);
    effects.emitSmoke(tmp.x, tmp.y, tmp.z);
  }

  if (!car.drifting) return;
  for (const offset of car.rearWheels) {
    tmp.copy(offset);
    car.group.localToWorld(tmp);
    effects.emitSmoke(tmp.x, tmp.y, tmp.z);
  }
}

function updateHud(): void {
  speedEl.textContent = String(Math.round(car.speed * 3.6));
  nitroFill.style.width = `${Math.round(car.nitro * 100)}%`;
  netCount.classList.toggle('hidden', netId === null);
  netCount.textContent = `ONLINE · ${remotes.size + 1} · ROOM ${netRoomCode}`;
  damageFill.style.width = `${Math.round(car.damage * 100)}%`;
  damageWrap.classList.toggle('hot', car.damage >= SMOKE_DAMAGE);
}

// ---------- Event tombol ----------

el('btn-drive').addEventListener('click', () => startSession('freedrive'));
el('btn-modes').addEventListener('click', () => setScreen('modes'));
el('btn-modes-back').addEventListener('click', () => setScreen('menu'));
resumeBtn.addEventListener('click', () => setScreen('drive'));
el('btn-garage').addEventListener('click', () => setScreen('garage'));
el('btn-settings').addEventListener('click', () => setScreen('settings'));
el('btn-settings-back').addEventListener('click', () => setScreen('menu'));
el('btn-pause').addEventListener('click', () => setScreen('menu'));
el('res-again').addEventListener('click', () => {
  if (session) startSession(session.mode.id);
});
el('res-menu').addEventListener('click', () => setScreen('menu'));

qualitySel.addEventListener('change', () => {
  settings.quality = qualitySel.value as Quality;
  saveSettings(settings);
  applyQuality();
});
sensInput.addEventListener('input', () => {
  settings.steerSensitivity = Number(sensInput.value);
  saveSettings(settings);
});
setName.addEventListener('change', () => {
  save.profileName = cleanName(setName.value);
  setName.value = save.profileName;
  netName.value = save.profileName;
  writeSave(save);
  renderLevel();
});
volumeInput.addEventListener('input', () => {
  settings.volume = Number(volumeInput.value);
  saveSettings(settings);
  sound.setVolume(settings.volume);
});
touchCheck.addEventListener('change', () => {
  settings.showTouch = touchCheck.checked;
  saveSettings(settings);
  updateTouchVisibility();
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && (screen === 'drive' || screen === 'settings' || screen === 'garage' || screen === 'modes' || screen === 'multi')) {
    setScreen('menu');
  }
  if (e.code === 'KeyR' && screen === 'drive') {
    session?.resetPlayer();
  }
});
window.addEventListener('resize', resize);

// ---------- Multiplayer (Tahap 8) ----------

/** Jeda kiriman posisi ke server, dalam detik (10 kali per detik). */
const NET_SEND_INTERVAL = 0.1;

interface RemoteCar {
  car: Car;
  name: string;
  x: number;
  z: number;
  h: number;
  tx: number;
  tz: number;
  th: number;
}

const remotes = new Map<string, RemoteCar>();
let netId: string | null = null;
let netSelfName = 'Pemain';
let netRoomCode = '';
let netSendClock = 0;

const angleDiff = (to: number, from: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

function setNetStatus(text: string): void {
  netStatus.textContent = text;
}

function addRemote(p: NetPlayer): void {
  if (p.id === netId || remotes.has(p.id)) return;
  const c = new Car();
  c.setLoadout(carById(p.car), p.color);
  scene.add(c.group);
  c.teleport(p.x, p.z, p.h);
  remotes.set(p.id, { car: c, name: p.name, x: p.x, z: p.z, h: p.h, tx: p.x, tz: p.z, th: p.h });
}

function removeRemote(id: string): void {
  const r = remotes.get(id);
  if (!r) return;
  r.car.destroy();
  remotes.delete(id);
}

function clearRemotes(): void {
  for (const id of [...remotes.keys()]) removeRemote(id);
}

function renderNetPlayers(): void {
  netPlayers.replaceChildren();
  if (netId === null) return;
  const names = [`${netSelfName} (kamu)`, ...[...remotes.values()].map((r) => r.name)];
  for (const name of names) {
    const row = document.createElement('div');
    row.className = 'net-player';
    row.textContent = name;
    netPlayers.appendChild(row);
  }
}

function onNetMessage(m: ServerMsg): void {
  switch (m.t) {
    case 'welcome':
      netId = m.id;
      clearRemotes();
      for (const p of m.players) addRemote(p);
      netRoomCode = m.room;
      setNetStatus(`Terhubung sebagai ${netSelfName} · Room ${m.room}`);
      if (screen !== 'drive') startSession('freedrive');
      renderNetPlayers();
      break;
    case 'join':
      addRemote(m.player);
      renderNetPlayers();
      break;
    case 'leave':
      removeRemote(m.id);
      renderNetPlayers();
      break;
    case 'state': {
      const r = remotes.get(m.id);
      if (r) {
        r.tx = m.x;
        r.tz = m.z;
        r.th = m.h;
      }
      break;
    }
    case 'error':
      setNetStatus(`Server: ${m.msg}`);
      break;
  }
}

function onNetClose(reason: string): void {
  netId = null;
  clearRemotes();
  setNetStatus(reason);
  netConnect.disabled = false;
  netDisconnect.disabled = true;
  renderNetPlayers();
}

const net = new NetClient(onNetMessage, onNetClose);

/** Mengirim posisi mobil dan menggerakkan mobil pemain lain ke posisi terakhir yang diterima. */
function updateNet(dt: number): void {
  if (screen === 'drive' && netId !== null && net.open) {
    netSendClock += dt;
    if (netSendClock >= NET_SEND_INTERVAL) {
      netSendClock = 0;
      net.send(encodeState(car.x, car.z, car.heading));
    }
  }
  const k = 1 - Math.exp(-12 * dt);
  for (const r of remotes.values()) {
    if (Math.hypot(r.tx - r.x, r.tz - r.z) > 200) {
      r.x = r.tx;
      r.z = r.tz;
      r.h = r.th;
    } else {
      r.x += (r.tx - r.x) * k;
      r.z += (r.tz - r.z) * k;
      r.h += angleDiff(r.th, r.h) * k;
    }
    r.car.teleport(r.x, r.z, r.h);
  }
}

el('btn-multi').addEventListener('click', () => setScreen('multi'));
el('btn-multi-back').addEventListener('click', () => setScreen('menu'));
netConnect.addEventListener('click', () => {
  const url = netUrl.value.trim();
  if (!/^wss?:\/\//.test(url)) {
    setNetStatus('Alamat harus diawali ws:// atau wss://');
    return;
  }
  netSelfName = cleanName(netName.value);
  save.profileName = netSelfName;
  writeSave(save);
  netConnect.disabled = true;
  netDisconnect.disabled = false;
  setNetStatus('Menghubungkan...');
  // Kegagalan sudah dilaporkan lewat onNetClose
  net.connect(url, encodeHello(netSelfName, save.selected, colorOf(save, save.selected), netRoom.value)).catch(() => {});
});
netDisconnect.addEventListener('click', () => net.close());

// ---------- Loop utama ----------

let last = performance.now();
let lastDamage = 0;

function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  const controls = input.read();

  // Bunyi tabrakan: dari kenaikan kerusakan mobil pemain
  const dd = car.damage - lastDamage;
  if (dd > 0.01) sound.play('crash', crashLevel(dd));
  lastDamage = car.damage;
  sound.update({
    active: screen === 'drive',
    speed: car.speed,
    throttle: controls.throttle,
    drifting: car.drifting,
    nitro: car.boosting,
  });

  if (screen === 'garage') {
    garage.update(dt);
    renderer.render(garage.scene, garage.camera);
    requestAnimationFrame(frame);
    return;
  }

  if (screen === 'drive' && session) {
    session.update(dt, controls, settings.steerSensitivity);
    emitSmoke(dt);
    updateHud();
    updateModeHud();
  }
  if (session?.result && !session.settled) settle(session);
  syncResult();

  updateNet(dt);
  effects.update(dt);
  world.follow(car.x, car.z);
  updateCamera(dt, screen === 'drive');
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// ---------- Mulai ----------

// PWA: service worker agar aplikasi bisa dibuka saat offline (bukan APK)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Tanpa service worker permainan tetap berjalan normal
    });
  });
}

// Browser hanya mengizinkan suara setelah ada gestur pemain
const unlockAudio = (): void => sound.unlock();
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', unlockAudio);
document.addEventListener('click', (e) => {
  if (e.target instanceof HTMLElement && e.target.closest('.btn')) sound.play('click');
});

netUrl.value = `ws://${window.location.hostname || 'localhost'}:8787`;
setNetStatus('Belum terhubung.');
applySettingsToUi();
applyQuality();
buildEnvControls();
applyEnvironment();
renderModes();
setScreen('menu');
requestAnimationFrame((t) => {
  last = t;
  frame(t);
});
