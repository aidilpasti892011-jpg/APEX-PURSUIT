// Garis start dan finis yang digambar di jalan. Posisinya dalam koordinat dunia (z absolut).
import * as THREE from 'three';
import { ROAD_HALF_WIDTH } from './world';
import { routeAt } from './route';

export interface GateLine {
  z: number;
  kind: 'start' | 'finish';
}

export class Gates {
  private readonly group = new THREE.Group();
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  /** Mengganti semua garis dengan daftar baru. */
  set(lines: GateLine[]): void {
    this.clear();
    for (const line of lines) this.build(line);
  }

  clear(): void {
    this.group.clear();
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.geos.length = 0;
    this.mats.length = 0;
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
  }

  private build(line: GateLine): void {
    const white = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 });
    const black = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 });
    const frame = new THREE.MeshStandardMaterial({
      color: line.kind === 'finish' ? 0xd62828 : 0xff8a2b,
      roughness: 0.5,
    });
    this.mats.push(white, black, frame);
    const gateGroup = new THREE.Group();
    const path = routeAt(line.z);
    gateGroup.position.set(path.x, path.y, path.z);
    gateGroup.rotation.set(-path.pitch, path.yaw, 0);
    this.group.add(gateGroup);

    // Dua baris kotak selang-seling membentuk pola papan catur
    const cell = new THREE.BoxGeometry(1, 0.04, 0.5);
    this.geos.push(cell);
    const cols = ROAD_HALF_WIDTH * 2;
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < cols; col++) {
        const mat = (row + col) % 2 === 0 ? white : black;
        const mesh = new THREE.Mesh(cell, mat);
        mesh.position.set(-ROAD_HALF_WIDTH + col + 0.5, 0.03, 0.25 + row * 0.5);
        gateGroup.add(mesh);
      }
    }

    // Dua tiang dan palang di atas jalan
    const pole = new THREE.BoxGeometry(0.3, 6, 0.3);
    const bar = new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 3.4, 0.5, 0.4);
    this.geos.push(pole, bar);
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(pole, frame);
      p.position.set(side * (ROAD_HALF_WIDTH + 1.6), 3, 0);
      gateGroup.add(p);
    }
    const b = new THREE.Mesh(bar, frame);
    b.position.set(0, 6.2, 0);
    gateGroup.add(b);
  }
}
