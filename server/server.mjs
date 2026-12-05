// Server multipemain APEX PURSUIT (Tahap 8, diperluas di Tahap 11: room dan matchmaking).
// Hanya memakai modul bawaan Node.js (http, crypto), tanpa paket luar.
// Protokol WebSocket (RFC 6455) diterapkan langsung: handshake, bingkai teks, ping/pong, dan close.
// Ini server untuk jaringan lokal. Belum ada login, penyimpanan, atau anti-curang.
import http from 'node:http';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
export const MAX_PLAYERS = 8;           // pemain per room
export const MAX_CONNECTIONS = 64;      // total koneksi di server
export const MAX_FRAME = 4096;          // byte per bingkai dari klien
export const MAX_MSG_PER_SEC = 40;      // pesan per detik per klien
const CAR_ID = /^[a-z0-9-]{1,20}$/;
const ROOM_CODE = /^[A-Z0-9]{4,6}$/;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // tanpa huruf yang mirip (I, O, 0, 1)

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function cleanName(v) {
  if (typeof v !== 'string') return 'Pemain';
  // Buang karakter kontrol, potong 16 karakter
  const s = v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 16);
  return s.length > 0 ? s : 'Pemain';
}

function randomCode(exists) {
  for (;;) {
    let code = '';
    for (let i = 0; i < 4; i++) code += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
    if (!exists(code)) return code;
  }
}

function frame(op, payload) {
  const n = payload.length;
  let head;
  if (n < 126) {
    head = Buffer.from([0x80 | op, n]);
  } else if (n < 65536) {
    head = Buffer.alloc(4);
    head[0] = 0x80 | op;
    head[1] = 126;
    head.writeUInt16BE(n, 2);
  } else {
    head = Buffer.alloc(10);
    head[0] = 0x80 | op;
    head[1] = 127;
    head.writeBigUInt64BE(BigInt(n), 2);
  }
  return Buffer.concat([head, payload]);
}

/** Membaca satu bingkai dari buffer. Mengembalikan 'incomplete', 'invalid', atau bingkai. */
function parseFrame(buf) {
  if (buf.length < 2) return 'incomplete';
  const fin = (buf[0] & 0x80) !== 0;
  const rsv = buf[0] & 0x70;
  const op = buf[0] & 0x0f;
  const masked = (buf[1] & 0x80) !== 0;
  let len = buf[1] & 0x7f;
  let off = 2;
  if (len === 126) {
    if (buf.length < 4) return 'incomplete';
    len = buf.readUInt16BE(2);
    off = 4;
  } else if (len === 127) {
    if (buf.length < 10) return 'incomplete';
    const big = buf.readBigUInt64BE(2);
    if (big > BigInt(MAX_FRAME)) return 'invalid';
    len = Number(big);
    off = 10;
  }
  // Klien wajib mengirim bingkai ber-mask, tanpa ekstensi/fragmentasi.
  // Control frame harus final dan payload-nya maksimal 125 byte.
  if (rsv !== 0 || !masked || !fin || ![0x1, 0x8, 0x9, 0xa].includes(op)) return 'invalid';
  if (len > MAX_FRAME || (op >= 0x8 && len > 125) || (op === 0x8 && len === 1)) return 'invalid';
  // Tolak panjang non-kanonis agar parser tidak menerima frame ambigu.
  if ((buf[1] & 0x7f) === 126 && len < 126) return 'invalid';
  if ((buf[1] & 0x7f) === 127 && len < 65536) return 'invalid';
  if (buf.length < off + 4 + len) return 'incomplete';
  const mask = buf.subarray(off, off + 4);
  const payload = Buffer.alloc(len);
  for (let i = 0; i < len; i++) payload[i] = buf[off + 4 + i] ^ mask[i & 3];
  return { op, payload, size: off + 4 + len };
}

export function createServer() {
  /** id -> data pemain (semua room). */
  const players = new Map();
  /** kode room -> Set pemain. Room kosong dihapus. */
  const rooms = new Map();
  let nextId = 1;
  let connections = 0;

  function sendJson(conn, obj) {
    if (conn.closed) return;
    // Putuskan klien lambat sebelum antrean output menghabiskan memori server.
    if (conn.socket.writableLength > 256 * 1024) {
      close(conn, 1008);
      return;
    }
    conn.socket.write(frame(0x1, Buffer.from(JSON.stringify(obj), 'utf8')));
  }

  function broadcastRoom(code, obj, except = null) {
    for (const p of rooms.get(code) ?? []) {
      if (p.conn !== except) sendJson(p.conn, obj);
    }
  }

  function close(conn, code) {
    if (conn.closed) return;
    conn.closed = true;
    try {
      const p = Buffer.alloc(2);
      p.writeUInt16BE(code);
      conn.socket.write(frame(0x8, p));
    } catch {
      // Soket sudah tertutup; tidak ada yang perlu dilakukan
    }
    conn.socket.end();
    leave(conn);
  }

  function leave(conn) {
    const p = conn.player;
    if (!p) return;
    conn.player = null;
    players.delete(p.id);
    const set = rooms.get(p.room);
    if (set) {
      set.delete(p);
      if (set.size === 0) rooms.delete(p.room);
    }
    broadcastRoom(p.room, { t: 'leave', id: p.id });
  }

  /** Mencari atau membuat room sesuai permintaan klien. Mengembalikan kode room atau pesan error. */
  function resolveRoom(requested) {
    if (requested === undefined || requested === '' || requested === 'AUTO') {
      for (const [code, set] of rooms) {
        if (set.size < MAX_PLAYERS) return code;
      }
      return randomCode((c) => rooms.has(c));
    }
    if (typeof requested !== 'string' || !ROOM_CODE.test(requested)) return null;
    const set = rooms.get(requested);
    if (set && set.size >= MAX_PLAYERS) return 'FULL';
    return requested;
  }

  function handleText(conn, payload) {
    const now = Date.now();
    if (now - conn.windowStart >= 1000) {
      conn.windowStart = now;
      conn.count = 0;
    }
    conn.count++;
    if (conn.count > MAX_MSG_PER_SEC) {
      sendJson(conn, { t: 'error', msg: 'Terlalu banyak pesan' });
      return;
    }

    let msg;
    try {
      msg = JSON.parse(payload.toString('utf8'));
    } catch {
      sendJson(conn, { t: 'error', msg: 'JSON tidak valid' });
      return;
    }
    if (!msg || typeof msg !== 'object') {
      sendJson(conn, { t: 'error', msg: 'Pesan tidak valid' });
      return;
    }

    if (msg.t === 'hello') {
      if (conn.player) {
        sendJson(conn, { t: 'error', msg: 'Sudah masuk' });
        return;
      }
      const code = resolveRoom(msg.room);
      if (code === null) {
        sendJson(conn, { t: 'error', msg: 'Kode room tidak valid (4 sampai 6 huruf atau angka)' });
        return;
      }
      if (code === 'FULL') {
        sendJson(conn, { t: 'error', msg: 'Ruangan penuh' });
        close(conn, 1008);
        return;
      }
      const id = `p${nextId++}`;
      const player = {
        id,
        room: code,
        name: cleanName(msg.name),
        car: typeof msg.car === 'string' && CAR_ID.test(msg.car) ? msg.car : 'falcon-s',
        color: Number.isInteger(msg.color) && msg.color >= 0 && msg.color <= 0xffffff ? msg.color : 0xd62828,
        x: 0,
        z: 0,
        h: 0,
        conn,
      };
      players.set(id, player);
      if (!rooms.has(code)) rooms.set(code, new Set());
      rooms.get(code).add(player);
      conn.player = player;
      const list = [...rooms.get(code)].map(publicPlayer);
      sendJson(conn, { t: 'welcome', id, room: code, players: list });
      broadcastRoom(code, { t: 'join', player: publicPlayer(player) }, conn);
      return;
    }

    if (msg.t === 'state') {
      const p = conn.player;
      if (!p) {
        sendJson(conn, { t: 'error', msg: 'Kirim hello dulu' });
        return;
      }
      const { x, z, h } = msg;
      if (!isNum(x) || !isNum(z) || !isNum(h) || Math.abs(x) > 100 || Math.abs(z) > 1e7 || Math.abs(h) > Math.PI * 4) {
        sendJson(conn, { t: 'error', msg: 'State tidak valid' });
        return;
      }
      p.x = x;
      p.z = z;
      p.h = h;
      broadcastRoom(p.room, { t: 'state', id: p.id, x, z, h }, conn);
      return;
    }

    sendJson(conn, { t: 'error', msg: 'Pesan tidak dikenal' });
  }

  function handleFrame(conn, f) {
    if (f.op === 0x1) return handleText(conn, f.payload);
    if (f.op === 0x8) return close(conn, 1000);
    if (f.op === 0x9) {
      if (!conn.closed) conn.socket.write(frame(0xa, f.payload));
      return;
    }
    close(conn, 1003);
  }

  function attach(socket) {
    const conn = { socket, player: null, closed: false, counted: true, count: 0, windowStart: Date.now() };
    let buf = Buffer.alloc(0);
    connections++;
    socket.setNoDelay(true);
    const releaseConnection = () => {
      if (!conn.counted) return;
      conn.counted = false;
      connections = Math.max(0, connections - 1);
    };
    socket.on('data', (chunk) => {
      // Batas buffer juga melindungi saat klien mengirim frame parsial berulang.
      if (buf.length + chunk.length > MAX_FRAME + 14) {
        close(conn, 1009);
        return;
      }
      buf = Buffer.concat([buf, chunk]);
      while (buf.length > 0 && !conn.closed) {
        const f = parseFrame(buf);
        if (f === 'incomplete') break;
        if (f === 'invalid') {
          close(conn, 1002);
          return;
        }
        buf = buf.subarray(f.size);
        handleFrame(conn, f);
      }
    });
    // http.Server membiarkan soket setengah terbuka, jadi 'end' harus ditangani sendiri
    socket.on('end', () => {
      releaseConnection();
      leave(conn);
      socket.end();
    });
    socket.on('close', () => {
      releaseConnection();
      conn.closed = true;
      leave(conn);
    });
    socket.on('error', () => {
      releaseConnection();
      leave(conn);
    });
  }

  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('APEX PURSUIT: server multipemain. Hubungkan lewat WebSocket.\n');
  });

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    const upgrade = typeof req.headers.upgrade === 'string' ? req.headers.upgrade.toLowerCase() : '';
    const version = req.headers['sec-websocket-version'];
    let decodedKey;
    try { decodedKey = typeof key === 'string' ? Buffer.from(key, 'base64') : Buffer.alloc(0); } catch { decodedKey = Buffer.alloc(0); }
    if (req.method !== 'GET' || upgrade !== 'websocket' || version !== '13' ||
        typeof key !== 'string' || key.length > 64 || !/^[A-Za-z0-9+/]{22}==$/.test(key) ||
        decodedKey.length !== 16 || decodedKey.toString('base64') !== key) {
      socket.destroy();
      return;
    }
    if (connections >= MAX_CONNECTIONS) {
      socket.write('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        '',
        '',
      ].join('\r\n'),
    );
    attach(socket);
  });

  return { server, players, rooms };
}

function publicPlayer(p) {
  return { id: p.id, name: p.name, car: p.car, color: p.color, x: p.x, z: p.z, h: p.h };
}

// Menjalankan langsung: node server/server.mjs
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || 8787;
  const { server } = createServer();
  server.listen(port, '0.0.0.0', () => {
    console.log(`APEX PURSUIT server berjalan di port ${port}.`);
    console.log(`Dari HP/PC lain di jaringan yang sama, pakai alamat ws://IP_KOMPUTER_ANDA:${port}`);
    console.log('Tekan Ctrl+C untuk berhenti.');
  });
}
