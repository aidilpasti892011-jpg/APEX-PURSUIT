// Aturan kerusakan Tahap 6: seberapa besar kerusakan dari satu tabrakan, dan pengaruhnya ke performa.
// Angka ini adalah pendekatan permainan, bukan simulasi teknik kendaraan.

export const DAMAGE_MIN_IMPACT = 2.5;   // m/s kecepatan saling mendekat di bawah ini tidak merusak
export const DAMAGE_FULL_IMPACT = 30;   // m/s kecepatan saat satu tabrakan memberi kerusakan maksimum
export const DAMAGE_PER_HIT = 0.4;      // kerusakan maksimum dari satu tabrakan (0–1)
export const POWER_LOSS = 0.45;         // tenaga berkurang sampai 45% saat kerusakan penuh
export const SMOKE_DAMAGE = 0.6;        // di atas nilai ini mobil mengeluarkan asap dari depan

/** Kerusakan dari satu tabrakan. Dihitung dari kecepatan saling mendekat (m/s). */
export function impactDamage(closingMs: number): number {
  if (!(closingMs > DAMAGE_MIN_IMPACT)) return 0;
  const t = Math.min(1, (closingMs - DAMAGE_MIN_IMPACT) / (DAMAGE_FULL_IMPACT - DAMAGE_MIN_IMPACT));
  return DAMAGE_PER_HIT * t;
}

/** Faktor tenaga mesin (1 = utuh, lebih kecil = rusak). */
export function powerFactor(damage: number): number {
  return 1 - POWER_LOSS * Math.min(1, Math.max(0, damage));
}
