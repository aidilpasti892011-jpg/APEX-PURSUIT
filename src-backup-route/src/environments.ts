// Lingkungan (kota, gurun, hutan, pegunungan, jembatan, kota malam) dan waktu siang/sore/malam.
// Semua objek dibuat dari bentuk dasar (kotak, silinder, kerucut, bola). Tidak ada aset dari luar.
import * as THREE from 'three';

export type EnvId = 'city' | 'desert' | 'forest' | 'mountain' | 'bridge' | 'nightcity';
export type TimeId = 'day' | 'sunset' | 'night';

export interface EnvDef {
  id: EnvId;
  name: string;
  desc: string;
  /** Warna tanah (untuk jembatan: warna air). */
  ground: number;
  /** Jika ada, lingkungan ini selalu memakai waktu tersebut. */
  forceTime?: TimeId;
  /** Jembatan: tanah diganti air, dan ada tiang serta rangka di sisi jalan. */
  bridge: boolean;
}

export const ENVIRONMENTS: EnvDef[] = [
  { id: 'city', name: 'Kota Modern', desc: 'Jalan pusat kota, deretan toko, gedung kantor, dan lampu jalan.', ground: 0x646a6b, bridge: false },
  { id: 'desert', name: 'Gurun', desc: 'Jalur panas di antara bukit pasir dan batu cadas.', ground: 0xd1a86c, bridge: false },
  { id: 'forest', name: 'Hutan', desc: 'Jalur teduh dengan pepohonan rapat di sepanjang jalan.', ground: 0x2f5a2a, bridge: false },
  { id: 'mountain', name: 'Pegunungan', desc: 'Jalan berkelok di kaki pegunungan.', ground: 0x66704f, bridge: false },
  { id: 'bridge', name: 'Jembatan Besar', desc: 'Bentang jembatan panjang di atas perairan.', ground: 0x2d6a8a, bridge: true },
  { id: 'nightcity', name: 'Kota Malam', desc: 'Pusat kota setelah gelap. Lampu gedung menyala sepanjang jalan.', ground: 0x3d4a3a, forceTime: 'night', bridge: false },
];

export interface TimeDef {
  id: TimeId;
  name: string;
  sky: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  /** Kekuatan cahaya lampu jalan (emissive). */
  lamp: number;
}

export const TIMES: TimeDef[] = [
  { id: 'day', name: 'Siang', sky: 0x9fd8ff, sunColor: 0xfff1d6, sunIntensity: 2.4, hemiSky: 0xcfe9ff, hemiGround: 0x3f5a2a, hemiIntensity: 1.1, lamp: 0.8 },
  { id: 'sunset', name: 'Sore', sky: 0xf2a673, sunColor: 0xffa868, sunIntensity: 1.9, hemiSky: 0xffd2a8, hemiGround: 0x4a3a2a, hemiIntensity: 0.9, lamp: 1.6 },
  { id: 'night', name: 'Malam', sky: 0x0b1020, sunColor: 0x6f86c8, sunIntensity: 0.35, hemiSky: 0x31406a, hemiGround: 0x0b0f18, hemiIntensity: 0.45, lamp: 2.4 },
];

export function getEnv(id: string): EnvDef {
  return ENVIRONMENTS.find((e) => e.id === id) ?? ENVIRONMENTS[0];
}

export function getTime(id: string): TimeDef {
  return TIMES.find((t) => t.id === id) ?? TIMES[0];
}

/** Generator angka acak yang bisa diulang, agar susunan objek tiap potongan jalan selalu sama. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(s: string): number {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

/** Geometri dan material bersama untuk semua objek lingkungan. Dibuat sekali, dipakai semua potongan jalan. */
export class PropKit {
  private readonly owned: { dispose(): void }[] = [];

  readonly box = this.own(new THREE.BoxGeometry(1, 1, 1));
  readonly cyl = this.own(new THREE.CylinderGeometry(1, 1, 1, 8));
  readonly cone = this.own(new THREE.ConeGeometry(1, 1, 7));
  readonly sphere = this.own(new THREE.SphereGeometry(1, 10, 8));

  readonly building = [0x777f89, 0xc2b9aa, 0x526575, 0x9b8876, 0x4e5964].map((c) =>
    this.own(new THREE.MeshStandardMaterial({ color: c, roughness: 0.82 })),
  );
  readonly cityWindow = this.own(new THREE.MeshStandardMaterial({
    color: 0x243b50, emissive: 0x102b40, emissiveIntensity: 0.35, metalness: 0.28, roughness: 0.22,
  }));
  readonly cityWindowLit = this.own(new THREE.MeshStandardMaterial({
    color: 0xffd89a, emissive: 0xffa94d, emissiveIntensity: 0.5, roughness: 0.35,
  }));
  readonly shopGlass = this.own(new THREE.MeshStandardMaterial({
    color: 0x18384a, emissive: 0x0a2535, emissiveIntensity: 0.25, metalness: 0.2, roughness: 0.18,
  }));
  readonly shopTrim = this.own(new THREE.MeshStandardMaterial({ color: 0x343a42, metalness: 0.25, roughness: 0.65 }));
  readonly sign = [0xef6a37, 0xd7b35b, 0x4f8c9b, 0x9c5b78].map((c) =>
    this.own(new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.16, roughness: 0.5 })),
  );
  readonly roadTree = this.own(new THREE.MeshStandardMaterial({ color: 0x45694a, roughness: 0.9 }));
  readonly cityPaving = this.own(new THREE.MeshStandardMaterial({ color: 0x8a8d8d, roughness: 0.92 }));
  readonly cityRoad = this.own(new THREE.MeshStandardMaterial({ color: 0x34383d, roughness: 0.96 }));
  readonly cityMarking = this.own(new THREE.MeshStandardMaterial({ color: 0xe4e0d5, roughness: 0.75 }));
  readonly cactus = this.own(new THREE.MeshStandardMaterial({ color: 0x4f8a3a, roughness: 0.8 }));
  readonly rock = this.own(new THREE.MeshStandardMaterial({ color: 0x8c5a3c, roughness: 1 }));
  readonly dune = this.own(new THREE.MeshStandardMaterial({ color: 0xe2bb80, roughness: 1 }));
  readonly trunk = this.own(new THREE.MeshStandardMaterial({ color: 0x5b3b22, roughness: 1 }));
  readonly crowns = [0x2e6b2e, 0x3d7d34, 0x25592a].map((c) =>
    this.own(new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 })),
  );
  readonly mountain = [0x6d6a62, 0x7d7566].map((c) =>
    this.own(new THREE.MeshStandardMaterial({ color: c, roughness: 1 })),
  );
  readonly pillar = this.own(new THREE.MeshStandardMaterial({ color: 0x6f7680, roughness: 0.7, metalness: 0.3 }));
  readonly girder = this.own(new THREE.MeshStandardMaterial({ color: 0xc8cdd3, roughness: 0.5, metalness: 0.4 }));

  private own<T extends { dispose(): void }>(item: T): T {
    this.owned.push(item);
    return item;
  }

  dispose(): void {
    this.owned.forEach((o) => o.dispose());
    this.owned.length = 0;
  }
}

/** Menaruh satu objek (kotak, silinder, kerucut, atau bola) di dalam potongan jalan. */
function put(
  g: THREE.Group,
  geo: THREE.BufferGeometry,
  m: THREE.Material,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

function pick<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

function cityProps(g: THREE.Group, k: PropKit, rng: () => number, rh: number, len: number): void {
  // Jendela memakai instancing: detail kota bertambah tanpa membuat ribuan draw call.
  const darkWindows = new THREE.InstancedMesh(k.box, k.cityWindow, 180);
  const litWindows = new THREE.InstancedMesh(k.box, k.cityWindowLit, 90);
  const dummy = new THREE.Object3D();
  let darkCount = 0;
  let litCount = 0;

  const windowAt = (x: number, y: number, z: number, sx: number, sy: number, sz: number): void => {
    dummy.position.set(x, y, z);
    dummy.scale.set(sx, sy, sz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    if (rng() > 0.76 && litCount < litWindows.count) litWindows.setMatrixAt(litCount++, dummy.matrix);
    else if (darkCount < darkWindows.count) darkWindows.setMatrixAt(darkCount++, dummy.matrix);
  };

  for (const side of [-1, 1]) {
    // Trotoar lebar, jalan penghubung antarkawasan, serta zebra marking di persimpangan.
    put(g, k.box, k.cityPaving, side * (rh + 9.2), 0.035, len / 2, 4.2, 0.07, len);
    for (const crossZ of [20]) {
      put(g, k.box, k.cityRoad, side * (rh + 7.2), 0.045, crossZ, 14.4, 0.09, 5.2);
      for (let stripe = 0; stripe < 4; stripe++) {
        put(g, k.box, k.cityMarking, side * (rh + 7.2), 0.1, crossZ - 1.35 + stripe * 0.9, 12.8, 0.025, 0.12);
      }
    }
    // Gedung kantor dan bangunan ruko dengan ketinggian berbeda di tiap sisi.
    for (let n = 0; n < 2; n++) {
      const h = n === 1 ? 8 + rng() * 8 : 16 + rng() * 20;
      const w = 6 + rng() * 5.5;
      const d = 7 + rng() * 7;
      const x = side * (rh + 14 + rng() * 12);
      const z = 3 + rng() * (len - 6);
      const facade = pick(k.building, rng);
      put(g, k.box, facade, x, h / 2, z, w, h, d);

      // Lis lantai, sudut bangunan, dan atap membuat fasad tidak tampak seperti balok polos.
      const floors = Math.max(2, Math.floor(h / 3.6));
      for (let f = 1; f <= 3; f++) {
        put(g, k.box, k.shopTrim, x, (h * f) / 4, z, w + 0.08, 0.075, d + 0.08);
      }
      for (const edge of [-1, 1]) {
        put(g, k.box, k.shopTrim, x + edge * (w / 2 - 0.09), h / 2, z, 0.16, h, d + 0.04);
      }
      put(g, k.box, k.shopTrim, x, h + 0.16, z, w + 0.25, 0.3, d + 0.25);

      // Jendela pada fasad yang menghadap jalan (sisi dalam bangunan).
      const faceX = x - side * (w / 2 + 0.055);
      const cols = Math.max(2, Math.floor(d / 2.2));
      const rows = Math.max(2, Math.floor(h / 3.8));
      for (let row = 0; row < rows; row++) {
        const wy = 1.25 + row * (h / floors);
        for (let col = 0; col < cols; col++) {
          const wz = z - d / 2 + (col + 0.5) * (d / cols);
          windowAt(faceX, wy, wz, 0.075, 1.05, 0.82);
        }
      }

      // Lantai dasar toko dengan bidang kaca besar dan lis warna di atasnya.
      if (n === 1 || rng() > 0.45) {
        put(g, k.box, k.shopGlass, faceX - side * 0.012, 1.35, z, 0.085, 2.15, d * 0.72);
        put(g, k.box, pick(k.sign, rng), faceX - side * 0.075, 2.65, z, 0.12, 0.24, d * 0.7);
      }

      // Peralatan atap: ruang mesin lift, tangki, atau antena pendek.
      if (rng() > 0.38) {
        const roofX = x + (rng() - 0.5) * w * 0.35;
        const roofZ = z + (rng() - 0.5) * d * 0.35;
        const unitH = 0.8 + rng() * 1.3;
        put(g, k.box, k.shopTrim, roofX, h + 0.55 + unitH / 2, roofZ, 1.5 + rng(), unitH, 1.5 + rng());
      }
    }

    // Pohon jalan, ditempatkan di luar area trotoar dan tidak menutup jalan.
    for (let n = 0; n < 2; n++) {
      const tx = side * (rh + 4.2);
      const tz = 3 + n * 19 + rng() * 3;
      const th = 3.2 + rng() * 1.3;
      put(g, k.cyl, k.trunk, tx, th * 0.35, tz, 0.22, th * 0.7, 0.22);
      put(g, k.sphere, k.roadTree, tx, th * 0.9, tz, 1.25, 1.55, 1.25);
      put(g, k.sphere, k.roadTree, tx + side * 0.55, th * 0.72, tz + 0.12, 0.9, 1.05, 0.9);
    }
  }

  darkWindows.count = darkCount;
  litWindows.count = litCount;
  darkWindows.instanceMatrix.needsUpdate = true;
  litWindows.instanceMatrix.needsUpdate = true;
  darkWindows.castShadow = false;
  litWindows.castShadow = false;
  g.add(darkWindows, litWindows);
}

function desertProps(g: THREE.Group, k: PropKit, rng: () => number, rh: number, len: number): void {
  for (const side of [-1, 1]) {
    for (let n = 0; n < 2; n++) {
      // Kaktus: batang tegak dan satu lengan kecil
      const x = side * (rh + 3 + rng() * 3);
      const z = rng() * len;
      const h = 2 + rng() * 2.5;
      put(g, k.cyl, k.cactus, x, h / 2, z, 0.45, h, 0.45);
      const arm = put(g, k.cyl, k.cactus, x + side * 0.5, h * 0.6, z, 0.22, 0.9, 0.22);
      arm.rotation.z = (side * Math.PI) / 2;
    }
    for (let n = 0; n < 2; n++) {
      const s = 0.8 + rng() * 2.2;
      put(g, k.box, k.rock, side * (rh + 5 + rng() * 14), s * 0.4, rng() * len, s * 1.2, s * 0.8, s);
    }
    const r = 8 + rng() * 10;
    put(g, k.sphere, k.dune, side * (rh + 22 + rng() * 30), 0, rng() * len, r, r * 0.35, r * 0.8);
  }
}

function forestProps(g: THREE.Group, k: PropKit, rng: () => number, rh: number, len: number): void {
  for (const side of [-1, 1]) {
    for (let n = 0; n < 3; n++) {
      const x = side * (rh + 3 + rng() * 12);
      const z = rng() * len;
      const h = 4 + rng() * 4;
      put(g, k.cyl, k.trunk, x, h * 0.3, z, 0.3, h * 0.6, 0.3);
      const r = 1.6 + rng() * 1.2;
      put(g, k.sphere, pick(k.crowns, rng), x, h * 0.75, z, r, r * 1.2, r);
    }
  }
}

function mountainProps(g: THREE.Group, k: PropKit, rng: () => number, rh: number, len: number): void {
  for (const side of [-1, 1]) {
    for (let n = 0; n < 2; n++) {
      const r = 18 + rng() * 12;
      const h = 25 + rng() * 30;
      put(g, k.cone, pick(k.mountain, rng), side * (rh + 45 + rng() * 45), h / 2, rng() * len, r, h, r);
    }
    for (let n = 0; n < 2; n++) {
      const s = 1 + rng() * 2;
      put(g, k.box, k.rock, side * (rh + 4 + rng() * 6), s * 0.4, rng() * len, s, s * 0.8, s);
    }
  }
}

function bridgeProps(g: THREE.Group, k: PropKit, rh: number, len: number): void {
  // Tiang di dalam air (tinggi 6 m, dari y=-6 sampai y=0) dan rangka di sisi jalan
  for (const side of [-1, 1]) {
    put(g, k.box, k.pillar, side * (rh - 1), -3, len * 0.5, 1.4, 6, 1.4);
    put(g, k.box, k.girder, side * (rh + 0.6), 4.2, len / 2, 0.6, 1.2, len);
  }
  // Balok melintang di atas jalan, dua buah per potongan
  for (let n = 0; n < 2; n++) {
    put(g, k.box, k.girder, 0, 5.6, (n + 0.5) * (len / 2), 2 * rh + 1.2, 0.8, 0.8);
  }
}

/** Mengisi satu potongan jalan dengan objek lingkungan yang sesuai. */
export function decorateTile(
  env: EnvId,
  g: THREE.Group,
  k: PropKit,
  rng: () => number,
  roadHalf: number,
  len: number,
): void {
  switch (env) {
    case 'city':
    case 'nightcity':
      cityProps(g, k, rng, roadHalf, len);
      break;
    case 'desert':
      desertProps(g, k, rng, roadHalf, len);
      break;
    case 'forest':
      forestProps(g, k, rng, roadHalf, len);
      break;
    case 'mountain':
      mountainProps(g, k, rng, roadHalf, len);
      break;
    case 'bridge':
      bridgeProps(g, k, roadHalf, len);
      break;
  }
}
