import * as THREE from 'three';
import type { DriveInput } from './input';
import { ROAD_HALF_WIDTH } from './world';
import { routeAt } from './route';
import { CARS, DEFAULT_COLOR, NO_UPGRADES, physicsFor, upgradedSpec, type CarSpec, type Levels, type Physics } from './cars';
import { buildCarModel } from './carModel';
import { DAMAGE_MIN_IMPACT, impactDamage, powerFactor } from './damage';

// Parameter fisika. Model ini dibuat untuk permainan: ringan untuk HP, tetapi tetap
// terasa berbobot (akselerasi bertahap, cengkeraman samping, drift saat handbrake).
const WHEELBASE = 2.6;          // jarak sumbu roda (m)
const MAX_REVERSE = 12;         // m/s
const BRAKE_DECEL = 24;         // m/s²
const ROLL_DRAG = 0.02;         // peredaman gulir per detik
const AERO_DRAG = 0.0009;       // hambatan udara
const GRIP_HANDBRAKE = 1.1;     // handbrake: ban belakang kehilangan cengkeraman
const MAX_STEER = 0.6;          // sudut kemudi maksimum (rad) saat pelan
const STEER_SPEED = 4.5;        // kecepatan kemudi saat ditekan
const STEER_RETURN = 7;         // kecepatan kemudi kembali ke tengah
const NITRO_ACCEL = 7;          // m/s² tambahan saat nitro
const NITRO_TOP_BONUS = 14;     // m/s tambahan kecepatan maksimum saat nitro
const NITRO_DRAIN = 0.22;       // per detik
const NITRO_RECHARGE = 0.04;    // per detik

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function approach(value: number, target: number, step: number): number {
  if (value < target) return Math.min(value + step, target);
  return Math.max(value - step, target);
}

export class Car {
  readonly group = new THREE.Group();
  /** Posisi roda belakang relatif terhadap mobil, untuk asap ban. */
  rearWheels: THREE.Vector3[] = [];

  /** Posisi di bidang datar (x, z). Mobil menghadap +Z saat heading = 0. */
  x = 0;
  z = 0;
  heading = 0;
  vx = 0;
  vz = 0;
  /** -1 = penuh ke kanan, +1 = penuh ke kiri. */
  steer = 0;
  /** 0..1 */
  nitro = 1;
  /** Kecepatan total (m/s). */
  speed = 0;
  boosting = false;
  drifting = false;
  spec: CarSpec = CARS[0];

  private frontPivots: THREE.Group[] = [];
  private spinners: THREE.Group[] = [];
  private flame!: THREE.Mesh;
  private wheelR = 0.34;
  private halfWidth = 1.0;
  private phys: Physics = physicsFor(CARS[0]);
  private spin = 0;
  private prevFwd = 0;
  private pitch = 0;
  private roll = 0;
  /** Kerusakan 0 (utuh) sampai 1 (rusak berat). Mengurangi tenaga mesin. */
  damage = 0;
  /** Tabrakan dinding pada frame terakhir, diambil oleh sesi untuk efek percikan. */
  private wallHit: { x: number; z: number; speed: number } | null = null;

  constructor() {
    this.group.rotation.order = 'YXZ';
    this.setLoadout(CARS[0], DEFAULT_COLOR);
  }

  /** Mengganti model dan parameter fisika sesuai mobil dan warna yang dipilih. */
  setLoadout(spec: CarSpec, color: number, levels: Levels = NO_UPGRADES): void {
    const model = buildCarModel(spec, color);
    this.group.clear();
    this.group.add(model.root);
    this.spec = spec;
    this.phys = physicsFor(upgradedSpec(spec, levels), levels);
    this.frontPivots = model.frontPivots;
    this.spinners = model.spinners;
    this.flame = model.flame;
    this.rearWheels = model.rearWheels;
    this.wheelR = model.wheelR;
    this.halfWidth = model.halfWidth;
    this.syncVisual();
  }

  /** Kecepatan maksimum fisika (m/s) setelah upgrade. Dipakai AI untuk mengatur kecepatan. */
  get topSpeedMs(): number {
    return this.phys.maxForward;
  }

  /** Mengembalikan mobil ke titik awal. Kerusakan ikut diperbaiki. */
  reset(): void {
    this.damage = 0;
    this.x = 0;
    this.z = 0;
    this.heading = 0;
    this.vx = 0;
    this.vz = 0;
    this.steer = 0;
    this.nitro = 1;
    this.speed = 0;
    this.prevFwd = 0;
    this.spin = 0;
    this.boosting = false;
    this.drifting = false;
    this.syncVisual();
  }

  /** Memperbaiki kerusakan tanpa mengubah posisi. */
  repair(): void {
    this.damage = 0;
  }

  /** Menambah kerusakan, dibatasi sampai 1. */
  addDamage(amount: number): void {
    this.damage = Math.min(1, this.damage + amount);
  }

  /** Mengambil dan menghapus tabrakan dinding terakhir (null bila tidak ada). */
  takeWallHit(): { x: number; z: number; speed: number } | null {
    const hit = this.wallHit;
    this.wallHit = null;
    return hit;
  }

  /** Menempatkan mobil diam di posisi tertentu (dipakai grid balapan). */
  teleport(x: number, z: number, heading = 0): void {
    this.x = x;
    this.z = z;
    this.heading = heading;
    this.vx = 0;
    this.vz = 0;
    this.steer = 0;
    this.speed = 0;
    this.prevFwd = 0;
    this.spin = 0;
    this.boosting = false;
    this.drifting = false;
    this.syncVisual();
  }

  /** Dipakai sistem tabrakan: menggeser mobil dan menambah kecepatannya. */
  nudge(dx: number, dz: number, dvx: number, dvz: number): void {
    this.x += dx;
    this.z += dz;
    this.vx += dvx;
    this.vz += dvz;
    const limit = ROAD_HALF_WIDTH - this.halfWidth;
    this.x = clamp(this.x, -limit, limit);
    this.speed = Math.hypot(this.vx, this.vz);
    this.syncVisual();
  }

  /** Mencatat tabrakan dinding: kerusakan dari kecepatan samping, dan titik untuk percikan. */
  private registerWallHit(speed: number): void {
    if (speed <= DAMAGE_MIN_IMPACT) return;
    this.addDamage(impactDamage(speed));
    this.wallHit = { x: this.x, z: this.z, speed };
  }

  /** Melepas mobil dari scene dan membebaskan geometri serta material miliknya. */
  destroy(): void {
    this.group.removeFromParent();
    this.group.traverse((o: THREE.Object3D) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => m.dispose());
      }
    });
    this.group.clear();
  }

  update(dt: number, input: DriveInput, sensitivity: number): void {
    const h = this.heading;
    // Pecah kecepatan menjadi komponen maju (fwd) dan ke kiri (lat) relatif terhadap badan mobil.
    let fwd = this.vx * Math.sin(h) + this.vz * Math.cos(h);
    let lat = this.vx * Math.cos(h) - this.vz * Math.sin(h);
    const absFwd = Math.abs(fwd);

    // Kemudi: kiri = positif. Kemudi makin sempit saat kecepatan naik.
    const turn = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const target = clamp(turn * sensitivity, -1, 1);
    this.steer = approach(this.steer, target, (turn !== 0 ? STEER_SPEED : STEER_RETURN) * dt);
    const steerAngle = this.steer * (MAX_STEER / (1 + (absFwd * absFwd) / 900));

    // Nitro: hanya aktif saat gas ditekan dan tabung nitro masih ada.
    this.wallHit = null;
    this.boosting = input.nitro && input.throttle && this.nitro > 0.01;
    this.nitro = this.boosting
      ? Math.max(0, this.nitro - NITRO_DRAIN * this.phys.nitroDrain * dt)
      : Math.min(1, this.nitro + NITRO_RECHARGE * dt);

    // Gas
    if (input.throttle) {
      const power = powerFactor(this.damage);
      const top = this.phys.maxForward * power + (this.boosting ? NITRO_TOP_BONUS : 0);
      const ratio = clamp(fwd / top, 0, 1);
      let accel = this.phys.engineAccel * power * (1 - ratio * ratio);
      if (this.boosting) accel += NITRO_ACCEL;
      fwd = Math.min(fwd + accel * dt, Math.max(top, fwd));
    }

    // Rem dan mundur
    if (input.brake) {
      if (fwd > 0.5) {
        fwd = Math.max(0, fwd - BRAKE_DECEL * dt);
      } else if (!input.throttle) {
        fwd = Math.max(-MAX_REVERSE, fwd - this.phys.engineAccel * 0.5 * dt);
      }
    }

    // Handbrake: roda belakang terkunci sebagian
    if (input.handbrake && Math.abs(fwd) > 1) {
      fwd -= Math.sign(fwd) * 5 * dt;
    }

    // Hambatan gulir dan udara
    fwd -= fwd * ROLL_DRAG * dt;
    fwd -= AERO_DRAG * fwd * Math.abs(fwd) * dt;

    // Cengkeraman samping: handbrake membuat mobil bisa meluncur (drift)
    lat *= Math.exp(-(input.handbrake ? GRIP_HANDBRAKE : this.phys.grip) * dt);

    // Putaran badan mobil, dibatasi agar tidak melampaui batas gaya samping yang wajar
    const yawLimit = (input.handbrake ? 18 : 12) * this.phys.yawScale / Math.max(absFwd, 4);
    let yawRate = absFwd > 0.1 ? (fwd / WHEELBASE) * Math.tan(steerAngle) : 0;
    yawRate = clamp(yawRate, -yawLimit, yawLimit);
    this.heading += yawRate * dt;

    // Susun ulang kecepatan dengan arah badan yang baru
    const nh = this.heading;
    this.vx = Math.sin(nh) * fwd + Math.cos(nh) * lat;
    this.vz = Math.cos(nh) * fwd - Math.sin(nh) * lat;

    this.x += this.vx * dt;
    this.z += this.vz * dt;

    // Batas jalan: memantul pelan dari tepi
    // Gesekan hanya terjadi saat menyentuh tepi (per frame kontak), bukan terus-menerus
    const limit = ROAD_HALF_WIDTH - this.halfWidth;
    if (this.x > limit) {
      this.x = limit;
      if (this.vx > 0) {
        this.registerWallHit(this.vx);
        this.vx *= -0.3;
        this.vz *= 0.99;
      }
    } else if (this.x < -limit) {
      this.x = -limit;
      if (this.vx < 0) {
        this.registerWallHit(-this.vx);
        this.vx *= -0.3;
        this.vz *= 0.99;
      }
    }

    this.speed = Math.hypot(this.vx, this.vz);
    this.drifting = (Math.abs(lat) > 3 && Math.abs(fwd) > 6) || (input.handbrake && Math.abs(fwd) > 5);

    // Efek visual: putaran roda, sudut roda depan, anggukan saat rem/gas, kemiringan saat belok
    this.spin += (fwd * dt) / this.wheelR;
    for (const s of this.spinners) s.rotation.x = this.spin;
    for (const p of this.frontPivots) p.rotation.y = steerAngle;

    const accel = (fwd - this.prevFwd) / Math.max(dt, 1e-3);
    this.prevFwd = fwd;
    const pitchTarget = clamp(-accel * 0.0035, -0.05, 0.05);
    const rollTarget = clamp(fwd * yawRate * 0.004, -0.06, 0.06);
    const smooth = Math.min(1, 8 * dt);
    this.pitch += (pitchTarget - this.pitch) * smooth;
    this.roll += (rollTarget - this.roll) * smooth;

    this.flame.visible = this.boosting;
    if (this.boosting) this.flame.scale.set(1, 0.85 + Math.random() * 0.4, 1);

    this.syncVisual();
  }

  /** Memindahkan model 3D sesuai data fisika. */
  private syncVisual(): void {
    const path = routeAt(this.z, this.x);
    this.group.position.set(path.x, path.y, path.z);
    this.group.rotation.set(this.pitch - path.pitch, this.heading + path.yaw, this.roll);
  }
}
