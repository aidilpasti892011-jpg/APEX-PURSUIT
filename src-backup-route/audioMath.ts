// Rumus suara Tahap 9. Murni (tanpa Web Audio) agar bisa diuji headless.

export const DEFAULT_VOLUME = 0.7;

/** Volume 0 sampai 1. Nilai tidak valid dikembalikan ke default. */
export function clampVolume(v: number): number {
  if (!Number.isFinite(v)) return DEFAULT_VOLUME;
  return Math.min(1, Math.max(0, v));
}

/** Frekuensi dasar mesin (Hz), naik seiring kecepatan (m/s) dan gas. */
export function enginePitch(speed: number, throttle: boolean): number {
  const s = Math.min(90, Math.max(0, speed));
  return 42 + s * 2.1 + (throttle ? 18 : 0);
}

/** Keras mesin (0 sampai 1). */
export function engineLevel(speed: number, throttle: boolean): number {
  const s = Math.min(60, Math.max(0, speed));
  return Math.min(1, 0.18 + (throttle ? 0.35 : 0) + 0.4 * (s / 60));
}

/** Keras bunyi ban berdecit (0 sampai 1). Hanya saat drift dan mobil cukup cepat. */
export function tireLevel(drifting: boolean, speed: number): number {
  if (!drifting || speed <= 5) return 0;
  return Math.min(1, speed / 30);
}

/** Keras tabrakan (0 sampai 1) dari kenaikan kerusakan. */
export function crashLevel(damageDelta: number): number {
  if (!(damageDelta > 0)) return 0;
  return Math.min(1, damageDelta / 0.4);
}
