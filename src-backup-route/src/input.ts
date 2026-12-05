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

/**
 * Menggabungkan input keyboard dan tombol sentuh.
 * Input hanya dibaca saat `enabled` true (mode mengemudi).
 */
export class InputManager {
  enabled = false;

  private readonly keys = new Set<string>();
  private readonly touchPointers: Record<TouchControl, Set<number>> = {
    gas: new Set(),
    brake: new Set(),
    left: new Set(),
    right: new Set(),
    handbrake: new Set(),
    nitro: new Set(),
  };

  constructor(root: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      for (const pointers of Object.values(this.touchPointers)) pointers.clear();
      root.querySelectorAll<HTMLElement>('[data-ctl]').forEach((el) => el.classList.remove('pressed'));
    });

    root.querySelectorAll<HTMLElement>('[data-ctl]').forEach((el) => {
      const ctl = el.dataset.ctl as TouchControl;
      const press = (e: PointerEvent): void => {
        e.preventDefault();
        this.touchPointers[ctl].add(e.pointerId);
        try { el.setPointerCapture(e.pointerId); } catch { /* Pointer mungkin sudah tidak aktif. */ }
        el.classList.add('pressed');
      };
      const release = (e: PointerEvent): void => {
        e.preventDefault();
        this.touchPointers[ctl].delete(e.pointerId);
        if (this.touchPointers[ctl].size === 0) el.classList.remove('pressed');
      };
      el.addEventListener('pointerdown', press);
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
    });
  }

  read(): DriveInput {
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
