import type { EnvId, TimeId } from './environments';
import { DEFAULT_VOLUME, clampVolume } from './audioMath';

export type Quality = 'low' | 'medium' | 'high' | 'ultra';

export interface Settings {
  quality: Quality;
  steerSensitivity: number;
  showTouch: boolean;
  environment: EnvId;
  timeOfDay: TimeId;
  /** Volume suara 0 sampai 1 (Tahap 9). */
  volume: number;
}

export interface QualityPreset {
  /** Pengali resolusi render dikali devicePixelRatio (maksimum 2). */
  resolutionScale: number;
  shadows: boolean;
  shadowMapSize: number;
  fogNear: number;
  fogFar: number;
}

export const PRESETS: Record<Quality, QualityPreset> = {
  low: { resolutionScale: 0.6, shadows: false, shadowMapSize: 512, fogNear: 90, fogFar: 260 },
  medium: { resolutionScale: 0.85, shadows: true, shadowMapSize: 1024, fogNear: 130, fogFar: 340 },
  high: { resolutionScale: 1, shadows: true, shadowMapSize: 2048, fogNear: 170, fogFar: 420 },
  ultra: { resolutionScale: 1.25, shadows: true, shadowMapSize: 2048, fogNear: 220, fogFar: 520 },
};

const ENV_IDS: EnvId[] = ['city', 'desert', 'forest', 'mountain', 'bridge', 'nightcity'];
const TIME_IDS: TimeId[] = ['day', 'sunset', 'night'];

const STORAGE_KEY = 'apex-pursuit:settings';

/** Membaca pengaturan dari penyimpanan lokal. Aman jika penyimpanan tidak tersedia. */
export function loadSettings(defaultTouch: boolean): Settings {
  const defaults: Settings = {
    quality: 'medium',
    steerSensitivity: 1,
    showTouch: defaultTouch,
    environment: 'city',
    timeOfDay: 'day',
    volume: DEFAULT_VOLUME,
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Settings>;
    const q = parsed.quality;
    const sens = typeof parsed.steerSensitivity === 'number' && Number.isFinite(parsed.steerSensitivity) ? parsed.steerSensitivity : 1;
    return {
      quality: q && q in PRESETS ? q : defaults.quality,
      steerSensitivity: Math.min(1.5, Math.max(0.5, sens)),
      showTouch: typeof parsed.showTouch === 'boolean' ? parsed.showTouch : defaultTouch,
      environment: ENV_IDS.includes(parsed.environment as EnvId) ? (parsed.environment as EnvId) : defaults.environment,
      timeOfDay: TIME_IDS.includes(parsed.timeOfDay as TimeId) ? (parsed.timeOfDay as TimeId) : defaults.timeOfDay,
      volume: clampVolume(typeof parsed.volume === 'number' ? parsed.volume : DEFAULT_VOLUME),
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Penyimpanan tidak tersedia (mis. mode privat); pengaturan tetap berlaku untuk sesi ini.
  }
}
