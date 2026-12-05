// Protokol multipemain (Tahap 8): format pesan dan pemeriksaan data dari server.
// Fungsi di sini murni (tanpa DOM) agar bisa diuji headless.

export interface NetPlayer {
  id: string;
  name: string;
  car: string;
  color: number;
  x: number;
  z: number;
  h: number;
}

export type ServerMsg =
  | { t: 'welcome'; id: string; room: string; players: NetPlayer[] }
  | { t: 'join'; player: NetPlayer }
  | { t: 'leave'; id: string }
  | { t: 'state'; id: string; x: number; z: number; h: number }
  | { t: 'error'; msg: string };

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isId = (v: unknown): v is string => typeof v === 'string' && v.length >= 1 && v.length <= 16;

function asPlayer(v: unknown): NetPlayer | null {
  if (!v || typeof v !== 'object') return null;
  const p = v as Record<string, unknown>;
  if (!isId(p.id) || typeof p.name !== 'string' || p.name.length > 16 || typeof p.car !== 'string' || p.car.length > 20) return null;
  if (!isNum(p.color) || !Number.isInteger(p.color) || p.color < 0 || p.color > 0xffffff) return null;
  if (!isNum(p.x) || Math.abs(p.x) > 100 || !isNum(p.z) || Math.abs(p.z) > 1e7 || !isNum(p.h) || Math.abs(p.h) > Math.PI * 4) return null;
  return { id: p.id, name: p.name, car: p.car, color: p.color, x: p.x, z: p.z, h: p.h };
}

/** Membaca satu pesan dari server. Mengembalikan null bila bentuknya tidak dikenal atau datanya rusak. */
export function parseServerMsg(text: string): ServerMsg | null {
  let m: unknown;
  try {
    m = JSON.parse(text);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  const o = m as Record<string, unknown>;
  switch (o.t) {
    case 'welcome': {
      if (!isId(o.id) || typeof o.room !== 'string' || !/^[A-Z0-9]{4,6}$/.test(o.room) || !Array.isArray(o.players) || o.players.length > 8) return null;
      const players = o.players.map(asPlayer);
      if (players.some((p) => p === null)) return null;
      return { t: 'welcome', id: o.id, room: o.room, players: players as NetPlayer[] };
    }
    case 'join': {
      const player = asPlayer(o.player);
      return player ? { t: 'join', player } : null;
    }
    case 'leave':
      return isId(o.id) ? { t: 'leave', id: o.id } : null;
    case 'state':
      return isId(o.id) && isNum(o.x) && Math.abs(o.x) <= 100 && isNum(o.z) && Math.abs(o.z) <= 1e7 && isNum(o.h) && Math.abs(o.h) <= Math.PI * 4
        ? { t: 'state', id: o.id, x: o.x, z: o.z, h: o.h }
        : null;
    case 'error':
      return typeof o.msg === 'string' && o.msg.length <= 160 ? { t: 'error', msg: o.msg } : null;
    default:
      return null;
  }
}

/** Nama pemain: tanpa karakter kontrol, maksimum 16 karakter, dan tidak boleh kosong. */
export function cleanName(v: string): string {
  const s = v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 16);
  return s.length > 0 ? s : 'Pemain';
}

/** Kode room: 4 sampai 6 huruf besar atau angka. 'AUTO' berarti cari room yang masih punya tempat. */
export function cleanRoom(v: string): string {
  const s = v.trim().toUpperCase();
  return /^[A-Z0-9]{4,6}$/.test(s) ? s : 'AUTO';
}

export function encodeHello(name: string, car: string, color: number, room: string): string {
  const safeCar = /^[a-z0-9-]{1,20}$/.test(car) ? car : 'falcon-s';
  const safeColor = Number.isInteger(color) && color >= 0 && color <= 0xffffff ? color : 0xd62828;
  return JSON.stringify({ t: 'hello', name: cleanName(name), car: safeCar, color: safeColor, room: cleanRoom(room) });
}

export function encodeState(x: number, z: number, h: number): string {
  return JSON.stringify({ t: 'state', x, z, h });
}
