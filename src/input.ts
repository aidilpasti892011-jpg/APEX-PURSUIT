export interface DriveInput {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
  nitro: boolean;
}

type TouchControl = 'gas' | 'brake' | 'left' | 'right' | 'handbrake' | 'nitro';

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight',
]);

const NEUTRAL: DriveInput = {
  throttle: false,
  brake: false,
  left: false,
  right: false,
  handbrake: false,
  nitro: false,
};

export class InputManager {
  private active = false;
  private readonly keys = new Set<string>();
  private readonly touchPointers: Record<TouchControl, Set<number>> = {
    gas: new Set(),
    brake: new Set(),
    left: new Set(),
    right: new Set(),
    handbrake: new Set(),
    nitro: new Set(),
  };

  constructor(private readonly root: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => this.clear());

    root.querySelectorAll<HTMLElement>('[data-ctl]').forEach((el) => {
      const ctl = el.dataset.ctl as TouchControl;

      const release = (e: PointerEvent): void => {
        this.touchPointers[ctl].delete(e.pointerId);
        if (this.touchPointers[ctl].size === 0) {
          el.classList.remove('pressed');
        }
      };

      el.addEventListener('pointerdown', (e: PointerEvent) => {
        if (!this.active) return;
        e.preventDefault();
        this.touchPointers[ctl].add(e.pointerId);
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          // Abaikan jika pointer sudah tidak aktif.
        }
        el.classList.add('pressed');
      });

      el.addEventListener('pointerup', (e: PointerEvent) => {
        e.preventDefault();
        release(e);
      });

      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
    });
  }

  set enabled(value: boolean) {
    this.active = value;
    if (!value) this.clear();
  }

  get enabled(): boolean {
    return this.active;
  }

  private clear(): void {
    this.keys.clear();
    for (const pointers of Object.values(this.touchPointers)) {
      pointers.clear();
    }
    this.root.querySelectorAll<HTMLElement>('[data-ctl]').forEach((el) => {
      el.classList.remove('pressed');
    });
  }

  read(): DriveInput {
    if (!this.active) return { ...NEUTRAL };

    const k = this.keys;
    const t = this.touchPointers;

    return {
      throttle: k.has('KeyW') || k.has('ArrowUp') || t.gas.size > 0,
      brake: k.has('KeyS') || k.has('ArrowDown') || t.brake.size > 0,
      left: k.has('KeyA') || k.has('ArrowLeft') || t.left.size > 0,
      right: k.has('KeyD') || k.has('ArrowRight') || t.right.size > 0,
      handbrake: k.has('Space') || t.handbrake.size > 0,
      nitro: k.has('ShiftLeft') || k.has('ShiftRight') || t.nitro.size > 0,
    };
  }
}
