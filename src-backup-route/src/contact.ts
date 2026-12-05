// Tabrakan sederhana antar mobil: setiap mobil diwakili dua lingkaran (depan dan belakang).
// Kerusakan dan percikan dihitung oleh sesi dari data kontak yang dikembalikan di sini (Tahap 6).
import type { Car } from './car';

const SHOULDER = 1.4;     // jarak titik tabrak dari pusat mobil ke depan/belakang (m)
const RADIUS = 1.05;      // radius lingkaran tabrakan (m)
const RESTITUTION = 0.25; // seberapa memantul tabrakan (0 = tidak memantul)

interface Probe { x: number; z: number; }

function probes(c: Car): Probe[] {
  const sx = Math.sin(c.heading) * SHOULDER;
  const sz = Math.cos(c.heading) * SHOULDER;
  return [
    { x: c.x + sx, z: c.z + sz },
    { x: c.x - sx, z: c.z - sz },
  ];
}

export interface Contact {
  a: Car;
  b: Car;
  /** Kecepatan saling mendekat (m/s) saat tabrakan. 0 bila hanya bersentuhan atau menjauh. */
  impact: number;
  /** Titik tengah kontak di lantai (m). */
  x: number;
  z: number;
}

/**
 * Memeriksa semua pasangan mobil. Bila bertabrakan, mobil dipisahkan dan
 * kecepatannya saling dipantulkan. Mengembalikan daftar pasangan yang bertabrakan.
 */
export function resolveContacts(cars: Car[]): Contact[] {
  const contacts: Contact[] = [];
  const reach = 2 * (SHOULDER + RADIUS);

  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      if (Math.hypot(a.x - b.x, a.z - b.z) > reach) continue;

      // Cari pasangan lingkaran yang paling dalam tumpang tindihnya
      let best = 0;
      let nx = 0;
      let nz = 0;
      let cx = 0;
      let cz = 0;
      for (const pa of probes(a)) {
        for (const pb of probes(b)) {
          const dx = pb.x - pa.x;
          const dz = pb.z - pa.z;
          const d = Math.hypot(dx, dz);
          const overlap = 2 * RADIUS - d;
          if (overlap > best && d > 1e-6) {
            best = overlap;
            nx = dx / d;
            nz = dz / d;
            cx = (pa.x + pb.x) / 2;
            cz = (pa.z + pb.z) / 2;
          }
        }
      }
      if (best <= 0) continue;

      // Pisahkan kedua mobil sama besar
      const half = best / 2;
      a.nudge(-nx * half, -nz * half, 0, 0);
      b.nudge(nx * half, nz * half, 0, 0);

      // Pantulkan kecepatan hanya jika keduanya saling mendekat
      const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      let impact = 0;
      if (rv < 0) {
        impact = -rv;
        const impulse = (-(1 + RESTITUTION) * rv) / 2;
        a.nudge(0, 0, -impulse * nx, -impulse * nz);
        b.nudge(0, 0, impulse * nx, impulse * nz);
      }
      contacts.push({ a, b, impact, x: cx, z: cz });
    }
  }
  return contacts;
}
