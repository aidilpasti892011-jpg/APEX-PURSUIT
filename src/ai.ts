// Pengemudi AI sederhana: menjaga lajur, mengatur kecepatan, dan memilih lajur yang tidak terhalang.
import type { Car } from './car';
import type { DriveInput } from './input';

/** Pusat empat lajur di jalan (meter, sumbu x). */
export const LANES = [-5.25, -1.75, 1.75, 5.25];

export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';
const PACE: Record<Difficulty, number> = { easy: 0.78, medium: 0.86, hard: 0.93, expert: 0.98 };

/** Input kosong: tidak menekan apa pun. */
export const NEUTRAL: DriveInput = {
  throttle: false,
  brake: false,
  left: false,
  right: false,
  handbrake: false,
  nitro: false,
};

export interface AiOrders {
  /** Posisi x yang dituju (meter). */
  targetX: number;
  /** Kecepatan yang dituju (m/s). */
  targetSpeed: number;
  /** Boleh memakai nitro bila tabung masih cukup. */
  boost: boolean;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export class AiDriver {
  /** Indeks lajur saat ini (lihat LANES). */
  lane: number;
  /** Faktor kecepatan 0..1 dari kecepatan maksimum mobil. */
  readonly pace: number;

  private readonly car: Car;
  private laneTimer = 0;

  constructor(car: Car, lane: number, difficulty: Difficulty) {
    this.car = car;
    this.lane = lane;
    // Sedikit variasi agar lawan tidak bergerak persis sama
    this.pace = Math.min(1, PACE[difficulty] * (0.985 + Math.random() * 0.03));
  }

  /** Mengganti lajur bila ada mobil di depan dalam lajur ini. Dicek setiap 0,5 detik. */
  updateLane(dt: number, others: Car[]): void {
    this.laneTimer -= dt;
    if (this.laneTimer > 0) return;
    this.laneTimer = 0.5;
    if (this.laneFree(this.lane, others)) return;
    for (let d = 1; d < LANES.length; d++) {
      for (const idx of [this.lane - d, this.lane + d]) {
        if (idx >= 0 && idx < LANES.length && this.laneFree(idx, others)) {
          this.lane = idx;
          return;
        }
      }
    }
  }

  /** Menghasilkan input kemudi dan gas untuk satu frame. */
  drive(o: AiOrders): DriveInput {
    const me = this.car;
    const err = o.targetX - me.x;
    // Arah yang diinginkan: makin jauh dari lajur, makin miring badan mobil (terbatas)
    const wantHeading = clamp(err * 0.07, -0.32, 0.32);
    const steerErr = wantHeading - me.heading;
    const throttle = me.speed < o.targetSpeed - 0.8;
    return {
      throttle,
      brake: me.speed > o.targetSpeed + 5,
      left: steerErr > 0.025,
      right: steerErr < -0.025,
      handbrake: false,
      nitro: o.boost && throttle && me.nitro > 0.35,
    };
  }

  private laneFree(idx: number, others: Car[]): boolean {
    const me = this.car;
    for (const o of others) {
      if (o === me) continue;
      if (Math.abs(o.x - LANES[idx]) > 2.4) continue;
      const dz = o.z - me.z;
      if (dz > 0 && dz < 16) return false; // ada mobil di depan
      if (Math.abs(dz) < 6) return false;  // ada mobil di samping
    }
    return true;
  }
}
