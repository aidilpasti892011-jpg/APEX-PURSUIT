// Satu sesi permainan: grid, countdown, lawan, aturan tiap mode, dan hasil akhir.
import * as THREE from 'three';
import { Car } from './car';
import type { DriveInput } from './input';
import { CARS, NO_UPGRADES, PAINTS, type CarSpec } from './cars';
import { AiDriver, LANES, NEUTRAL, type Difficulty } from './ai';
import { resolveContacts, type Contact } from './contact';
import { impactDamage } from './damage';
import type { Effects } from './effects';
import { Gates } from './track';
import {
  DUEL_LOSE, DUEL_WIN, KNOCKOUT_INTERVAL, POLICE_MAX, POLICE_PER_SEC, POLICE_SPAWN_EVERY,
  POLICE_SURVIVE, POLICE_SURVIVE_PAY, fmtDist, fmtTime, knockoutPayout, racePayout, type ModeDef, type ModeId,
} from './modes';

const COUNTDOWN_SECONDS = 3;
const GO_FLASH_SECONDS = 0.9;
const GRID_ROW_GAP = 12;           // jarak antar baris grid (m)
const RIVAL_NAMES = ['VEGA', 'RAZOR', 'ORION', 'KITE', 'BLAZE'];
const POLICE_SPEC: CarSpec = CARS[1];
const POLICE_PAINT = PAINTS[5].color; // Putih
const RIVAL_SPEC_OFFSETS = [0, 1, 0, -1, 1];

/** Jumlah percikan dari satu tabrakan, mengikuti besarnya (m/s). */
const sparkCount = (impact: number): number => Math.min(16, 4 + Math.round(impact));

export interface SessionUi {
  banner(text: string): void;
  countdown(text: string | null): void;
}

export interface SessionResult {
  title: string;
  lines: string[];
  payout: number;
  /** Waktu tempuh (detik), hanya untuk mode yang diukur waktunya. */
  timeSeconds: number | null;
  /** Catatan tambahan, misalnya rekor baru. Diisi setelah hasil dicatat. */
  note?: string;
  outcome: SessionOutcome;
  mode: ModeId;
}

/** Hasil akhir yang dipakai sistem progres (misi dan XP). */
export interface SessionOutcome {
  /** Posisi akhir (1 = juara). null bila tidak berlaku, misalnya Police Chase. */
  place: number | null;
  won: boolean;
  survived: boolean;
}

export interface HudRow {
  label: string;
  value: string;
}

export interface SessionOptions {
  mode: ModeDef;
  scene: THREE.Scene;
  player: Car;
  bestSeconds: number | null;
  playerLevel: number;
  ui: SessionUi;
  /** Efek percikan. Opsional, agar uji headless tetap bisa berjalan tanpa efek. */
  effects?: Effects;
}

interface Rival {
  name: string;
  car: Car;
  ai: AiDriver;
  police: boolean;
  /** Gugur (knockout). Mobil ini dibekukan dan tidak ikut tabrakan. */
  out: boolean;
  finishTime: number | null;
  lights: { red: THREE.Mesh; blue: THREE.Mesh } | null;
}

interface Entry {
  car: Car;
  /** null berarti pemain. */
  rival: Rival | null;
}

/** Menambahkan lampu sirene di atap mobil polisi. */
function addLightBar(car: Car, spec: CarSpec): { red: THREE.Mesh; blue: THREE.Mesh } {
  const s = spec.shape;
  const y = 0.28 + s.bodyH + s.cabinH + 0.18;
  const geo = new THREE.BoxGeometry(0.42, 0.14, 0.3);
  const red = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xff2b2b }));
  const blue = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x2b6bff }));
  red.position.set(-0.24, y, s.cabinZ);
  blue.position.set(0.24, y, s.cabinZ);
  car.group.add(red, blue);
  return { red, blue };
}

export class Session {
  readonly mode: ModeDef;
  status: 'countdown' | 'running' | 'done';
  result: SessionResult | null = null;
  /** Diisi true setelah hadiah dan rekor dicatat, agar tidak dobel. */
  settled = false;
  /** Waktu sejak GO (detik). */
  elapsed = 0;

  private readonly scene: THREE.Scene;
  private readonly player: Car;
  private readonly ui: SessionUi;
  private readonly effects: Effects | null;
  private readonly bestSeconds: number | null;
  private readonly playerLevel: number;
  private readonly rivals: Rival[] = [];
  private readonly gates: Gates;
  private countLeft: number;
  private goFlash = 0;
  private finishers = 0;
  private playerFinish: number | null = null;
  private playerPlace = 0;
  private nextElim = KNOCKOUT_INTERVAL;
  private nextSpawn = POLICE_SPAWN_EVERY;
  private topSpeed = 0;
  private blink = 0;

  constructor(o: SessionOptions) {
    this.mode = o.mode;
    this.playerLevel = Math.max(1, Math.min(10, Math.floor(o.playerLevel)));
    this.scene = o.scene;
    this.player = o.player;
    this.ui = o.ui;
    this.effects = o.effects ?? null;
    // Setiap sesi dimulai dengan mobil yang sudah diperbaiki
    this.player.repair();
    this.bestSeconds = o.bestSeconds;
    this.gates = new Gates(o.scene);

    this.countLeft = o.mode.id === 'freedrive' ? 0 : COUNTDOWN_SECONDS;
    this.status = this.countLeft > 0 ? 'countdown' : 'running';

    this.player.reset();
    const startX = o.mode.rivals > 0 ? LANES[0] : 0;
    this.player.teleport(startX, 0, 0);
    this.spawnGrid();
    this.setupGates();
    if (o.mode.id === 'police') {
      this.spawnPolice();
      this.spawnPolice();
    }
    this.ui.countdown(this.status === 'countdown' ? String(COUNTDOWN_SECONDS) : null);
  }

  // ---------- Siklus utama ----------

  /** Dipanggil setiap frame saat layar mengemudi aktif. */
  update(dt: number, raw: DriveInput, sensitivity: number): void {
    this.blink += dt;

    if (this.status === 'countdown') {
      this.countLeft -= dt;
      if (this.countLeft > 0) {
        this.ui.countdown(String(Math.ceil(this.countLeft)));
      } else {
        this.status = 'running';
        this.goFlash = GO_FLASH_SECONDS;
        this.ui.countdown('GO!');
      }
      this.player.update(dt, NEUTRAL, sensitivity);
      this.stepRivals(dt, false);
      this.showLights();
      return;
    }

    if (this.goFlash > 0) {
      this.goFlash -= dt;
      if (this.goFlash <= 0) this.ui.countdown(null);
    }

    if (this.status === 'done') {
      this.player.update(dt, NEUTRAL, sensitivity);
      this.stepRivals(dt, false);
      this.showLights();
      return;
    }

    this.elapsed += dt;
    this.player.update(dt, raw, sensitivity);
    this.topSpeed = Math.max(this.topSpeed, this.player.speed);
    this.stepRivals(dt, true);
    const contacts = resolveContacts(this.activeCars());
    this.applyCollisionDamage(contacts);
    this.checkFinish();
    if (this.status === 'running') this.checkModeRules(contacts);
    this.showLights();
  }

  /** Kerusakan dan percikan dari tabrakan antar mobil dan dinding. */
  private applyCollisionDamage(contacts: Contact[]): void {
    for (const c of contacts) {
      if (c.impact <= 0) continue;
      const d = impactDamage(c.impact);
      if (d > 0) {
        c.a.addDamage(d);
        c.b.addDamage(d);
      }
      if (c.impact > 3) this.effects?.emitSparks(c.x, 0.7, c.z, sparkCount(c.impact));
    }
    for (const e of this.activeCars()) {
      const hit = e.takeWallHit();
      if (hit) this.effects?.emitSparks(hit.x, 0.6, hit.z, sparkCount(hit.speed));
    }
  }

  /** Mengulang posisi pemain. Hanya diizinkan di Free Drive. */
  resetPlayer(): void {
    if (this.mode.id === 'freedrive') this.player.reset();
  }

  /** Melepas semua lawan dan garis dari scene. Dipanggil saat sesi diganti atau dibuang. */
  dispose(): void {
    for (const r of this.rivals) r.car.destroy();
    this.rivals.length = 0;
    this.gates.dispose();
    this.ui.countdown(null);
  }

  /** Baris informasi untuk HUD. Urutannya menentukan slot tampilan. */
  hud(): HudRow[] {
    const m = this.mode;
    const alive = this.aliveEntries();
    const pos = 1 + alive.filter((e) => e.car.z > this.player.z).length;
    const remain = Math.max(0, m.course - this.player.z);
    switch (m.id) {
      case 'race':
      case 'duel':
        return [
          { label: 'POS', value: `${pos}/${alive.length}` },
          { label: 'JARAK', value: fmtDist(remain) },
          { label: 'WAKTU', value: fmtTime(this.elapsed) },
        ];
      case 'timetrial':
        return [
          { label: 'JARAK', value: fmtDist(remain) },
          { label: 'WAKTU', value: fmtTime(this.elapsed) },
          { label: 'REKOR', value: this.bestSeconds === null ? '--' : fmtTime(this.bestSeconds) },
        ];
      case 'knockout':
        return [
          { label: 'POS', value: `${pos}/${alive.length}` },
          { label: 'GUGUR DALAM', value: `${Math.max(0, Math.ceil(this.nextElim - this.elapsed))} dtk` },
          { label: 'WAKTU', value: fmtTime(this.elapsed) },
        ];
      case 'police':
        return [
          { label: 'BERTAHAN', value: `${Math.max(0, Math.ceil(POLICE_SURVIVE - this.elapsed))} dtk` },
          { label: 'POLISI', value: String(this.policeCount()) },
          { label: 'LAJU', value: `${Math.round(this.player.speed * 3.6)} km/j` },
        ];
      case 'freedrive':
        return [
          { label: 'JARAK' , value: fmtDist(Math.max(0, this.player.z)) },
          { label: 'TOP SPEED', value: `${Math.round(this.topSpeed * 3.6)} km/j` },
        ];
      default:
        return [];
    }
  }

  // ---------- Persiapan ----------

  private spawnGrid(): void {
    const m = this.mode;
    for (let i = 0; i < m.rivals; i++) {
      const slot = i + 1;
      const lane = slot % LANES.length;
      const car = new Car();
      car.setLoadout(this.rivalSpec(i), PAINTS[(i + 2) % PAINTS.length].color, NO_UPGRADES);
      this.scene.add(car.group);
      car.teleport(LANES[lane], -Math.floor(slot / LANES.length) * GRID_ROW_GAP, 0);
      this.rivals.push({
        name: RIVAL_NAMES[i % RIVAL_NAMES.length],
        car,
        ai: new AiDriver(car, lane, this.difficultyAt(i)),
        police: false,
        out: false,
        finishTime: null,
        lights: null,
      });
    }
  }

  private setupGates(): void {
    const m = this.mode;
    if (m.id === 'freedrive') {
      this.gates.clear();
      return;
    }
    const lines: { z: number; kind: 'start' | 'finish' }[] = [{ z: 0, kind: 'start' }];
    if (m.course > 0) lines.push({ z: m.course, kind: 'finish' });
    this.gates.set(lines);
  }

  /** Mobil lawan: model sedikit berbeda dari pemain, dipilih mengikuti mobil pemain. */
  private rivalSpec(i: number): CarSpec {
    const base = Math.max(0, CARS.findIndex((c) => c.id === this.player.spec.id));
    const offset = RIVAL_SPEC_OFFSETS[i % RIVAL_SPEC_OFFSETS.length];
    return CARS[Math.min(CARS.length - 1, Math.max(0, base + offset))];
  }

  private difficultyAt(_i: number): Difficulty {
    if (this.playerLevel <= 3) return 'easy';
    if (this.playerLevel <= 6) return 'medium';
    if (this.playerLevel <= 9) return 'hard';
    return 'expert';
  }

  // ---------- Langkah mobil lawan ----------

  private stepRivals(dt: number, live: boolean): void {
    const all = this.activeCars();
    for (const r of this.rivals) {
      if (r.out) continue;
      if (!live || r.finishTime !== null) {
        r.car.update(dt, NEUTRAL, 1);
        continue;
      }
      if (r.police) {
        r.car.update(dt, this.policeInput(r), 1);
        continue;
      }
      r.ai.updateLane(dt, all);
      const pace = r.ai.pace;
      r.car.update(
        dt,
        r.ai.drive({
          targetX: LANES[r.ai.lane],
          targetSpeed: r.car.topSpeedMs * pace,
          boost: pace >= 0.97 && r.car.nitro > 0.5,
        }),
        1,
      );
    }
  }

  /**
   * Polisi mengejar pemain. Dari jauh mereka menyusul pelan (2 m/s lebih cepat),
   * lalu dekat dengan pemain mereka hanya mengimbangi kecepatan. Jadi pemain tertangkap
   * bila berhenti atau melambat, bukan semata karena mobil polisi lebih kencang.
   */
  private policeInput(r: Rival): DriveInput {
    const p = this.player;
    const dz = r.car.z - p.z;
    const targetSpeed = dz < -25
      ? Math.min(r.car.topSpeedMs * 0.97, p.speed + 2)
      : Math.max(p.speed - 0.5, 12);
    return r.ai.drive({ targetX: p.x, targetSpeed, boost: false });
  }

  // ---------- Garis finis ----------

  private checkFinish(): void {
    const m = this.mode;
    if (m.course <= 0) return;

    if (this.playerFinish === null && this.player.z >= m.course) {
      this.playerFinish = this.elapsed;
      this.playerPlace = this.finishers + 1;
      this.finishers++;
      this.ui.banner('FINIS!');
      if (m.id === 'duel') this.endDuel(true);
      else if (m.id === 'timetrial') this.endTimeTrial();
      else this.endRace();
      return;
    }

    for (const r of this.rivals) {
      if (r.out || r.police || r.finishTime !== null) continue;
      if (r.car.z >= m.course) {
        r.finishTime = this.elapsed;
        this.finishers++;
        if (m.id === 'duel' && this.playerFinish === null) {
          this.endDuel(false);
          return;
        }
        this.ui.banner(`${r.name} FINIS`);
      }
    }
  }

  // ---------- Aturan tiap mode ----------

  private checkModeRules(contacts: Contact[]): void {
    if (this.mode.id === 'knockout') {
      if (this.elapsed >= this.nextElim) {
        this.nextElim += KNOCKOUT_INTERVAL;
        this.eliminateLast();
      }
      if (this.status === 'running') {
        const alive = this.aliveEntries();
        if (alive.length === 1 && alive[0].rival === null) this.endKnockout(1);
      }
      return;
    }

    if (this.mode.id === 'police') {
      if (this.elapsed >= this.nextSpawn) {
        this.nextSpawn += POLICE_SPAWN_EVERY;
        this.spawnPolice();
      }
      const caught = contacts.some(
        (c) => (c.a === this.player && this.isPolice(c.b)) || (c.b === this.player && this.isPolice(c.a)),
      );
      if (caught) this.endPolice(false);
      else if (this.elapsed >= POLICE_SURVIVE) this.endPolice(true);
    }
  }

  private eliminateLast(): void {
    const alive = this.aliveEntries();
    if (alive.length <= 1) return;
    alive.sort((a, b) => a.car.z - b.car.z);
    const last = alive[0];
    if (last.rival === null) {
      this.endKnockout(alive.length);
      return;
    }
    last.rival.out = true;
    last.car.group.visible = false;
    this.ui.banner(`${last.rival.name} GUGUR!`);
  }

  private spawnPolice(): void {
    if (this.policeCount() >= POLICE_MAX) return;
    const lane = Math.floor(Math.random() * LANES.length);
    const car = new Car();
    car.setLoadout(POLICE_SPEC, POLICE_PAINT, NO_UPGRADES);
    const lights = addLightBar(car, POLICE_SPEC);
    this.scene.add(car.group);
    car.teleport(LANES[lane], this.player.z - 34 - Math.random() * 12, 0);
    this.rivals.push({
      name: 'POLISI',
      car,
      ai: new AiDriver(car, lane, 'hard'),
      police: true,
      out: false,
      finishTime: null,
      lights,
    });
    this.ui.banner(this.policeCount() > 1 ? 'POLISI BERTAMBAH!' : 'POLISI MENGEJAR!');
  }

  private showLights(): void {
    const on = Math.floor(this.blink * 4) % 2 === 0;
    for (const r of this.rivals) {
      if (!r.lights) continue;
      r.lights.red.visible = on;
      r.lights.blue.visible = !on;
    }
  }

  // ---------- Hasil ----------

  private endRace(): void {
    const total = this.racerCount();
    const p = this.playerPlace;
    const t = this.playerFinish ?? this.elapsed;
    this.endWith(
      p === 1 ? 'JUARA!' : `FINIS DI POSISI ${p}`,
      [`Posisi akhir: ${p} dari ${total}`, `Waktu: ${fmtTime(t)}`],
      racePayout(p),
      t,
      { place: p, won: p === 1, survived: false },
    );
  }

  private endDuel(playerWon: boolean): void {
    if (playerWon) {
      this.endWith(
        'MENANG!',
        ['Kamu finis lebih dulu.', `Waktu: ${fmtTime(this.elapsed)}`],
        DUEL_WIN,
        this.elapsed,
        { place: 1, won: true, survived: false },
      );
    } else {
      this.endWith('KALAH', ['Lawan finis lebih dulu.'], DUEL_LOSE, null, { place: 2, won: false, survived: false });
    }
  }

  private endTimeTrial(): void {
    const t = this.playerFinish ?? this.elapsed;
    this.endWith('FINIS!', [`Waktu: ${fmtTime(t)}`], 0, t, { place: 1, won: true, survived: false });
  }

  private endKnockout(place: number): void {
    const total = this.racerCount();
    if (place === 1) {
      this.endWith(
        'PEMENANG!',
        ['Kamu bertahan sampai satu mobil tersisa.', `Waktu: ${fmtTime(this.elapsed)}`],
        knockoutPayout(1),
        null,
        { place: 1, won: true, survived: false },
      );
      return;
    }
    this.endWith(
      `GUGUR DI POSISI ${place}`,
      [`Posisi akhir: ${place} dari ${total}`, `Bertahan: ${fmtTime(this.elapsed)}`],
      knockoutPayout(place),
      null,
      { place, won: false, survived: false },
    );
  }

  private endPolice(survived: boolean): void {
    if (survived) {
      this.endWith('LOLOS!', [`Kamu kabur selama ${POLICE_SURVIVE} detik.`], POLICE_SURVIVE_PAY, null, {
        place: null,
        won: true,
        survived: true,
      });
      return;
    }
    const secs = Math.floor(Math.min(this.elapsed, POLICE_SURVIVE));
    this.endWith(
      'TERTANGKAP!',
      [`Kamu bertahan ${secs} dari ${POLICE_SURVIVE} detik.`],
      secs * POLICE_PER_SEC,
      null,
      { place: null, won: false, survived: false },
    );
  }

  private endWith(
    title: string,
    lines: string[],
    payout: number,
    timeSeconds: number | null,
    outcome: SessionOutcome,
  ): void {
    const all = payout > 0 ? [...lines, `Hadiah: $ ${payout.toLocaleString('id-ID')}`] : lines;
    this.result = { title, lines: all, payout, timeSeconds, outcome, mode: this.mode.id };
    this.status = 'done';
    this.ui.countdown(null);
  }

  // ---------- Pembantu ----------

  /** Semua mobil yang masih ikut fisika dan tabrakan (pemain, lawan, polisi yang belum gugur). */
  private activeCars(): Car[] {
    return [this.player, ...this.rivals.filter((r) => !r.out).map((r) => r.car)];
  }

  /** Pemain dan lawan balap yang masih bertahan (polisi tidak dihitung). */
  private aliveEntries(): Entry[] {
    const list: Entry[] = [{ car: this.player, rival: null }];
    for (const r of this.rivals) {
      if (!r.out && !r.police) list.push({ car: r.car, rival: r });
    }
    return list;
  }

  /** Jumlah pembalap termasuk pemain (tanpa polisi), untuk tampilan posisi. */
  private racerCount(): number {
    return 1 + this.rivals.filter((r) => !r.police).length;
  }

  private policeCount(): number {
    return this.rivals.filter((r) => r.police && !r.out).length;
  }

  private isPolice(car: Car): boolean {
    return this.rivals.some((r) => r.police && r.car === car);
  }
}
