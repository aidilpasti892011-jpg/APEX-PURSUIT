import * as THREE from 'three';
import { CARS, PAINTS, DEFAULT_COLOR, UPGRADES, UPGRADE_COST, MAX_LEVEL, upgradedSpec, type CarSpec, type Levels } from './cars';
import { buildCarModel, type CarModel } from './carModel';
import { writeSave, levelsOf, type SaveData } from './save';
import { CAR_MIN_LEVEL, carUnlocked } from './progress';

function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const n = document.getElementById(id);
  if (!n) throw new Error(`Elemen #${id} tidak ditemukan di index.html`);
  return n as T;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

interface GarageOptions {
  save: SaveData;
  /** Dipanggil saat mobil terpilih atau warnanya berubah. changedCar = true jika mobilnya berganti. */
  onLoadout: (spec: CarSpec, color: number, levels: Levels, changedCar: boolean) => void;
  onClose: () => void;
}

export class Garage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);

  private model: CarModel | null = null;
  private index = 0;
  private angle = 0.6;
  private dragging = false;
  private lastX = 0;
  private active = false;
  /** Warna pratinjau untuk mobil yang belum dibeli. */
  private preview: Record<string, number> = {};
  private msgTimer = 0;
  private upOpen = false;

  private readonly save: SaveData;
  private readonly opts: GarageOptions;

  constructor(opts: GarageOptions) {
    this.opts = opts;
    this.save = opts.save;

    this.scene.background = new THREE.Color(0x0b0f14);
    this.scene.fog = new THREE.Fog(0x0b0f14, 14, 30);
    this.scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x20262e, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(4, 7, 6);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xff7a3d, 1.4);
    rim.position.set(-6, 3, -5);
    this.scene.add(rim);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(7, 48),
      new THREE.MeshStandardMaterial({ color: 0x1a1f27, roughness: 0.55, metalness: 0.3 }),
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.6, 3.75, 64),
      new THREE.MeshBasicMaterial({ color: 0xff5a1f, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    this.scene.add(ring);

    this.camera.position.set(0, 1.7, 8);
    this.camera.lookAt(0, 0.8, 0);

    this.buildPaintButtons();
    this.wire();
  }

  // ---------- Siklus tampil ----------

  open(): void {
    this.active = true;
    const i = CARS.findIndex((c) => c.id === this.save.selected);
    this.index = i >= 0 ? i : 0;
    this.showCar();
  }

  close(): void {
    this.active = false;
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.position.z = aspect < 1.5 ? 10.5 : 8;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number): void {
    if (!this.dragging) this.angle += dt * 0.35;
    if (this.model) this.model.root.rotation.y = this.angle;
  }

  // ---------- Data ----------

  private get spec(): CarSpec {
    return CARS[this.index];
  }

  private owned(spec: CarSpec = this.spec): boolean {
    return this.save.owned.includes(spec.id);
  }

  private colorFor(spec: CarSpec): number {
    return this.preview[spec.id] ?? this.save.colors[spec.id] ?? DEFAULT_COLOR;
  }

  private persist(): void {
    writeSave(this.save);
  }

  // ---------- Tampilan ----------

  private showCar(): void {
    if (this.model) {
      this.scene.remove(this.model.root);
      this.model.root.traverse((o: THREE.Object3D) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    }
    this.model = buildCarModel(this.spec, this.colorFor(this.spec));
    this.model.root.rotation.y = this.angle;
    this.scene.add(this.model.root);
    this.refreshUi();
  }

  private refreshUi(): void {
    const base = this.spec;
    const s = upgradedSpec(base, levelsOf(this.save, base.id));
    $('g-name').textContent = base.name;
    $('g-tag').textContent = base.tagline;
    $('g-money').textContent = `$ ${this.save.money.toLocaleString('id-ID')}`;

    const stat = (key: string, text: string, pct: number): void => {
      $(`g-v-${key}`).textContent = text;
      $(`g-b-${key}`).style.width = `${Math.round(clamp01(pct) * 100)}%`;
    };
    stat('speed', `${s.topSpeed} km/j`, s.topSpeed / 320);
    stat('accel', `${s.accel.toFixed(1)} dtk`, (8 - s.accel) / 5.5);
    stat('power', `${s.power} HP`, s.power / 750);
    stat('handling', `${Math.round(s.handling * 100)}`, s.handling);

    const btn = $<HTMLButtonElement>('g-action');
    if (!this.owned()) {
      if (!carUnlocked(this.save.xp, base.id)) {
        btn.textContent = `LEVEL ${CAR_MIN_LEVEL[base.id] ?? 1} DIPERLUKAN`;
        btn.disabled = true;
      } else {
        btn.textContent = `BELI · $ ${base.price.toLocaleString('id-ID')}`;
        btn.disabled = this.save.money < base.price;
      }
    } else if (this.save.selected === base.id) {
      btn.textContent = 'TERPASANG';
      btn.disabled = true;
    } else {
      btn.textContent = 'PASANG MOBIL';
      btn.disabled = false;
    }

    const cur = this.colorFor(base);
    $('g-upbtn').classList.toggle('hidden', !this.owned());
    $('g-up').classList.toggle('hidden', !this.owned() || !this.upOpen);
    this.refreshUpgrades();
    document.querySelectorAll<HTMLButtonElement>('#g-colors .swatch').forEach((b) => {
      b.classList.toggle('on', Number(b.dataset.color) === cur);
    });
  }

  private refreshUpgrades(): void {
    const lv = levelsOf(this.save, this.spec.id);
    const box = $('g-uplist');
    box.innerHTML = '';
    UPGRADES.forEach((u, i) => {
      const row = document.createElement('div');
      row.className = 'g-uprow';
      const info = document.createElement('div');
      info.innerHTML = `<b>${u.name}</b> <span class="pips">${'●'.repeat(lv[i])}${'○'.repeat(MAX_LEVEL - lv[i])}</span><small>${u.desc}</small>`;
      const btn = document.createElement('button');
      btn.className = 'btn small';
      if (lv[i] >= MAX_LEVEL) {
        btn.textContent = 'MAX';
        btn.disabled = true;
      } else {
        const cost = UPGRADE_COST[lv[i]];
        btn.textContent = `$ ${cost.toLocaleString('id-ID')}`;
        btn.disabled = this.save.money < cost;
        btn.addEventListener('click', () => this.buyUpgrade(i));
      }
      row.append(info, btn);
      box.appendChild(row);
    });
  }

  private buyUpgrade(i: number): void {
    const s = this.spec;
    if (!this.owned()) return;
    const lv = levelsOf(this.save, s.id);
    if (lv[i] >= MAX_LEVEL) return;
    const cost = UPGRADE_COST[lv[i]];
    if (this.save.money < cost) {
      this.message('Uang tidak cukup');
      return;
    }
    this.save.money -= cost;
    lv[i] += 1;
    this.save.upgrades[s.id] = lv;
    this.persist();
    if (this.save.selected === s.id) this.opts.onLoadout(s, this.colorFor(s), lv, false);
    this.message(`${UPGRADES[i].name} naik ke level ${lv[i]}`);
    this.refreshUi();
  }

  private message(text: string): void {
    const m = $('g-msg');
    m.textContent = text;
    window.clearTimeout(this.msgTimer);
    this.msgTimer = window.setTimeout(() => (m.textContent = ''), 2200);
  }

  private buildPaintButtons(): void {
    const box = $('g-colors');
    for (const p of PAINTS) {
      const b = document.createElement('button');
      b.className = 'swatch';
      b.dataset.color = String(p.color);
      b.setAttribute('aria-label', `Cat ${p.name}`);
      b.style.background = `#${p.color.toString(16).padStart(6, '0')}`;
      b.addEventListener('click', () => this.pickColor(p.color));
      box.appendChild(b);
    }
  }

  // ---------- Aksi ----------

  private browse(step: number): void {
    this.index = (this.index + step + CARS.length) % CARS.length;
    this.showCar();
  }

  private pickColor(color: number): void {
    const s = this.spec;
    this.model?.paint.color.setHex(color);
    if (this.owned()) {
      this.save.colors[s.id] = color;
      this.persist();
      if (this.save.selected === s.id) this.opts.onLoadout(s, color, levelsOf(this.save, s.id), false);
    } else {
      this.preview[s.id] = color;
    }
    this.refreshUi();
  }

  private act(): void {
    const s = this.spec;
    if (!this.owned()) {
      if (!carUnlocked(this.save.xp, s.id)) {
        this.message(`Butuh Level ${CAR_MIN_LEVEL[s.id] ?? 1}`);
        return;
      }
      if (this.save.money < s.price) {
        this.message('Uang tidak cukup');
        return;
      }
      this.save.money -= s.price;
      this.save.owned.push(s.id);
      this.save.colors[s.id] = this.colorFor(s);
      delete this.preview[s.id];
      this.save.selected = s.id;
      this.persist();
      this.opts.onLoadout(s, this.colorFor(s), levelsOf(this.save, s.id), true);
      this.message(`${s.name} dibeli dan dipakai`);
    } else if (this.save.selected !== s.id) {
      this.save.selected = s.id;
      this.persist();
      this.opts.onLoadout(s, this.colorFor(s), levelsOf(this.save, s.id), true);
      this.message(`${s.name} dipakai`);
    }
    this.refreshUi();
  }

  private wire(): void {
    $('g-prev').addEventListener('click', () => this.browse(-1));
    $('g-next').addEventListener('click', () => this.browse(1));
    $('g-action').addEventListener('click', () => this.act());
    $('g-upbtn').addEventListener('click', () => {
      this.upOpen = !this.upOpen;
      this.refreshUi();
    });
    $('g-back').addEventListener('click', () => this.opts.onClose());

    const view = $('g-view');
    view.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      this.dragging = true;
      this.lastX = e.clientX;
      view.setPointerCapture(e.pointerId);
    });
    view.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      this.angle += (e.clientX - this.lastX) * 0.012;
      this.lastX = e.clientX;
    });
    const stop = (): void => {
      this.dragging = false;
    };
    view.addEventListener('pointerup', stop);
    view.addEventListener('pointercancel', stop);

    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.code === 'ArrowLeft') this.browse(-1);
      else if (e.code === 'ArrowRight') this.browse(1);
    });
  }
}
