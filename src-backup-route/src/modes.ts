// Daftar mode permainan, hadiah, dan aturan angka yang dipakai bersama oleh session dan menu.
import type { Difficulty } from './ai';

export type ModeId = 'race' | 'duel' | 'knockout' | 'timetrial' | 'freedrive' | 'police';

export interface ModeDef {
  id: ModeId;
  name: string;
  desc: string;
  /** Ringkasan singkat untuk kartu di menu. */
  info: string;
  /** Panjang lintasan (m). 0 = tanpa garis finis. */
  course: number;
  /** Jumlah lawan balap (polisi tidak dihitung). */
  rivals: number;
  /** Tingkat kesulitan lawan, dipakai bergilir. */
  ladder: Difficulty[];
}

export const MODES: ModeDef[] = [
  {
    id: 'race', name: 'RACE',
    desc: 'Sprint 2,5 km. Lewati lima rival dan rebut posisi pertama.',
    info: '2,5 km · 6 mobil', course: 2500, rivals: 5,
    ladder: ['easy', 'easy', 'medium', 'medium', 'hard'],
  },
  {
    id: 'duel', name: 'DUEL',
    desc: 'Satu lawan satu. Buktikan siapa yang paling cepat.',
    info: '1,5 km · 2 mobil', course: 1500, rivals: 1,
    ladder: ['medium'],
  },
  {
    id: 'knockout', name: 'KNOCKOUT',
    desc: 'Yang paling belakang tersingkir. Jangan sampai jadi yang berikutnya.',
    info: 'Tanpa batas · gugur tiap 12 dtk', course: 0, rivals: 5,
    ladder: ['easy', 'medium', 'medium', 'hard', 'hard'],
  },
  {
    id: 'timetrial', name: 'TIME TRIAL',
    desc: 'Satu lintasan, satu target: pecahkan catatan waktumu.',
    info: '2 km · solo', course: 2000, rivals: 0,
    ladder: [],
  },
  {
    id: 'freedrive', name: 'FREE DRIVE',
    desc: 'Jelajahi jalanan dan kenali mobilmu. Tidak ada batas waktu.',
    info: 'Tanpa lawan', course: 0, rivals: 0,
    ladder: [],
  },
  {
    id: 'police', name: 'POLICE CHASE',
    desc: 'Kejar-kejaran di jalan kota. Bertahan sampai waktu habis.',
    info: '60 dtk · kabur dari polisi', course: 0, rivals: 0,
    ladder: [],
  },
];

export const KNOCKOUT_INTERVAL = 12;   // detik antar eliminasi
export const POLICE_SURVIVE = 60;      // detik untuk lolos
export const POLICE_SURVIVE_PAY = 6000;
export const POLICE_PER_SEC = 50;      // hadiah jika tertangkap: per detik bertahan
export const POLICE_SPAWN_EVERY = 15;  // detik antar polisi baru
export const POLICE_MAX = 4;
export const DUEL_WIN = 7000;
export const DUEL_LOSE = 1500;
const RACE_PAYOUT = [9000, 5500, 3500, 2000, 1000, 500];

export function racePayout(place: number): number {
  return RACE_PAYOUT[place - 1] ?? 0;
}

export function knockoutPayout(place: number): number {
  if (place === 1) return 9000;
  if (place === 2) return 4000;
  if (place === 3) return 2000;
  return 800;
}

export function modeById(id: ModeId): ModeDef {
  return MODES.find((m) => m.id === id) ?? MODES[4];
}

/** Kunci penyimpanan waktu terbaik, misalnya "timetrial-2000". */
export function bestKey(m: ModeDef): string {
  return `${m.id}-${m.course}`;
}

/** Format waktu: mm:ss.cc */
export function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
}

/** Format jarak dengan koma desimal bahasa Indonesia. */
export function fmtDist(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(2).replace('.', ',')} km`;
  return `${Math.round(meters)} m`;
}
