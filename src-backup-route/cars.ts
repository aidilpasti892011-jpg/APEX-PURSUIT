// Katalog mobil (semua desain dan nama orisinal) dan konversi statistik -> parameter fisika.

export interface CarShape {
  length: number;
  width: number;
  bodyH: number;
  cabinW: number;
  cabinH: number;
  cabinLen: number;
  cabinZ: number;
  frontZ: number;
  rearZ: number;
  wheelR: number;
  tireW: number;
  spoiler: 'lip' | 'wing';
  hoodScoop: boolean;
}

export interface CarSpec {
  id: string;
  name: string;
  tagline: string;
  /** Harga dalam uang game. 0 = mobil awal (sudah dimiliki). */
  price: number;
  /** km/jam */
  topSpeed: number;
  /** detik, 0 sampai 100 km/jam */
  accel: number;
  /** tenaga (HP) */
  power: number;
  /** 0.5 - 1.0 */
  handling: number;
  shape: CarShape;
}

export const CARS: CarSpec[] = [
  {
    id: 'falcon-s', name: 'FALCON S', tagline: 'Hatchback sport yang lincah. Mobil awal.', price: 0,
    topSpeed: 190, accel: 5.2, power: 210, handling: 0.78,
    shape: { length: 4.0, width: 1.84, bodyH: 0.5, cabinW: 1.6, cabinH: 0.62, cabinLen: 2.1, cabinZ: -0.15,
      frontZ: 1.3, rearZ: -1.25, wheelR: 0.33, tireW: 0.26, spoiler: 'lip', hoodScoop: false },
  },
  {
    id: 'viper-rx', name: 'VIPER RX', tagline: 'Coupe ringan, belokan tajam.', price: 22000,
    topSpeed: 235, accel: 4.1, power: 340, handling: 0.86,
    shape: { length: 4.4, width: 1.9, bodyH: 0.5, cabinW: 1.68, cabinH: 0.5, cabinLen: 1.9, cabinZ: -0.3,
      frontZ: 1.4, rearZ: -1.35, wheelR: 0.34, tireW: 0.28, spoiler: 'lip', hoodScoop: false },
  },
  {
    id: 'titan-gt', name: 'TITAN GT', tagline: 'Muscle car bermesin besar. Kencang lurus, berat di tikungan.', price: 34000,
    topSpeed: 255, accel: 3.9, power: 520, handling: 0.72,
    shape: { length: 4.8, width: 2.0, bodyH: 0.62, cabinW: 1.75, cabinH: 0.5, cabinLen: 1.9, cabinZ: -0.55,
      frontZ: 1.55, rearZ: -1.5, wheelR: 0.36, tireW: 0.32, spoiler: 'lip', hoodScoop: true },
  },
  {
    id: 'phantom-r', name: 'PHANTOM R', tagline: 'Supercar rendah dengan sayap besar.', price: 70000,
    topSpeed: 295, accel: 3.0, power: 690, handling: 0.92,
    shape: { length: 4.5, width: 2.02, bodyH: 0.42, cabinW: 1.6, cabinH: 0.44, cabinLen: 1.7, cabinZ: -0.2,
      frontZ: 1.45, rearZ: -1.4, wheelR: 0.35, tireW: 0.34, spoiler: 'wing', hoodScoop: false },
  },
];

export const PAINTS: { name: string; color: number }[] = [
  { name: 'Merah', color: 0xd62828 },
  { name: 'Biru', color: 0x1d4ed8 },
  { name: 'Hijau', color: 0x15803d },
  { name: 'Kuning', color: 0xfacc15 },
  { name: 'Oranye', color: 0xf97316 },
  { name: 'Putih', color: 0xf1f5f9 },
  { name: 'Hitam', color: 0x1c1c1e },
  { name: 'Ungu', color: 0x7e22ce },
  { name: 'Perak', color: 0x9ca3af },
  { name: 'Pink', color: 0xec4899 },
];

export const DEFAULT_COLOR = PAINTS[0].color;

export function carById(id: string): CarSpec {
  return CARS.find((c) => c.id === id) ?? CARS[0];
}

/** Level upgrade berurutan: [mesin, transmisi, ban, nitro]. */
export type Levels = number[];
export const NO_UPGRADES: Levels = [0, 0, 0, 0];
export const MAX_LEVEL = 3;
export const UPGRADE_COST = [4000, 8000, 14000];
export const UPGRADES = [
  { id: 'engine', name: 'Mesin', desc: 'Kec. maks +4%, tenaga +8% per level' },
  { id: 'gearbox', name: 'Transmisi', desc: 'Akselerasi 6% lebih cepat per level' },
  { id: 'tires', name: 'Ban', desc: 'Handling +3 per level' },
  { id: 'nitro', name: 'Nitro', desc: 'Nitro 15% lebih awet per level' },
];

/** Statistik mobil setelah upgrade diterapkan. */
export function upgradedSpec(spec: CarSpec, lv: Levels): CarSpec {
  return {
    ...spec,
    topSpeed: Math.round(spec.topSpeed * (1 + 0.04 * lv[0])),
    power: Math.round(spec.power * (1 + 0.08 * lv[0])),
    accel: Math.round(spec.accel * (1 - 0.06 * lv[1]) * 10) / 10,
    handling: Math.min(1, spec.handling + 0.03 * lv[2]),
  };
}

export interface Physics {
  /** m/s */
  maxForward: number;
  /** m/s² di kecepatan rendah */
  engineAccel: number;
  /** peredaman kecepatan samping per detik */
  grip: number;
  /** pengali batas putaran badan mobil */
  yawScale: number;
  /** pengali pemakaian nitro (lebih kecil = lebih awet) */
  nitroDrain: number;
}

/** Mengubah statistik yang tampil di garasi menjadi parameter fisika. */
export function physicsFor(spec: CarSpec, levels: Levels = NO_UPGRADES): Physics {
  const engineAccel = (100 / 3.6 / spec.accel) * 1.1;
  // Batas kecepatan dihitung agar kecepatan seimbang (gas penuh, setelah hambatan udara
  // dan gulir) sama dengan topSpeed yang tampil di garasi.
  const v = spec.topSpeed / 3.6;
  const drag = 0.0009 * v * v + 0.02 * v;
  const maxForward = v / Math.sqrt(Math.max(0.2, 1 - drag / engineAccel));
  return {
    maxForward,
    engineAccel,
    grip: 5 + 5 * spec.handling,
    yawScale: 0.6 + 0.5 * spec.handling,
    nitroDrain: 1 - 0.15 * levels[3],
  };
}
