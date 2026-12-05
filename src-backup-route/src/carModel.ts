import * as THREE from 'three';
import type { CarSpec } from './cars';

export interface CarModel {
  root: THREE.Group;
  paint: THREE.MeshStandardMaterial;
  frontPivots: THREE.Group[];
  spinners: THREE.Group[];
  flame: THREE.Mesh;
  rearWheels: THREE.Vector3[];
  wheelR: number;
  halfWidth: number;
}

type Point3 = [number, number, number];

function surface(quads: Point3[][], material: THREE.Material): THREE.Mesh {
  const positions: number[] = [];
  for (const q of quads) {
    if (q.length !== 4) continue;
    positions.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function beam(a: THREE.Vector3, b: THREE.Vector3, radius: number, material: THREE.Material): THREE.Mesh {
  const delta = new THREE.Vector3().subVectors(b, a);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, delta.length(), 7), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  mesh.castShadow = true;
  return mesh;
}

/**
 * Membuat mobil sport low-poly dengan siluet aerodinamis: hidung rendah, bahu roda,
 * kabin menyempit, kaca miring, bumper, diffuser, lampu dan velg multi-spoke.
 * Bentuk disusun dari geometri lokal agar tetap ringan untuk perangkat Android.
 */
export function buildCarModel(spec: CarSpec, color: number): CarModel {
  const s = spec.shape;
  const root = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.68, roughness: 0.25, side: THREE.DoubleSide });
  const paintDark = new THREE.MeshStandardMaterial({ color: 0x20242b, metalness: 0.5, roughness: 0.32 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x101d2a, metalness: 0.52, roughness: 0.13, side: THREE.DoubleSide });
  const trim = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.72, metalness: 0.2 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xaeb8c1, metalness: 0.88, roughness: 0.22 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.94 });
  const rim = new THREE.MeshStandardMaterial({ color: 0xc5cbd1, metalness: 0.9, roughness: 0.24 });
  const head = new THREE.MeshStandardMaterial({ color: 0xe8f5ff, emissive: 0xb9e5ff, emissiveIntensity: 1.25, roughness: 0.2 });
  const tail = new THREE.MeshStandardMaterial({ color: 0x8d1016, emissive: 0xff1824, emissiveIntensity: 1.15, roughness: 0.25 });

  const base = 0.28;
  const half = s.length / 2;
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };

  // Tapered body shell. The changing width and height create a proper hood and rear deck.
  const profile = [
    { z: half, w: s.width * 0.34, y: base + s.bodyH * 0.34 },
    { z: half * 0.78, w: s.width * 0.47, y: base + s.bodyH * 0.78 },
    { z: half * 0.35, w: s.width * 0.50, y: base + s.bodyH },
    { z: -half * 0.42, w: s.width * 0.50, y: base + s.bodyH * 0.96 },
    { z: -half * 0.82, w: s.width * 0.44, y: base + s.bodyH * 0.78 },
    { z: -half, w: s.width * 0.36, y: base + s.bodyH * 0.38 },
  ];
  const bodyQuads: Point3[][] = [];
  const bottomY = base - 0.06;
  for (let i = 0; i < profile.length - 1; i++) {
    const a = profile[i], b = profile[i + 1];
    bodyQuads.push([
      [-a.w, a.y, a.z], [a.w, a.y, a.z], [b.w, b.y, b.z], [-b.w, b.y, b.z],
    ]);
    bodyQuads.push([
      [-a.w, bottomY, a.z], [-a.w, a.y, a.z], [-b.w, b.y, b.z], [-b.w, bottomY, b.z],
    ]);
    bodyQuads.push([
      [a.w, bottomY, a.z], [a.w, a.y, a.z], [b.w, b.y, b.z], [b.w, bottomY, b.z],
    ]);
  }
  bodyQuads.push([
    [-profile[0].w, bottomY, profile[0].z], [profile[0].w, bottomY, profile[0].z],
    [profile[0].w, profile[0].y, profile[0].z], [-profile[0].w, profile[0].y, profile[0].z],
  ]);
  bodyQuads.push([
    [-profile[profile.length - 1].w, bottomY, profile[profile.length - 1].z],
    [profile[profile.length - 1].w, bottomY, profile[profile.length - 1].z],
    [profile[profile.length - 1].w, profile[profile.length - 1].y, profile[profile.length - 1].z],
    [-profile[profile.length - 1].w, profile[profile.length - 1].y, profile[profile.length - 1].z],
  ]);
  root.add(surface(bodyQuads, paint));

  // Cockpit: narrower roof and slanted windshields instead of a rectangular glass box.
  const w0 = s.cabinW * 0.5;
  const w1 = w0 * 0.82;
  const y0 = base + s.bodyH * 0.82;
  const y1 = y0 + s.cabinH;
  const frontBottom = s.cabinZ + s.cabinLen * 0.54;
  const rearBottom = s.cabinZ - s.cabinLen * 0.54;
  const frontTop = frontBottom - s.cabinLen * 0.24;
  const rearTop = rearBottom + s.cabinLen * 0.25;
  const cockpitQuads: Point3[][] = [
    // roof
    [[-w1, y1, frontTop], [w1, y1, frontTop], [w1, y1, rearTop], [-w1, y1, rearTop]],
    // front and rear sloped glass
    [[-w0, y0, frontBottom], [w0, y0, frontBottom], [w1, y1, frontTop], [-w1, y1, frontTop]],
    [[w0, y0, rearBottom], [-w0, y0, rearBottom], [-w1, y1, rearTop], [w1, y1, rearTop]],
    // side glazing
    [[-w0, y0, frontBottom], [-w0, y0, rearBottom], [-w1, y1, rearTop], [-w1, y1, frontTop]],
    [[w0, y0, rearBottom], [w0, y0, frontBottom], [w1, y1, frontTop], [w1, y1, rearTop]],
  ];
  root.add(surface(cockpitQuads, glass));
  // Roof skin and subtle side pillars.
  root.add(surface([[[ -w1, y1 + 0.018, frontTop ], [ w1, y1 + 0.018, frontTop ], [ w1, y1 + 0.018, rearTop ], [ -w1, y1 + 0.018, rearTop ]]], paint));
  for (const side of [-1, 1]) {
    root.add(beam(new THREE.Vector3(side * w0, y0, frontBottom), new THREE.Vector3(side * w1, y1, frontTop), 0.045, paint));
    root.add(beam(new THREE.Vector3(side * w0, y0, rearBottom), new THREE.Vector3(side * w1, y1, rearTop), 0.045, paint));
    // Door cut line and flush handle.
    add(0.025, 0.015, s.cabinLen * 0.72, side * (s.width * 0.495), base + s.bodyH * 0.47, s.cabinZ - 0.05, paintDark);
    add(0.025, 0.035, 0.22, side * (s.width * 0.505), base + s.bodyH * 0.56, s.cabinZ - 0.12, chrome);
    // Side mirror, mounted beside the front side window.
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.105, 9, 7), paint);
    mirror.position.set(side * (w0 + 0.12), y0 + 0.12, frontBottom - 0.16);
    mirror.scale.set(1.15, 0.62, 0.8);
    root.add(mirror);
  }

  // Hood creases, side skirts and front/rear aerodynamic details.
  for (const side of [-1, 1]) {
    const crease = add(0.035, 0.018, half * 0.58, side * s.width * 0.28, base + s.bodyH * 0.94, half * 0.42, paintDark);
    crease.rotation.y = side * -0.025;
    add(0.095, 0.14, s.length * 0.66, side * (s.width * 0.48), base + 0.02, -0.02, trim);
  }
  add(s.width * 0.88, 0.13, 0.24, 0, base + 0.05, half + 0.02, trim); // front splitter
  add(s.width * 0.9, 0.16, 0.28, 0, base + 0.06, -half - 0.015, trim); // rear diffuser
  add(s.width * 0.34, 0.12, 0.045, 0, base + s.bodyH * 0.42, half + 0.035, trim); // grille
  add(s.width * 0.36, 0.055, 0.06, 0, base + s.bodyH * 0.36, -half - 0.04, chrome); // plate trim

  // Front lamps and full-width rear light bar.
  for (const side of [-1, 1]) {
    const frontLamp = add(0.48, 0.105, 0.075, side * s.width * 0.29, base + s.bodyH * 0.61, half * 0.91, head);
    frontLamp.rotation.y = side * -0.12;
    const rearLamp = add(0.52, 0.11, 0.07, side * s.width * 0.29, base + s.bodyH * 0.58, -half * 0.96, tail);
    rearLamp.rotation.y = side * 0.08;
  }
  add(s.width * 0.52, 0.035, 0.08, 0, base + s.bodyH * 0.63, -half * 0.99, tail);

  // Wheel arches and detailed alloy wheels.
  const frontPivots: THREE.Group[] = [];
  const spinners: THREE.Group[] = [];
  const wheelX = s.width / 2 - s.tireW / 2 + 0.015;
  const archGeo = new THREE.TorusGeometry(s.wheelR * 1.13, 0.045, 6, 22);
  for (const z of [s.frontZ, s.rearZ]) {
    for (const side of [-1, 1]) {
      const arch = new THREE.Mesh(archGeo, paint);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(side * (wheelX - 0.01), s.wheelR, z);
      arch.scale.set(1, 1.04, 1.08);
      root.add(arch);
    }
  }
  const addWheel = (x: number, z: number, front: boolean): void => {
    const pivot = new THREE.Group();
    pivot.position.set(x, s.wheelR, z);
    const spinner = new THREE.Group();
    const tyreMesh = new THREE.Mesh(new THREE.CylinderGeometry(s.wheelR, s.wheelR, s.tireW, 24), tire);
    tyreMesh.rotation.z = Math.PI / 2;
    spinner.add(tyreMesh);
    const alloy = new THREE.Mesh(new THREE.CylinderGeometry(s.wheelR * 0.68, s.wheelR * 0.68, s.tireW + 0.035, 20), rim);
    alloy.rotation.z = Math.PI / 2;
    spinner.add(alloy);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(s.wheelR * 0.18, s.wheelR * 0.18, s.tireW + 0.05, 12), paintDark);
    hub.rotation.z = Math.PI / 2;
    spinner.add(hub);
    const spokePositions: number[] = [];
    const innerR = s.wheelR * 0.13;
    const outerR = s.wheelR * 0.61;
    const spokeWidth = 0.048;
    for (let i = 0; i < 5; i++) {
      const angle = (i * Math.PI * 2) / 5;
      const dy = Math.cos(angle), dz = Math.sin(angle);
      const py = -dz * spokeWidth * 0.5, pz = dy * spokeWidth * 0.5;
      const a = [innerR * dy + py, innerR * dz + pz];
      const b = [outerR * dy + py, outerR * dz + pz];
      const c = [outerR * dy - py, outerR * dz - pz];
      const d = [innerR * dy - py, innerR * dz - pz];
      spokePositions.push(
        0, a[0], a[1], 0, b[0], b[1], 0, c[0], c[1],
        0, a[0], a[1], 0, c[0], c[1], 0, d[0], d[1],
      );
    }
    const spokeGeometry = new THREE.BufferGeometry();
    spokeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(spokePositions, 3));
    spokeGeometry.computeVertexNormals();
    const spokes = new THREE.Mesh(spokeGeometry, chrome);
    spokes.material.side = THREE.DoubleSide;
    spinner.add(spokes);
    pivot.add(spinner);
    root.add(pivot);
    spinners.push(spinner);
    if (front) frontPivots.push(pivot);
  };
  addWheel(-wheelX, s.frontZ, true);
  addWheel(wheelX, s.frontZ, true);
  addWheel(-wheelX, s.rearZ, false);
  addWheel(wheelX, s.rearZ, false);

  // Spoiler options remain specific to each car.
  if (s.spoiler === 'lip') {
    add(s.width * 0.82, 0.075, 0.22, 0, base + s.bodyH * 0.82, -half + 0.16, paint);
  } else {
    add(0.075, 0.35, 0.1, s.width * 0.31, base + s.bodyH + 0.2, -half + 0.34, trim);
    add(0.075, 0.35, 0.1, -s.width * 0.31, base + s.bodyH + 0.2, -half + 0.34, trim);
    add(s.width * 1.02, 0.085, 0.36, 0, base + s.bodyH + 0.4, -half + 0.34, paint);
  }
  if (s.hoodScoop) {
    add(0.62, 0.09, 0.72, 0, base + s.bodyH + 0.035, half * 0.48, paintDark);
    add(0.38, 0.035, 0.46, 0, base + s.bodyH + 0.09, half * 0.48, trim);
  }
  // Twin exhaust tips.
  for (const side of [-1, 1]) {
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.16, 10), chrome);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(side * s.width * 0.31, base + 0.12, -half - 0.12);
    root.add(exhaust);
  }

  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff8a2b, transparent: true, opacity: 0.85 });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.6, 10), flameMat);
  flame.rotation.x = -Math.PI / 2;
  flame.position.set(0, 0.6, -half - 0.3);
  flame.visible = false;
  root.add(flame);

  root.traverse((o: THREE.Object3D) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });

  return {
    root, paint, frontPivots, spinners, flame,
    rearWheels: [new THREE.Vector3(-wheelX, s.wheelR, s.rearZ), new THREE.Vector3(wheelX, s.wheelR, s.rearZ)],
    wheelR: s.wheelR,
    halfWidth: s.width / 2,
  };
}
