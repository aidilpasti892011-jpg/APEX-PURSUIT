import * as THREE from 'three';
import { routeAt } from './route';
import { PropKit, decorateTile, getEnv, getTime, hashStr, mulberry32, type EnvDef, type TimeDef } from './environments';

/** Setengah lebar jalan (meter). Jalan membentang dari -ROAD_HALF_WIDTH sampai +ROAD_HALF_WIDTH. */
export const ROAD_HALF_WIDTH = 7;

const TILE_LENGTH = 20;
const TILE_COUNT = 24;
const SPAN = TILE_LENGTH * TILE_COUNT;
/** Jarak di belakang mobil yang masih dirender sebelum potongan jalan didaur ulang. */
const BEHIND = 120;
const BRIDGE_WATER_Y = -6;

interface Materials {
  asphalt: THREE.MeshStandardMaterial;
  line: THREE.MeshStandardMaterial;
  curb: THREE.MeshStandardMaterial;
  pole: THREE.MeshStandardMaterial;
  lamp: THREE.MeshStandardMaterial;
}

function createMaterials(): Materials {
  return {
    asphalt: new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.9 }),
    line: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.7 }),
    curb: new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.9 }),
    pole: new THREE.MeshStandardMaterial({ color: 0x55595f, metalness: 0.4, roughness: 0.6 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xffe9b0, emissive: 0xffd98a, emissiveIntensity: 0.8 }),
  };
}

function addBox(
  parent: THREE.Object3D,
  w: number, h: number, d: number,
  x: number, y: number, z: number,
  mat: THREE.Material,
  casts = false,
): void {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = casts;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

/** Satu potongan jalan: aspal, garis tepi, garis putus-putus tengah, bahu jalan, dan tiang lampu. */
function buildTile(m: Materials): THREE.Group {
  const g = new THREE.Group();
  const center = TILE_LENGTH / 2;

  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, TILE_LENGTH), m.asphalt);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.005, center);
  road.receiveShadow = true;
  g.add(road);

  for (const side of [-1, 1]) {
    const curb = new THREE.Mesh(new THREE.PlaneGeometry(2, TILE_LENGTH), m.curb);
    curb.rotation.x = -Math.PI / 2;
    curb.position.set(side * (ROAD_HALF_WIDTH + 1), 0.01, center);
    curb.receiveShadow = true;
    g.add(curb);

    addBox(g, 0.25, 0.02, TILE_LENGTH, side * (ROAD_HALF_WIDTH - 0.45), 0.02, center, m.line);
    // Tiang lampu kota dengan lengan pendek mengarah ke jalan.
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 6, 8), m.pole);
    pole.position.set(side * (ROAD_HALF_WIDTH + 1.6), 3, center);
    pole.castShadow = true;
    g.add(pole);
    addBox(g, 0.9, 0.11, 0.12, side * (ROAD_HALF_WIDTH + 1.18), 5.78, center, m.pole);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.13, 0.32), m.lamp);
    lamp.position.set(side * (ROAD_HALF_WIDTH + 0.84), 5.72, center);
    g.add(lamp);
  }

  // Garis putus-putus dan marka reflektif di jalan.
  for (let k = 0; k < 4; k++) {
    addBox(g, 0.18, 0.025, 3.2, 0, 0.025, 5.5 + k * 10, m.line);
  }
  for (const side of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      addBox(g, 0.07, 0.018, 0.48, side * (ROAD_HALF_WIDTH - 0.78), 0.026, 3 + k * 8, m.line);
    }
  }

  return g;
}

/** Menghapus geometri potongan jalan (material bersama tidak dihapus di sini). */
function disposeGroup(g: THREE.Group): void {
  g.traverse((o: THREE.Object3D) => {
    if (o instanceof THREE.Mesh) o.geometry.dispose();
  });
}

export class World {
  readonly sun: THREE.DirectionalLight;
  private readonly scene: THREE.Scene;
  private readonly hemi: THREE.HemisphereLight;
  private readonly ground: THREE.Mesh;
  private readonly groundMat: THREE.MeshStandardMaterial;
  private readonly mats: Materials;
  private readonly tiles: THREE.Group[] = [];
  private kit: PropKit | null = null;
  private env: EnvDef = getEnv('city');
  private time: TimeDef = getTime('day');
  private groundY = 0;
  private fog: THREE.Fog | null = null;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    scene.background = new THREE.Color(this.time.sky);

    this.hemi = new THREE.HemisphereLight(this.time.hemiSky, this.time.hemiGround, this.time.hemiIntensity);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(this.time.sunColor, this.time.sunIntensity);
    this.sun.castShadow = true;
    this.sun.shadow.camera.left = -25;
    this.sun.shadow.camera.right = 25;
    this.sun.shadow.camera.top = 25;
    this.sun.shadow.camera.bottom = -25;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 140;
    this.sun.shadow.bias = -0.0005;
    scene.add(this.sun, this.sun.target);

    this.groundMat = new THREE.MeshStandardMaterial({ color: this.env.ground, roughness: 1 });
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), this.groundMat);
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    scene.add(this.ground);

    this.mats = createMaterials();
    this.buildTiles();
  }

  /** Mengatur bayangan sesuai kualitas grafis. */
  setShadows(enabled: boolean, mapSize: number): void {
    this.sun.castShadow = enabled;
    this.sun.shadow.mapSize.set(mapSize, mapSize);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
  }

  /** Mengatur kabut sesuai kualitas grafis. Warnanya mengikuti waktu yang dipilih. */
  setFog(near: number, far: number): void {
    if (!this.fog) this.fog = new THREE.Fog(this.time.sky, near, far);
    this.fog.near = near;
    this.fog.far = far;
    this.fog.color.set(this.time.sky);
    this.scene.fog = this.fog;
  }

  /**
   * Menerapkan lingkungan dan waktu. Potongan jalan dibangun ulang hanya jika lingkungan berubah,
   * dan posisinya tetap sama agar mobil tidak berpindah saat menu dibuka.
   */
  apply(env: EnvDef, time: TimeDef): void {
    if (env.id !== this.env.id) {
      this.env = env;
      this.buildTiles();
    }
    this.time = time;
    this.groundY = env.bridge ? BRIDGE_WATER_Y : 0;
    this.groundMat.color.set(env.ground);

    this.mats.lamp.emissiveIntensity = time.lamp;
    this.scene.background = new THREE.Color(time.sky);
    this.hemi.color.set(time.hemiSky);
    this.hemi.groundColor.set(time.hemiGround);
    this.hemi.intensity = time.hemiIntensity;
    this.sun.color.set(time.sunColor);
    this.sun.intensity = time.sunIntensity;
    this.fog?.color.set(time.sky);
  }

  /** Mengikuti posisi mobil: tanah dan cahaya ikut bergerak, potongan jalan didaur ulang. */
  follow(carX: number, carZ: number): void {
    const path = routeAt(carZ, carX);
    this.ground.position.set(path.x, this.groundY + path.y, path.z);
    this.sun.position.set(path.x + 18, path.y + 40, path.z + 10);
    this.sun.target.position.set(path.x, path.y, path.z);

    for (const tile of this.tiles) {
      let routeZ = Number(tile.userData.routeZ ?? 0);
      while (routeZ + TILE_LENGTH < carZ - BEHIND) routeZ += SPAN;
      if (routeZ !== tile.userData.routeZ) {
        tile.userData.routeZ = routeZ;
        this.placeTile(tile, routeZ);
      }
    }
  }

  private placeTile(tile: THREE.Group, routeZ: number): void {
    const path = routeAt(routeZ);
    tile.position.set(path.x, path.y, path.z);
    tile.rotation.set(-path.pitch, path.yaw, 0);
  }

  /** Membangun ulang semua potongan jalan dengan lingkungan yang aktif. */
  private buildTiles(): void {
    const zs = this.tiles.map((t) => Number(t.userData.routeZ ?? t.position.z));
    for (const t of this.tiles) {
      this.scene.remove(t);
      disposeGroup(t);
    }
    this.tiles.length = 0;
    this.kit?.dispose();
    this.kit = new PropKit();

    const envSeed = hashStr(this.env.id);
    for (let i = 0; i < TILE_COUNT; i++) {
      const tile = buildTile(this.mats);
      decorateTile(this.env.id, tile, this.kit, mulberry32(i * 7919 + envSeed), ROAD_HALF_WIDTH, TILE_LENGTH);
      const routeZ = zs[i] ?? i * TILE_LENGTH - BEHIND - TILE_LENGTH;
      tile.userData.routeZ = routeZ;
      this.placeTile(tile, routeZ);
      this.scene.add(tile);
      this.tiles.push(tile);
    }
  }
}
