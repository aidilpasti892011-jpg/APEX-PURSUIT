import * as THREE from 'three';

interface Puff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  vel: THREE.Vector3;
}

const POOL_SIZE = 64;
const SPARK_POOL = 48;
const SPARK_GRAVITY = 14;  // m/s²

interface Spark {
  mesh: THREE.Mesh;
  life: number;
  vel: THREE.Vector3;
}

/** Partikel asap ban sederhana dengan pool objek agar tidak membuat objek baru tiap frame. */
export class Effects {
  private readonly puffs: Puff[] = [];
  private next = 0;
  private readonly sparks: Spark[] = [];
  private sparkNext = 0;

  constructor(scene: THREE.Scene) {
    const sparkGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffc24a });
    for (let i = 0; i < SPARK_POOL; i++) {
      const mesh = new THREE.Mesh(sparkGeo, sparkMat);
      mesh.visible = false;
      scene.add(mesh);
      this.sparks.push({ mesh, life: 0, vel: new THREE.Vector3() });
    }

    const geo = new THREE.SphereGeometry(0.5, 8, 6);
    for (let i = 0; i < POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe6e6e6,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.puffs.push({ mesh, mat, life: 0, maxLife: 1, vel: new THREE.Vector3() });
    }
  }

  emitSmoke(x: number, y: number, z: number): void {
    const p = this.puffs[this.next];
    this.next = (this.next + 1) % POOL_SIZE;
    p.mesh.position.set(x, y, z);
    p.mesh.scale.setScalar(0.6);
    p.maxLife = 0.9 + Math.random() * 0.5;
    p.life = p.maxLife;
    p.vel.set((Math.random() - 0.5) * 1.2, 0.8 + Math.random() * 0.8, (Math.random() - 0.5) * 1.2);
    p.mesh.visible = true;
  }

  /** Percikan api saat tabrakan. Jumlah dan kecepatan mengikuti besar tabrakan. */
  emitSparks(x: number, y: number, z: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const s = this.sparks[this.sparkNext];
      this.sparkNext = (this.sparkNext + 1) % SPARK_POOL;
      s.mesh.position.set(x, y, z);
      s.life = 0.25 + Math.random() * 0.3;
      const a = Math.random() * Math.PI * 2;
      const up = 2 + Math.random() * 4;
      const out = 2 + Math.random() * 3;
      s.vel.set(Math.cos(a) * out, up, Math.sin(a) * out);
      s.mesh.visible = true;
    }
  }

  clear(): void {
    for (const p of this.puffs) {
      p.life = 0;
      p.mat.opacity = 0;
      p.mesh.visible = false;
      p.vel.set(0, 0, 0);
    }

    for (const s of this.sparks) {
      s.life = 0;
      s.mesh.visible = false;
      s.vel.set(0, 0, 0);
    }

    this.next = 0;
    this.sparkNext = 0;
  }

  update(dt: number): void {
    for (const s of this.sparks) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.visible = false;
        continue;
      }
      s.vel.y -= SPARK_GRAVITY * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
    }
    for (const p of this.puffs) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        p.mat.opacity = 0;
        continue;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.addScalar(dt * 1.6);
      p.mat.opacity = 0.55 * (p.life / p.maxLife);
    }
  }
}
