// Progres pemain Tahap 7: level dari XP, misi sekali selesai, dan kunci untuk mode, lingkungan, dan mobil.
// Semua fungsi di sini murni (tanpa DOM atau Three.js) agar bisa diuji headless.
import type { SessionResult } from './session';
import type { ModeId } from './modes';
import type { EnvId } from './environments';

export const MAX_LEVEL = 10;
const XP_STEP = 500;

/** Total XP yang dibutuhkan untuk mencapai level tertentu. Level 1 = 0 XP. */
export function xpForLevel(level: number): number {
  return (XP_STEP * (level - 1) * level) / 2;
}

/** Level dari total XP (1 sampai MAX_LEVEL). */
export function levelFor(xp: number): number {
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpForLevel(level + 1)) level++;
  return level;
}

export interface LevelInfo {
  level: number;
  /** XP yang sudah terkumpul di level ini. */
  into: number;
  /** XP yang dibutuhkan untuk naik level berikutnya. 0 bila sudah level maksimum. */
  need: number;
}

export function levelInfo(xp: number): LevelInfo {
  const level = levelFor(xp);
  if (level >= MAX_LEVEL) return { level, into: xp - xpForLevel(level), need: 0 };
  const base = xpForLevel(level);
  return { level, into: xp - base, need: xpForLevel(level + 1) - base };
}

export const MODE_MIN_LEVEL: Record<ModeId, number> = {
  freedrive: 1,
  race: 1,
  timetrial: 1,
  duel: 2,
  knockout: 3,
  police: 4,
};

export const ENV_MIN_LEVEL: Record<EnvId, number> = {
  city: 1,
  desert: 2,
  forest: 2,
  mountain: 3,
  bridge: 4,
  nightcity: 3,
};

export const CAR_MIN_LEVEL: Record<string, number> = {
  'falcon-s': 1,
  'viper-rx': 2,
  'titan-gt': 3,
  'phantom-r': 5,
};

export function modeUnlocked(xp: number, mode: ModeId): boolean {
  return levelFor(xp) >= MODE_MIN_LEVEL[mode];
}

export function envUnlocked(xp: number, env: EnvId): boolean {
  return levelFor(xp) >= ENV_MIN_LEVEL[env];
}

export function carUnlocked(xp: number, carId: string): boolean {
  return levelFor(xp) >= (CAR_MIN_LEVEL[carId] ?? 1);
}

export interface Mission {
  id: string;
  mode: ModeId;
  text: string;
  money: number;
  xp: number;
  test: (r: SessionResult) => boolean;
}

/** Misi. Setiap misi hanya memberi hadiah sekali. */
export const MISSIONS: Mission[] = [
  { id: 'race-top3', mode: 'race', text: 'Finis di posisi 3 besar', money: 1500, xp: 100,
    test: (r) => r.outcome.place !== null && r.outcome.place <= 3 },
  { id: 'race-win', mode: 'race', text: 'Juara balapan', money: 4000, xp: 200,
    test: (r) => r.outcome.won },
  { id: 'duel-win', mode: 'duel', text: 'Menangkan duel', money: 2500, xp: 120,
    test: (r) => r.outcome.won },
  { id: 'ko-top2', mode: 'knockout', text: 'Bertahan sampai posisi 2', money: 2000, xp: 120,
    test: (r) => r.outcome.place !== null && r.outcome.place <= 2 },
  { id: 'tt-sub50', mode: 'timetrial', text: 'Selesai di bawah 50 detik', money: 2000, xp: 150,
    test: (r) => r.timeSeconds !== null && r.timeSeconds < 50 },
  { id: 'police-escape', mode: 'police', text: 'Lolos dari polisi', money: 3000, xp: 150,
    test: (r) => r.outcome.survived },
];

/** XP dasar untuk setiap sesi selain Free Drive, ditambah sedikit dari hadiah. */
export function sessionXp(r: SessionResult): number {
  if (r.mode === 'freedrive') return 0;
  return 40 + Math.min(150, Math.floor(r.payout / 100));
}

export interface ProgressGain {
  xp: number;
  money: number;
  completed: Mission[];
}

/** Menghitung XP, uang, dan misi baru dari satu hasil sesi. Tidak mengubah data apa pun. */
export function progressFor(r: SessionResult, doneMissions: readonly string[]): ProgressGain {
  const completed = MISSIONS.filter((m) => m.mode === r.mode && !doneMissions.includes(m.id) && m.test(r));
  return {
    xp: sessionXp(r) + completed.reduce((sum, m) => sum + m.xp, 0),
    money: completed.reduce((sum, m) => sum + m.money, 0),
    completed,
  };
}
