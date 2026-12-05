/** Jalur balap bergelombang: koordinat simulasi tetap sederhana, visual mengikuti spline analitik. */
export interface RoutePoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

const centerX = (z: number): number =>
  23 * Math.sin(z / 145) + 10 * Math.sin(z / 57) + 4 * Math.sin(z / 29);
const heightY = (z: number): number =>
  7 * Math.sin(z / 190) + 3.2 * Math.sin(z / 83) + 1.2 * Math.sin(z / 39);

export function routeAt(z: number, lateral = 0): RoutePoint {
  const e = 0.5;
  const dx = (centerX(z + e) - centerX(z - e)) / (2 * e);
  const dy = (heightY(z + e) - heightY(z - e)) / (2 * e);
  const yaw = Math.atan(dx);
  const pitch = Math.atan(dy);
  return {
    x: centerX(z) + lateral * Math.cos(yaw),
    y: heightY(z) + lateral * Math.sin(pitch) * 0.015,
    z: z - lateral * Math.sin(yaw),
    yaw,
    pitch,
  };
}
