import { CARS, DEFAULT_COLOR, MAX_LEVEL, NO_UPGRADES, type Levels } from './cars';
import { MISSIONS } from './progress';

const MISSION_IDS = MISSIONS.map((m) => m.id);

/** Nama profil: tanpa karakter kontrol, maksimum 16 karakter, tidak boleh kosong. */
export function cleanProfileName(v: unknown): string {
  if (typeof v !== 'string') return 'Pemain';
  const s = v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 16);
  return s.length > 0 ? s : 'Pemain';
}

export interface SaveData {
  money: number;
  owned: string[];
  selected: string;
  colors: Record<string, number>;
  /** Level upgrade per mobil: [mesin, transmisi, ban, nitro] */
  upgrades: Record<string, Levels>;
  /** Waktu terbaik per mode dalam detik. Kunci: lihat bestKey() di modes.ts. */
  bestTimes: Record<string, number>;
  /** Total XP. Level dihitung dari XP di progress.ts (Tahap 7). */
  xp: number;
  /** Misi yang sudah selesai. Setiap misi hanya memberi hadiah sekali. */
  missions: string[];
  /** Nama profil pemain (1 sampai 16 karakter). */
  profileName: string;
}

const KEY = 'apex-pursuit:save';
const START_MONEY = 30000;

function fresh(): SaveData {
  return {
    money: START_MONEY,
    owned: [CARS[0].id],
    selected: CARS[0].id,
    colors: {},
    upgrades: {},
    bestTimes: {},
    xp: 0,
    missions: [],
    profileName: 'Pemain',
  };
}

/** Membaca progres dari penyimpanan lokal. Data yang rusak diganti data awal. */
export function loadSave(): SaveData {
  const base = fresh();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const p = JSON.parse(raw) as Partial<SaveData>;
    const ids = new Set(CARS.map((c) => c.id));
    const owned = Array.isArray(p.owned) ? p.owned.filter((id) => ids.has(id)) : [];
    if (!owned.includes(CARS[0].id)) owned.unshift(CARS[0].id);
    const colors: Record<string, number> = {};
    if (p.colors && typeof p.colors === 'object') {
      for (const [id, c] of Object.entries(p.colors)) {
        if (ids.has(id) && typeof c === 'number' && Number.isInteger(c) && c >= 0 && c <= 0xffffff) colors[id] = c;
      }
    }
    const upgrades: Record<string, Levels> = {};
    if (p.upgrades && typeof p.upgrades === 'object') {
      for (const [id, lv] of Object.entries(p.upgrades)) {
        if (!ids.has(id) || !Array.isArray(lv)) continue;
        upgrades[id] = NO_UPGRADES.map((_, i) => {
          const n = Number(lv[i]);
          return Number.isFinite(n) ? Math.min(MAX_LEVEL, Math.max(0, Math.floor(n))) : 0;
        });
      }
    }
    const bestTimes: Record<string, number> = {};
    if (p.bestTimes && typeof p.bestTimes === 'object') {
      for (const [key, t] of Object.entries(p.bestTimes)) {
        if (key.length <= 40 && typeof t === 'number' && Number.isFinite(t) && t > 0 && t <= 86_400) bestTimes[key] = t;
      }
    }
    const missionIds = new Set(MISSION_IDS);
    const missions = Array.isArray(p.missions)
      ? [...new Set(p.missions.filter((m): m is string => typeof m === 'string' && missionIds.has(m)))]
      : [];
    const profileName = cleanProfileName(p.profileName);
    return {
      profileName,
      xp: typeof p.xp === 'number' && Number.isFinite(p.xp) && p.xp >= 0 ? Math.min(1_000_000_000, Math.floor(p.xp)) : 0,
      missions,
      money: typeof p.money === 'number' && Number.isFinite(p.money) && p.money >= 0 ? Math.min(1_000_000_000, Math.floor(p.money)) : base.money,
      owned,
      selected: typeof p.selected === 'string' && owned.includes(p.selected) ? p.selected : CARS[0].id,
      colors,
      upgrades,
      bestTimes,
    };
  } catch {
    return base;
  }
}

export function writeSave(data: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Penyimpanan tidak tersedia; progres hanya berlaku untuk sesi ini.
  }
}

export function colorOf(data: SaveData, id: string): number {
  return data.colors[id] ?? DEFAULT_COLOR;
}

export function levelsOf(data: SaveData, id: string): Levels {
  return data.upgrades[id] ?? [...NO_UPGRADES];
}

/** Waktu terbaik untuk satu mode, atau null jika belum pernah dicatat. */
export function bestTimeOf(data: SaveData, key: string): number | null {
  return data.bestTimes[key] ?? null;
}

/** Menyimpan waktu bila lebih cepat dari rekor sebelumnya. Mengembalikan true jika ini rekor baru. */
export function recordTime(data: SaveData, key: string, seconds: number): boolean {
  const prev = data.bestTimes[key];
  if (prev !== undefined && prev <= seconds) return false;
  data.bestTimes[key] = Math.round(seconds * 100) / 100;
  writeSave(data);
  return true;
}
