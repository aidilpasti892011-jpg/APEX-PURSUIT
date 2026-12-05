// Koneksi WebSocket ke server multipemain (Tahap 8). Tidak ada logika permainan di sini.
import { parseServerMsg, type ServerMsg } from './netproto';

export class NetClient {
  private ws: WebSocket | null = null;

  constructor(
    private readonly onMessage: (m: ServerMsg) => void,
    private readonly onClose: (reason: string) => void,
  ) {}

  get open(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  /** Membuka koneksi lalu mengirim hello. Promise selesai saat koneksi terbuka. */
  connect(url: string, hello: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      let opened = false;
      this.ws = ws;
      ws.onopen = () => {
        opened = true;
        ws.send(hello);
        resolve();
      };
      ws.onmessage = (ev: MessageEvent) => {
        const m = parseServerMsg(String(ev.data));
        if (m) this.onMessage(m);
      };
      ws.onerror = () => {
        if (!opened) reject(new Error('Tidak bisa terhubung'));
      };
      ws.onclose = () => {
        if (this.ws !== ws) return; // sudah ditutup lewat close()
        this.ws = null;
        this.onClose(opened ? 'Koneksi terputus' : 'Koneksi gagal. Pastikan server berjalan dan alamatnya benar.');
      };
    });
  }

  send(text: string): void {
    if (this.open) this.ws?.send(text);
  }

  /** Menutup koneksi dan memberi tahu pemilik bahwa koneksi berakhir. */
  close(): void {
    const ws = this.ws;
    if (!ws) return;
    this.ws = null;
    ws.close();
    this.onClose('Terputus');
  }
}
