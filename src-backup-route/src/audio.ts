// Suara sintetis Tahap 9: mesin, ban, nitro, tabrakan, dan efek antarmuka.
// Semua bunyi dibuat dari Web Audio API (osilator dan derau). Tidak ada file audio dari luar.
// AudioContext baru dibuat setelah pemain menyentuh layar atau menekan tombol (aturan autoplay browser).
import { DEFAULT_VOLUME, clampVolume, engineLevel, enginePitch, tireLevel } from './audioMath';

export type SoundEvent = 'beep' | 'go' | 'crash' | 'click' | 'win' | 'lose' | 'chime';

export interface SoundState {
  /** true saat layar mengemudi sedang tampil. */
  active: boolean;
  speed: number;
  throttle: boolean;
  drifting: boolean;
  nitro: boolean;
}

const SMOOTH = 0.08; // detik, untuk perpindahan keras suara yang halus
const MASTER_SCALE = 0.6;

export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private tireGain: GainNode | null = null;
  private nitroGain: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private volume = DEFAULT_VOLUME;

  get ready(): boolean {
    return this.ctx !== null;
  }

  /** Membuat AudioContext. Aman dipanggil berkali-kali; wajib dari gestur pemain. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return; // browser tanpa Web Audio: permainan tetap jalan tanpa suara
    try {
      this.ctx = new AC();
      this.build(this.ctx);
    } catch {
      this.ctx = null;
    }
  }

  setVolume(v: number): void {
    this.volume = clampVolume(v);
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.volume * MASTER_SCALE, this.ctx.currentTime, SMOOTH);
  }

  /** Dipanggil tiap frame saat mengemudi. Mengatur mesin, ban, dan nitro. */
  update(st: SoundState): void {
    const c = this.ctx;
    if (!c || !this.engineOsc || !this.engineGain || !this.tireGain || !this.nitroGain) return;
    const now = c.currentTime;
    const on = st.active;
    this.engineOsc.frequency.setTargetAtTime(enginePitch(st.speed, st.throttle), now, SMOOTH);
    this.engineGain.gain.setTargetAtTime(on ? engineLevel(st.speed, st.throttle) * 0.35 : 0, now, SMOOTH);
    this.tireGain.gain.setTargetAtTime(on ? tireLevel(st.drifting, st.speed) * 0.4 : 0, now, SMOOTH);
    this.nitroGain.gain.setTargetAtTime(on && st.nitro ? 0.12 : 0, now, SMOOTH);
  }

  /** Efek sekali bunyi. `level` 0 sampai 1 untuk keras (dipakai tabrakan). */
  play(ev: SoundEvent, level = 1): void {
    const c = this.ctx;
    const master = this.master;
    if (!c || !master) return;
    const t = c.currentTime + 0.01;
    switch (ev) {
      case 'beep':
        this.tone(880, 'sine', t, 0.12, 0.25);
        break;
      case 'go':
        this.tone(1320, 'square', t, 0.35, 0.2);
        break;
      case 'click':
        this.tone(1800, 'triangle', t, 0.03, 0.12);
        break;
      case 'chime':
        this.tone(988, 'sine', t, 0.15, 0.2);
        this.tone(1319, 'sine', t + 0.15, 0.2, 0.2);
        break;
      case 'win':
        [523, 659, 784].forEach((f, i) => this.tone(f, 'triangle', t + i * 0.12, 0.18, 0.25));
        break;
      case 'lose':
        this.tone(330, 'sawtooth', t, 0.22, 0.15, 247);
        this.tone(247, 'sawtooth', t + 0.22, 0.3, 0.15, 165);
        break;
      case 'crash':
        this.burst(t, 0.35, 300 + 400 * (1 - level), 0.5 * Math.max(0.2, level));
        break;
    }
  }

  private build(c: AudioContext): void {
    const master = c.createGain();
    master.gain.value = this.volume * MASTER_SCALE;
    master.connect(c.destination);
    this.master = master;

    // Mesin: gigi gergaji dilunakkan filter lowpass
    const engineOsc = c.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 42;
    const engineFilter = c.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 650;
    const engineGain = c.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(master);
    engineOsc.start();
    this.engineOsc = engineOsc;
    this.engineGain = engineGain;

    // Derau putih sekali buat, dipakai ulang untuk ban dan nitro
    const sr = c.sampleRate;
    const buf = c.createBuffer(1, sr, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buf;

    // Ban berdecit: derau pita tengah
    const tireSrc = c.createBufferSource();
    tireSrc.buffer = buf;
    tireSrc.loop = true;
    const tireFilter = c.createBiquadFilter();
    tireFilter.type = 'bandpass';
    tireFilter.frequency.value = 1800;
    tireFilter.Q.value = 1.2;
    const tireGain = c.createGain();
    tireGain.gain.value = 0;
    tireSrc.connect(tireFilter).connect(tireGain).connect(master);
    tireSrc.start();
    this.tireGain = tireGain;

    // Nitro: derau pita tinggi
    const nitroSrc = c.createBufferSource();
    nitroSrc.buffer = buf;
    nitroSrc.loop = true;
    const nitroFilter = c.createBiquadFilter();
    nitroFilter.type = 'highpass';
    nitroFilter.frequency.value = 2500;
    const nitroGain = c.createGain();
    nitroGain.gain.value = 0;
    nitroSrc.connect(nitroFilter).connect(nitroGain).connect(master);
    nitroSrc.start();
    this.nitroGain = nitroGain;
  }

  private tone(freq: number, type: OscillatorType, start: number, dur: number, gain: number, endFreq?: number): void {
    const c = this.ctx;
    if (!c || !this.master) return;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    if (endFreq !== undefined) o.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(gain, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g).connect(this.master);
    o.start(start);
    o.stop(start + dur + 0.02);
  }

  private burst(start: number, dur: number, freq: number, gain: number): void {
    const c = this.ctx;
    if (!c || !this.master || !this.noise) return;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(start, 0, dur + 0.05);
    src.stop(start + dur + 0.05);
  }
}
