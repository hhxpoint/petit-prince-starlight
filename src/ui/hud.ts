import {
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import { get2D, makeCanvas } from '../core/canvas';
import { clamp } from '../core/math';
import type { Canvas2DLike, GamePlatform } from '../platform/types';

export type HudPhase = 'title' | 'playing' | 'dialogue' | 'ending';
export type HudOverlay = 'help' | 'journal' | 'map' | null;

export interface HudTask {
  id: string;
  label: string;
  detail: string;
  count: number;
  total: number;
  done: boolean;
  optional?: boolean;
  locked?: boolean;
}

export interface HudDialogue {
  speaker: string;
  text: string;
  soft?: boolean;
  index: number;
  total: number;
}

export interface HudMapPlanet {
  id: string;
  name: string;
  title: string;
  epithet: string;
  color: string;
  accent: string;
  current: boolean;
  complete: boolean;
  visited: boolean;
}

export interface HudMapState {
  planets: HudMapPlanet[];
  memories: number;
  fox: number;
}

export interface HudTravelState {
  name: string;
  epithet: string;
  color: string;
  progress: number;
}

export interface HudState {
  phase: HudPhase;
  overlay: HudOverlay;
  hasSave: boolean;
  quality: string;
  sound: boolean;
  touch: boolean;
  clock: string;
  segment: string;
  planetName: string;
  planetSubtitle: string;
  objective: string;
  tasks: HudTask[];
  resourceLabel: string;
  starlight: number;
  maxStarlight: number;
  mapAvailable: boolean;
  map: HudMapState | null;
  travel: HudTravelState | null;
  prompt: { key: string; verb: string; label: string } | null;
  toast: string | null;
  dialogue: HudDialogue | null;
  joystick: { active: boolean; dx: number; dy: number };
  photo: boolean;
  canPostcard: boolean;
  ending: { minutes: number; fox: boolean; percent: number; memories: number; foxCount: number } | null;
}

interface Region {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
}

const FONT_STACK = '"Songti SC","STSong","Noto Serif CJK SC","Source Han Serif SC",SimSun,Georgia,serif';
const SANS_STACK = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif';

const palette = {
  paper: '#f3e8d2',
  paperDim: 'rgba(243,232,210,0.64)',
  paperFaint: 'rgba(243,232,210,0.36)',
  ink: '#18222c',
  inkDeep: '#111923',
  gold: '#e7c88b',
  goldBright: '#f7dfb0',
  rose: '#dfa0a0',
  sage: '#a8b88d',
  night: '#0d1624',
};

const cleanState = (): HudState => ({
  phase: 'title',
  overlay: null,
  hasSave: false,
  quality: '自动',
  sound: true,
  touch: false,
  clock: '16:27',
  segment: '黄昏',
  planetName: 'B-612',
  planetSubtitle: '一朵玫瑰，两座火山',
  objective: '',
  tasks: [],
  resourceLabel: '星光',
  starlight: 0,
  maxStarlight: 4,
  mapAvailable: false,
  map: null,
  travel: null,
  prompt: null,
  toast: null,
  dialogue: null,
  joystick: { active: false, dx: 0, dy: 0 },
  photo: false,
  canPostcard: true,
  ending: null,
});

export class Hud {
  private platform: GamePlatform;
  private canvas: Canvas2DLike;
  private ctx: CanvasRenderingContext2D;
  private texture: CanvasTexture;
  private material: MeshBasicMaterial;
  readonly scene = new Scene();
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 10);
  private width = 1280;
  private height = 720;
  private renderScale = 1;
  private u = 1;
  private mobile = false;
  private regions: Region[] = [];
  private state: HudState = cleanState();
  private dirty = true;
  private hovered: string | null = null;
  private toastTimer: number | null = null;
  private lastDraw = 0;

  constructor(platform: GamePlatform) {
    this.platform = platform;
    this.canvas = platform.makeCanvas(this.width, this.height);
    this.ctx = get2D(this.canvas);
    this.texture = new CanvasTexture(this.canvas as unknown as HTMLCanvasElement);
    this.texture.colorSpace = SRGBColorSpace;
    this.material = new MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.camera.position.z = 1;
    const plane = new Mesh(new PlaneGeometry(2, 2), this.material);
    plane.frustumCulled = false;
    this.scene.add(plane);
    const { width, height } = platform.viewport();
    this.resize(width, height);
  }

  getState(): Readonly<HudState> {
    return this.state;
  }

  resize(width: number, height: number): void {
    this.width = Math.max(320, width);
    this.height = Math.max(240, height);
    this.renderScale = Math.max(
      0.75,
      Math.min(this.platform.pixelRatio, 1.5, 2048 / this.width, 1280 / this.height),
    );
    this.canvas.width = Math.round(this.width * this.renderScale);
    this.canvas.height = Math.round(this.height * this.renderScale);
    this.ctx = get2D(this.canvas);
    this.u = clamp(Math.min(this.width / 1440, this.height / 900), 0.7, 1.32);
    this.mobile = this.width < 760 || this.height < 500 || this.state.touch;
    this.dirty = true;
  }

  setTouch(touch: boolean): void {
    if (this.state.touch === touch) return;
    this.state.touch = touch;
    this.mobile = this.width < 760 || this.height < 500 || touch;
    this.dirty = true;
  }

  update(patch: Partial<HudState>): void {
    const previousToast = this.state.toast;
    let changed = false;
    for (const key of Object.keys(patch) as (keyof HudState)[]) {
      if (this.state[key] !== patch[key]) {
        changed = true;
        break;
      }
    }
    if (!changed) return;
    const previousPhase = this.state.phase;
    this.state = { ...this.state, ...patch };
    if (patch.toast && patch.toast !== previousToast) this.armToast();
    if (previousPhase !== this.state.phase) this.hovered = null;
    this.dirty = true;
  }

  private armToast(): void {
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.state = { ...this.state, toast: null };
      this.dirty = true;
    }, 3600);
  }

  getJoystickCenter(): { x: number; y: number; radius: number } {
    const r = Math.max(46, 54 * this.u);
    return {
      x: Math.max(76, 86 * this.u + Math.max(14, this.width * 0.02)),
      y: this.height - Math.max(70, 82 * this.u),
      radius: r,
    };
  }

  inJoystickZone(x: number, y: number): boolean {
    if (!this.state.touch || this.state.photo || this.state.overlay || this.state.dialogue) return false;
    const c = this.getJoystickCenter();
    return Math.hypot(x - c.x, y - c.y) < c.radius * 1.65;
  }

  setJoystick(active: boolean, dx: number, dy: number): void {
    this.state = { ...this.state, joystick: { active, dx, dy } };
    this.dirty = true;
  }

  hitTest(x: number, y: number): string | null {
    for (let i = this.regions.length - 1; i >= 0; i--) {
      const r = this.regions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.id;
    }
    // dialogue can be advanced by tapping anywhere that is not an explicit button
    if (this.state.phase === 'dialogue' && !this.state.overlay) return 'dialogueNext';
    return null;
  }

  hasRegion(id: string): boolean {
    return this.regions.some((r) => r.id === id);
  }

  setHover(x: number, y: number): void {
    if (this.state.touch) return;
    const hit = this.hitTest(x, y);
    const id = hit && this.regions.some((r) => r.id === hit) ? hit : null;
    if (id !== this.hovered) {
      this.hovered = id;
      this.dirty = true;
    }
  }

  render(renderer: WebGLRenderer, force = false): boolean {
    const now = performance.now();
    let redrawn = false;
    if ((this.dirty || force) && (now - this.lastDraw >= 12 || force)) {
      this.lastDraw = now;
      this.dirty = false;
      this.draw();
      this.texture.needsUpdate = true;
      redrawn = true;
    }
    // The overlay must be composited every frame: the world pass rewrites the
    // colour buffer even when the HUD itself has not changed.
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = true;
    return redrawn;
  }

  dispose(): void {
    this.texture.dispose();
    this.material.dispose();
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
  }

  private draw(): void {
    const ctx = this.ctx;
    this.regions = [];
    ctx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    if (this.state.photo) {
      this.drawPhoto();
      return;
    }
    switch (this.state.phase) {
      case 'title':
        this.drawTitle();
        break;
      case 'playing':
        this.drawPlaying();
        break;
      case 'dialogue':
        this.drawDialogueScene();
        break;
      case 'ending':
        this.drawEnding();
        break;
    }
    if (this.state.toast) this.drawToast(this.state.toast);
    if (this.state.overlay === 'help') this.drawHelp();
    if (this.state.overlay === 'journal') this.drawJournal();
    if (this.state.overlay === 'map') this.drawMap();
    if (this.state.travel) this.drawTravel();
  }

  private font(size: number, weight: number | string = 400, italic = false): string {
    return `${italic ? 'italic ' : ''}${weight} ${Math.round(size)}px ${FONT_STACK}`;
  }

  private sans(size: number, weight: number | string = 400): string {
    return `${weight} ${Math.round(size)}px ${SANS_STACK}`;
  }

  private region(id: string, x: number, y: number, w: number, h: number, radius = 4): void {
    this.regions.push({ id, x, y, w, h, radius });
  }

  private hoveredRegion(id: string): boolean {
    return this.hovered === id;
  }

  private text(
    value: string,
    x: number,
    y: number,
    size: number,
    color = palette.paper,
    align: CanvasTextAlign = 'left',
    weight: number | string = 400,
    italic = false,
  ): void {
    const ctx = this.ctx;
    ctx.font = this.font(size, weight, italic);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  private sansText(
    value: string,
    x: number,
    y: number,
    size: number,
    color = palette.paper,
    align: CanvasTextAlign = 'left',
    weight: number | string = 400,
  ): void {
    const ctx = this.ctx;
    ctx.font = this.sans(size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  private spaced(
    value: string,
    x: number,
    y: number,
    size: number,
    spacing: number,
    color: string,
    align: 'left' | 'center' = 'left',
    weight: number | string = 400,
    family: 'serif' | 'sans' = 'serif',
  ): void {
    const ctx = this.ctx;
    ctx.font = family === 'serif' ? this.font(size, weight) : this.sans(size, weight);
    ctx.fillStyle = color;
    ctx.textBaseline = 'alphabetic';
    const widths = [...value].map((ch) => ctx.measureText(ch).width);
    const total = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, widths.length - 1);
    let cursor = align === 'center' ? x - total / 2 : x;
    ctx.textAlign = 'left';
    [...value].forEach((ch, i) => {
      ctx.fillText(ch, cursor, y);
      cursor += widths[i] + spacing;
    });
  }

  private wrap(value: string, maxWidth: number, size: number, weight: number | string = 400): string[] {
    const ctx = this.ctx;
    ctx.font = this.font(size, weight);
    const lines: string[] = [];
    let line = '';
    for (const char of [...value]) {
      if (char === '\n') {
        lines.push(line);
        line = '';
        continue;
      }
      const test = line + char;
      if (ctx.measureText(test).width > maxWidth && line.length > 0) {
        lines.push(line);
        line = char;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number): void {
    const ctx = this.ctx;
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  private rule(x1: number, y1: number, x2: number, y2: number, color: string, width = 1): void {
    const ctx = this.ctx;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  private diamond(x: number, y: number, r: number, fill: string, stroke = 'transparent'): void {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.72, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r * 0.72, y);
    ctx.closePath();
    if (fill !== 'transparent') {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke !== 'transparent') {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  private button(
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    primary = false,
    small = false,
  ): void {
    const ctx = this.ctx;
    const hover = this.hoveredRegion(id);
    this.roundRect(x, y, w, h, h * 0.22);
    if (primary) {
      ctx.fillStyle = hover ? '#faeed7' : 'rgba(243,232,210,0.93)';
      ctx.fill();
      this.text(label, x + w / 2, y + h / 2 + (small ? 4 : 5), small ? 12 * this.u : 15 * this.u, palette.ink, 'center', 500);
    } else {
      ctx.fillStyle = hover ? 'rgba(243,232,210,0.14)' : 'rgba(20,28,38,0.28)';
      ctx.fill();
      ctx.strokeStyle = hover ? 'rgba(243,232,210,0.66)' : 'rgba(243,232,210,0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();
      this.text(
        label,
        x + w / 2,
        y + h / 2 + (small ? 4 : 5),
        small ? 12 * this.u : 15 * this.u,
        hover ? palette.paper : palette.paperDim,
        'center',
        400,
      );
    }
    this.region(id, x, y, w, h, h * 0.22);
  }

  private iconButton(
    id: string,
    x: number,
    y: number,
    r: number,
    kind: 'sound' | 'help' | 'camera' | 'journal' | 'soundOff' | 'map',
  ): void {
    const ctx = this.ctx;
    const hover = this.hoveredRegion(id);
    ctx.beginPath();
    ctx.arc(x + r, y + r, r, 0, Math.PI * 2);
    ctx.fillStyle = hover ? 'rgba(243,232,210,0.18)' : 'rgba(16,24,34,0.3)';
    ctx.fill();
    ctx.strokeStyle = hover ? 'rgba(243,232,210,0.55)' : 'rgba(243,232,210,0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = hover ? palette.paper : palette.paperDim;
    ctx.fillStyle = hover ? palette.paper : palette.paperDim;
    ctx.lineWidth = 1.4;
    const cx = x + r;
    const cy = y + r;
    if (kind === 'sound' || kind === 'soundOff') {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.42, cy - r * 0.14);
      ctx.lineTo(cx - r * 0.18, cy - r * 0.14);
      ctx.lineTo(cx + r * 0.1, cy - r * 0.4);
      ctx.lineTo(cx + r * 0.1, cy + r * 0.4);
      ctx.lineTo(cx - r * 0.18, cy + r * 0.14);
      ctx.lineTo(cx - r * 0.42, cy + r * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      if (kind === 'sound') {
        ctx.arc(cx + r * 0.08, cy, r * 0.3, -0.8, 0.8);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + r * 0.08, cy, r * 0.5, -0.7, 0.7);
        ctx.stroke();
      } else {
        ctx.moveTo(cx + r * 0.2, cy - r * 0.22);
        ctx.lineTo(cx + r * 0.52, cy + r * 0.22);
        ctx.moveTo(cx + r * 0.52, cy - r * 0.22);
        ctx.lineTo(cx + r * 0.2, cy + r * 0.22);
        ctx.stroke();
      }
    } else if (kind === 'help') {
      this.text('?', cx, cy + r * 0.26, r * 1.1, hover ? palette.paper : palette.paperDim, 'center', 400, true);
    } else if (kind === 'camera') {
      ctx.beginPath();
      this.roundRect(cx - r * 0.46, cy - r * 0.26, r * 0.92, r * 0.6, r * 0.12);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.03, r * 0.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.26, cy - r * 0.26);
      ctx.lineTo(cx - r * 0.16, cy - r * 0.43);
      ctx.lineTo(cx + r * 0.16, cy - r * 0.43);
      ctx.lineTo(cx + r * 0.26, cy - r * 0.26);
      ctx.stroke();
    } else if (kind === 'journal') {
      ctx.beginPath();
      this.roundRect(cx - r * 0.36, cy - r * 0.44, r * 0.72, r * 0.88, r * 0.08);
      ctx.stroke();
      this.rule(cx - r * 0.2, cy - r * 0.18, cx + r * 0.2, cy - r * 0.18, hover ? palette.paper : palette.paperDim, 1);
      this.rule(cx - r * 0.2, cy + r * 0.02, cx + r * 0.2, cy + r * 0.02, hover ? palette.paper : palette.paperDim, 1);
      this.rule(cx - r * 0.2, cy + r * 0.22, cx + r * 0.06, cy + r * 0.22, hover ? palette.paper : palette.paperDim, 1);
    } else if (kind === 'map') {
      // a little constellation
      const dots = [
        [-0.32, 0.18],
        [-0.02, -0.28],
        [0.3, -0.04],
        [0.08, 0.34],
      ] as const;
      ctx.beginPath();
      ctx.moveTo(cx + dots[0][0] * r, cy + dots[0][1] * r);
      ctx.lineTo(cx + dots[1][0] * r, cy + dots[1][1] * r);
      ctx.lineTo(cx + dots[2][0] * r, cy + dots[2][1] * r);
      ctx.moveTo(cx + dots[1][0] * r, cy + dots[1][1] * r);
      ctx.lineTo(cx + dots[3][0] * r, cy + dots[3][1] * r);
      ctx.stroke();
      for (const [dx, dy] of dots) {
        ctx.beginPath();
        ctx.arc(cx + dx * r, cy + dy * r, r * 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    this.region(id, x, y, r * 2, r * 2, r);
  }

  private drawBrand(x: number, y: number, size: number, align: 'left' | 'center' = 'left'): void {
    this.spaced('小王子', x, y, size, size * 0.1, palette.paper, align, 400);
    this.spaced('星 旅', x + (align === 'center' ? 0 : size * 1.85), y - size * 0.05, size * 0.54, size * 0.16, palette.gold, 'left', 400);
  }

  private drawBackgroundVeil(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const g = ctx.createLinearGradient(0, 0, w * 0.84, h);
    g.addColorStop(0, 'rgba(8,14,23,0.72)');
    g.addColorStop(0.36, 'rgba(8,14,23,0.36)');
    g.addColorStop(0.72, 'rgba(8,14,23,0.05)');
    g.addColorStop(1, 'rgba(8,14,23,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const v = ctx.createRadialGradient(w * 0.5, h * 0.42, h * 0.24, w * 0.5, h * 0.5, h * 0.85);
    v.addColorStop(0, 'rgba(5,9,15,0)');
    v.addColorStop(1, 'rgba(5,9,15,0.42)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
    // stars / dust
    for (let i = 0; i < 26; i++) {
      const x = ((i * 283.7) % w) / 1;
      const y = ((i * 491.3) % h) / 1;
      const a = 0.1 + ((i * 37) % 10) / 60;
      ctx.fillStyle = `rgba(247,232,198,${a})`;
      ctx.beginPath();
      ctx.arc(x, y, i % 5 === 0 ? 1.1 : 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawTitle(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const u = this.u;
    const portrait = h > w * 1.05;
    const pad = Math.max(24, 58 * u);
    this.drawBackgroundVeil();

    // top publication mark
    this.spaced('B · 612', pad, 42 * u, 10 * u, 3.2 * u, 'rgba(243,232,210,0.56)', 'left', 400, 'sans');
    this.spaced('A SMALL PLANET FABLE', pad + 74 * u, 42 * u, 8.5 * u, 2.1 * u, 'rgba(243,232,210,0.3)', 'left', 400, 'sans');

    const top = portrait ? h * 0.24 : h * 0.31;
    const left = portrait ? w / 2 : pad;
    const align: 'center' | 'left' = portrait ? 'center' : 'left';

    this.spaced('LE PETIT PRINCE', left, top - 46 * u, 9 * u, 3.4 * u, 'rgba(231,200,139,0.8)', align, 400, 'sans');
    this.text('小王子', left, top + 42 * u, 96 * u, palette.paper, align, 400);
    this.spaced('星 旅', left, top + 94 * u, 25 * u, 9 * u, palette.gold, align, 400);
    this.rule(left - (portrait ? 28 * u : 0), top + 121 * u, left + 72 * u, top + 121 * u, 'rgba(231,200,139,0.55)', 1);

    const copyY = top + (portrait ? 168 : 170) * u;
    this.text('在一颗很小的星球上，', left, copyY, 16 * u, 'rgba(243,232,210,0.78)', align, 400);
    this.text('重新学会告别，也重新学会留下。', left, copyY + 27 * u, 16 * u, 'rgba(243,232,210,0.78)', align, 400);

    const buttonW = this.state.touch ? Math.min(Math.max(250, 224 * u), w - pad * 2) : portrait ? Math.min(340 * u, w - pad * 2) : 224 * u;
    const buttonH = this.state.touch ? Math.max(46, 48 * u) : 48 * u;
    const by = copyY + (portrait ? 72 : 62) * u;
    const bx = portrait ? w / 2 - buttonW / 2 : pad;
    this.button('start', bx, by, buttonW, buttonH, this.state.hasSave ? '重新出发' : '开始旅程', true);
    if (this.state.hasSave) {
      this.button('continue', bx, by + buttonH + 12 * u, buttonW, buttonH, '继续上一次的星光', false);
    }

    // small toggles
    const qLabel = `画质 · ${this.state.quality}`;
    this.text(qLabel, portrait ? w / 2 : pad, by + buttonH + (this.state.hasSave ? 84 : 42) * u, 11.5 * u, 'rgba(243,232,210,0.5)', align);
    this.region('quality', (portrait ? w / 2 : pad) - 10 * u, by + buttonH + (this.state.hasSave ? 64 : 22) * u, 120 * u, 30 * u, 4);
    this.text('声音 · ' + (this.state.sound ? '开' : '关'), (portrait ? w / 2 : pad) + (portrait ? 104 : 104) * u, by + buttonH + (this.state.hasSave ? 84 : 42) * u, 11.5 * u, 'rgba(243,232,210,0.5)', align);
    this.region('sound', (portrait ? w / 2 : pad) + (portrait ? 82 : 82) * u, by + buttonH + (this.state.hasSave ? 64 : 22) * u, 100 * u, 30 * u, 4);

    // bottom credits
    this.text('一部原创的星球漫游 · 献给所有仍然愿意等待的人', pad, h - 32 * u, 10 * u, 'rgba(243,232,210,0.35)');
    this.text(this.state.touch ? '轻触开始 · 拖动环顾 · 轻触照料' : 'WASD / 方向键  ·  拖动画面环顾  ·  E 照料', w - pad, h - 32 * u, 10 * u, 'rgba(243,232,210,0.35)', 'right');

    // decorative orbit lines
    ctx.save();
    ctx.strokeStyle = 'rgba(243,232,210,0.1)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(w * 0.77, h * 0.44, Math.min(w, h) * 0.38, 0.16, Math.PI * 1.12);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w * 0.77, h * 0.44, Math.min(w, h) * 0.44, 0.34, Math.PI * 0.82);
    ctx.stroke();
    ctx.restore();
    this.diamond(w * 0.77 + Math.min(w, h) * 0.36, h * 0.44 - Math.min(w, h) * 0.1, 2.2 * u, palette.gold);
  }

  private drawTimeAndBrand(): void {
    const ctx = this.ctx;
    const u = this.u;
    const x = Math.max(22, 34 * u);
    const y = 34 * u;
    this.spaced('小王子', x, y, 23 * u, 2.4 * u, palette.paper, 'left', 500);
    this.spaced('星 旅', x + 89 * u, y - 2 * u, 12 * u, 2.5 * u, palette.gold, 'left', 400);
    this.rule(x, y + 12 * u, x + 154 * u, y + 12 * u, 'rgba(243,232,210,0.24)');
    this.sansText(`${this.state.planetName}  ·  ${this.state.segment} ${this.state.clock}`, x, y + 34 * u, 12 * u, 'rgba(243,232,210,0.68)');
    if (!this.state.touch) this.sansText(this.state.planetSubtitle, x, y + 51 * u, 10 * u, 'rgba(243,232,210,0.42)');
    void ctx;
  }

  private drawPlaying(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const u = this.u;
    const pad = Math.max(20, 34 * u);
    const top = ctx.createLinearGradient(0, 0, 0, 156 * u);
    top.addColorStop(0, 'rgba(6,12,20,0.56)');
    top.addColorStop(0.62, 'rgba(6,12,20,0.16)');
    top.addColorStop(1, 'rgba(6,12,20,0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, w, 156 * u);
    const bottom = ctx.createLinearGradient(0, h - 170 * u, 0, h);
    bottom.addColorStop(0, 'rgba(6,12,20,0)');
    bottom.addColorStop(1, 'rgba(6,12,20,0.46)');
    ctx.fillStyle = bottom;
    ctx.fillRect(0, h - 170 * u, w, 170 * u);
    this.drawTimeAndBrand();

    if (this.state.touch) {
      // On phones keep a compact three-button cluster; sound and journal live on
      // the title / in the objective card so they never collide with the brand.
      const r = Math.max(15, 15 * u);
      const gap = r * 2 + 6 * u;
      let ix = w - pad - r * 2;
      this.iconButton('camera', ix, 24 * u, r, 'camera');
      if (this.state.mapAvailable) {
        ix -= gap;
        this.iconButton('map', ix, 24 * u, r, 'map');
      }
      ix -= gap;
      this.iconButton('help', ix, 24 * u, r, 'help');
    } else {
      const iconR = 17 * u;
      let ix = w - pad - iconR * 2;
      this.iconButton('camera', ix, 25 * u, iconR, 'camera');
      if (this.state.mapAvailable) {
        ix -= iconR * 2 + 8 * u;
        this.iconButton('map', ix, 25 * u, iconR, 'map');
      }
      ix -= iconR * 2 + 8 * u;
      this.iconButton('help', ix, 25 * u, iconR, 'help');
      ix -= iconR * 2 + 8 * u;
      this.iconButton(this.state.sound ? 'sound' : 'soundOff', ix, 25 * u, iconR, this.state.sound ? 'sound' : 'soundOff');
      if (w < 1000) {
        ix -= iconR * 2 + 8 * u;
        this.iconButton('journal', ix, 25 * u, iconR, 'journal');
      }
    }

    if (this.state.touch) {
      this.drawTouchHud();
    } else {
      this.drawObjectiveCard(w - pad - 286 * u, 92 * u);
      this.drawStarlight(pad, h - 54 * u);
    }

    if (this.state.prompt) {
      this.drawPrompt(this.state.prompt);
    }

    if (!this.state.touch) {
      this.sansText('WASD 行走  ·  Space 跳  ·  E 照料  ·  P 留影', pad, h - 28 * u, 10.5 * u, 'rgba(243,232,210,0.42)');
    }

    if (this.state.joystick.active || this.state.touch) this.drawJoystick();
  }

  private drawObjectiveCard(x: number, y: number): void {
    const ctx = this.ctx;
    const u = this.u;
    const w = 306 * u;
    const taskCount = Math.min(4, this.state.tasks.filter((t) => !t.optional).length);
    const h = (74 + taskCount * 42) * u;
    this.roundRect(x, y, w, h, 6 * u);
    ctx.fillStyle = 'rgba(244,235,216,0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,34,44,0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();
    this.sansText('TODAY  ·  今天的心愿', x + 20 * u, y + 29 * u, 10.5 * u, 'rgba(79,89,68,0.86)', 'left', 500);
    this.rule(x + 20 * u, y + 40 * u, x + w - 20 * u, y + 40 * u, 'rgba(24,34,44,0.14)');
    let ty = y + 65 * u;
    for (const task of this.state.tasks.filter((t) => !t.optional)) {
      const color = task.done ? 'rgba(24,34,44,0.35)' : 'rgba(24,34,44,0.82)';
      ctx.strokeStyle = task.done ? 'rgba(86,112,72,0.8)' : 'rgba(24,34,44,0.32)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x + 25 * u, ty - 5 * u, 6 * u, 0, Math.PI * 2);
      ctx.stroke();
      if (task.done) {
        ctx.fillStyle = 'rgba(86,112,72,0.82)';
        ctx.beginPath();
        ctx.arc(x + 25 * u, ty - 5 * u, 3 * u, 0, Math.PI * 2);
        ctx.fill();
      }
      this.text(task.label, x + 42 * u, ty, 14 * u, color, 'left', 400);
      const progress = `${Math.min(task.count, task.total)}/${task.total}`;
      this.sansText(progress, x + w - 22 * u, ty, 10.5 * u, task.done ? 'rgba(86,112,72,0.85)' : 'rgba(24,34,44,0.38)', 'right');
      ty += 42 * u;
    }
    this.diamond(x + w - 20 * u, y + 25 * u, 3.5 * u, 'rgba(154,121,65,0.9)');
  }

  private drawStarlight(x: number, y: number): void {
    const ctx = this.ctx;
    const u = this.u;
    this.roundRect(x - 12 * u, y - 38 * u, 210 * u, 46 * u, 5 * u);
    ctx.fillStyle = 'rgba(9,16,24,0.36)';
    ctx.fill();
    this.sansText(this.state.resourceLabel, x, y - 18 * u, 10.5 * u, 'rgba(243,232,210,0.66)', 'left', 500);
    for (let i = 0; i < this.state.maxStarlight; i++) {
      const filled = i < this.state.starlight;
      this.diamond(x + 35 * u + i * 22 * u, y - 22 * u, 5.2 * u, filled ? palette.gold : 'transparent', filled ? 'transparent' : 'rgba(243,232,210,0.28)');
      if (filled) {
        const ctx = this.ctx;
        ctx.save();
        ctx.shadowColor = 'rgba(231,200,139,0.6)';
        ctx.shadowBlur = 10 * u;
        this.diamond(x + 35 * u + i * 22 * u, y - 22 * u, 2.2 * u, palette.goldBright);
        ctx.restore();
      }
    }
    this.sansText(`${this.state.starlight} / ${this.state.maxStarlight}`, x + 35 * u + this.state.maxStarlight * 22 * u + 4 * u, y - 18 * u, 10.5 * u, 'rgba(243,232,210,0.52)');
  }

  private drawPrompt(prompt: { key: string; verb: string; label: string }): void {
    const ctx = this.ctx;
    const u = this.u;
    const w = this.width;
    const h = this.height;
    const y = h - (this.state.touch ? 82 : 118) * u;
    const label = `${prompt.verb} · ${prompt.label}`;
    ctx.font = this.font(14 * u, 400);
    const textW = ctx.measureText(label).width;
    const keyW = this.state.touch ? Math.max(36, 34 * u) : 27 * u;
    const boxW = keyW + textW + (this.state.touch ? 58 : 46) * u;
    const x = w / 2 - boxW / 2;
    this.roundRect(x, y, boxW, 43 * u, 21.5 * u);
    ctx.fillStyle = 'rgba(12,19,28,0.66)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(243,232,210,0.24)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 20 * u, y + 21.5 * u, 11.5 * u, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(243,232,210,0.94)';
    ctx.fill();
    this.sansText(this.state.touch ? '✦' : prompt.key, x + 20 * u, y + 25.5 * u, this.state.touch ? 11 * u : 10 * u, palette.ink, 'center', 600);
    this.text(label, x + 37 * u, y + 26 * u, 14 * u, 'rgba(243,232,210,0.94)');
    this.region('interact', x, y - 10 * u, boxW, (this.state.touch ? 64 : 54) * u, 22 * u);
  }

  private drawTouchHud(): void {
    const ctx = this.ctx;
    const u = this.u;
    const w = this.width;
    const h = this.height;
    const x = Math.max(16, 22 * u);
    const cardW = Math.min(w - x * 2, Math.max(270, 342 * u));
    const cardY = Math.max(64, 92 * u);
    const cardH = Math.max(82, 96 * u);
    this.roundRect(x, cardY, cardW, cardH, 6 * u);
    ctx.fillStyle = 'rgba(9,17,26,0.46)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(243,232,210,0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();
    this.sansText('今天的心愿', x + 14 * u, cardY + 20 * u, Math.max(9.5, 9.5 * u), 'rgba(231,200,139,0.9)', 'left', 500);
    const objectiveLines = this.wrap(this.state.objective, cardW - 28 * u, Math.max(12, 12.5 * u));
    let oy = cardY + 39 * u;
    for (const line of objectiveLines.slice(0, 2)) {
      this.text(line, x + 14 * u, oy, Math.max(12, 12.5 * u), 'rgba(243,232,210,0.92)');
      oy += 17 * u;
    }
    const starY = cardY + cardH - 17 * u;
    this.sansText(this.state.resourceLabel, x + 14 * u, starY, Math.max(8.5, 9 * u), 'rgba(243,232,210,0.58)', 'left', 500);
    for (let i = 0; i < this.state.maxStarlight; i++) {
      const filled = i < this.state.starlight;
      this.diamond(x + 50 * u + i * 19 * u, starY - 4 * u, 4.6 * u, filled ? palette.gold : 'transparent', filled ? 'transparent' : 'rgba(243,232,210,0.34)');
    }
    this.sansText(`${this.state.starlight} / ${this.state.maxStarlight}`, x + 50 * u + this.state.maxStarlight * 19 * u + 4 * u, starY, Math.max(8.5, 9 * u), 'rgba(243,232,210,0.52)');

    const r = Math.max(27, 28 * u);
    const cx = w - Math.max(54, 56 * u);
    const cy = h - Math.max(78, 92 * u);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15,23,32,0.5)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(243,232,210,0.35)';
    ctx.stroke();
    this.text('跳', cx, cy + 6 * u, Math.max(13, 13 * u), palette.paper, 'center', 400);
    this.region('jump', cx - r, cy - r, r * 2, r * 2, r);
  }

  private drawJoystick(): void {
    const ctx = this.ctx;
    const u = this.u;
    const c = this.getJoystickCenter();
    const active = this.state.joystick.active;
    ctx.save();
    ctx.globalAlpha = active ? 1 : 0.82;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.radius + 5 * u, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(7,13,21,0.48)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(11,18,27,0.42)';
    ctx.fill();
    ctx.strokeStyle = active ? 'rgba(243,232,210,0.82)' : 'rgba(243,232,210,0.55)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.radius * 0.36, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(243,232,210,0.24)';
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(c.x + Math.cos(a) * c.radius * 0.74, c.y + Math.sin(a) * c.radius * 0.74);
      ctx.lineTo(c.x + Math.cos(a) * c.radius * 0.86, c.y + Math.sin(a) * c.radius * 0.86);
      ctx.strokeStyle = 'rgba(243,232,210,0.42)';
      ctx.stroke();
    }
    const kx = c.x + this.state.joystick.dx * c.radius * 0.62;
    const ky = c.y + this.state.joystick.dy * c.radius * 0.62;
    ctx.beginPath();
    ctx.arc(kx, ky, c.radius * 0.33, 0, Math.PI * 2);
    ctx.fillStyle = active ? 'rgba(243,232,210,0.88)' : 'rgba(243,232,210,0.62)';
    ctx.fill();
    ctx.restore();
    this.sansText('行走', c.x, c.y + c.radius + 17 * u, 9 * u, 'rgba(243,232,210,0.58)', 'center');
  }

  private drawDialogueScene(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const u = this.u;
    this.drawPlaying();
    // dim the lower part for the letter panel
    const g = ctx.createLinearGradient(0, h * 0.46, 0, h);
    g.addColorStop(0, 'rgba(5,9,15,0)');
    g.addColorStop(0.55, 'rgba(5,9,15,0.56)');
    g.addColorStop(1, 'rgba(5,9,15,0.84)');
    ctx.fillStyle = g;
    ctx.fillRect(0, h * 0.42, w, h * 0.58);

    const dialogue = this.state.dialogue;
    if (!dialogue) return;
    const pad = Math.max(24, 74 * u);
    const panelW = Math.min(w - pad * 2, 1010 * u);
    const x = (w - panelW) / 2;
    const baseY = h - 54 * u;
    const quoteSize = Math.min(22 * u, 34);
    const lines = this.wrap(dialogue.text, panelW - 64 * u, quoteSize, 400);
    const panelH = 102 * u + Math.max(1, lines.length) * 34 * u;
    const y = baseY - panelH;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.3)';
    ctx.shadowBlur = 32 * u;
    this.roundRect(x, y, panelW, panelH, 10 * u);
    ctx.fillStyle = 'rgba(243,232,210,0.93)';
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(24,34,44,0.12)';
    ctx.lineWidth = 1;
    this.roundRect(x, y, panelW, panelH, 10 * u);
    ctx.stroke();

    // speaker tab
    ctx.font = this.font(12.5 * u, 500);
    const tabW = Math.max(74 * u, ctx.measureText(dialogue.speaker).width + 34 * u);
    this.roundRect(x + 30 * u, y - 19 * u, tabW, 30 * u, 4 * u);
    ctx.fillStyle = palette.ink;
    ctx.fill();
    this.text(dialogue.speaker, x + 30 * u + tabW / 2, y + 1.5 * u, 12.5 * u, palette.goldBright, 'center', 500);
    this.sansText(`${String(dialogue.index + 1).padStart(2, '0')} / ${String(dialogue.total).padStart(2, '0')}`, x + panelW - 32 * u, y + 26 * u, 9 * u, 'rgba(24,34,44,0.4)', 'right', 500);

    let ty = y + 72 * u;
    for (const line of lines) {
      this.text(line, x + 32 * u, ty, quoteSize, dialogue.soft ? 'rgba(24,34,44,0.72)' : palette.ink, 'left', 400, dialogue.soft);
      ty += 34 * u;
    }

    this.rule(x + 32 * u, y + panelH - 36 * u, x + panelW - 142 * u, y + panelH - 36 * u, 'rgba(24,34,44,0.14)');
    this.sansText('轻触空白处继续', x + panelW - 32 * u, y + panelH - 28 * u, 9 * u, 'rgba(24,34,44,0.42)', 'right');
    this.button('dialogueNext', x + panelW - 126 * u, y + panelH - 58 * u, 94 * u, 32 * u, '继续', false, true);
    // re-register a dark-text variant visually? The button helper uses light text; overlay a warm fill for this context.
    ctx.beginPath();
    this.roundRect(x + panelW - 126 * u, y + panelH - 58 * u, 94 * u, 32 * u, 8 * u);
    ctx.fillStyle = 'rgba(24,34,44,0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,34,44,0.22)';
    ctx.stroke();
    this.sansText('继续  →', x + panelW - 79 * u, y + panelH - 37 * u, 10 * u, palette.ink, 'center', 500);

    // bottom micro prompt
    this.sansText('SPACE  继续', w - 32 * u, h - 20 * u, 8 * u, 'rgba(243,232,210,0.3)', 'right');
    void ctx;
  }

  private drawToast(toast: string): void {
    const ctx = this.ctx;
    const u = this.u;
    const w = this.width;
    ctx.font = this.font(12.5 * u, 400);
    const textW = ctx.measureText(toast).width;
    const boxW = Math.min(w - 64, textW + 54 * u);
    const x = w / 2 - boxW / 2;
    const y = 92 * u;
    this.roundRect(x, y, boxW, 36 * u, 18 * u);
    ctx.fillStyle = 'rgba(20,29,38,0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(231,200,139,0.24)';
    ctx.stroke();
    this.diamond(x + 21 * u, y + 18 * u, 3.4 * u, palette.gold);
    this.text(toast, x + 33 * u, y + 23 * u, 12 * u, 'rgba(243,232,210,0.9)');
  }

  private drawHelp(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const u = this.u;
    ctx.fillStyle = 'rgba(5,9,15,0.68)';
    ctx.fillRect(0, 0, w, h);
    const panelW = Math.min(560 * u, w - 40);
    const panelH = Math.min(480 * u, h - 40);
    const x = (w - panelW) / 2;
    const y = (h - panelH) / 2;
    this.roundRect(x, y, panelW, panelH, 10 * u);
    ctx.fillStyle = 'rgba(17,25,35,0.95)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(243,232,210,0.16)';
    ctx.stroke();
    this.spaced('HOW TO WANDER', x + 36 * u, y + 46 * u, 8.5 * u, 2.4 * u, 'rgba(231,200,139,0.7)', 'left', 400, 'sans');
    this.text('在星球上', x + 36 * u, y + 84 * u, 25 * u, palette.paper, 'left', 400);
    this.rule(x + 36 * u, y + 98 * u, x + panelW - 36 * u, y + 98 * u, 'rgba(243,232,210,0.14)');

    const rows: [string, string][] = this.state.touch
      ? [
          ['左下摇杆', '沿着星球的弧面行走'],
          ['拖动画面', '环顾四周，寻找地标'],
          ['右下 跳', '轻轻跳一下'],
          ['底部提示', '轻触，照料玫瑰、火山与麦田'],
          ['右上星图', '启程去别的星球'],
          ['右上相机', '收起界面，留一张明信片'],
          ['右上 ?', '再次打开这张说明'],
        ]
      : [
          ['WASD / 方向键', '沿着星球的弧面行走'],
          ['拖动画面 / 滚轮', '环顾四周，拉近或推远'],
          ['空格键', '轻轻跳一下'],
          ['E 键 / 轻触互动', '照料玫瑰、火山与麦田'],
          ['M 键 / 右上星图', '打开星图，启程去别的星球'],
          ['P 键', '收起界面，留一张明信片'],
          ['Esc', '暂停 / 回到标题'],
        ];
    let ry = y + 132 * u;
    for (const [key, label] of rows) {
      this.sansText(key, x + 36 * u, ry, 10.5 * u, 'rgba(231,200,139,0.8)', 'left', 500);
      this.text(label, x + 184 * u, ry, 12 * u, 'rgba(243,232,210,0.72)');
      ry += 38 * u;
    }
    this.text('没有失败。这是一颗很小的星球，所有路都会绕回来。', x + 36 * u, y + panelH - 70 * u, 11 * u, 'rgba(243,232,210,0.38)', 'left', 400);
    this.button('closeOverlay', x + panelW - 126 * u, y + panelH - 58 * u, 90 * u, 34 * u, '回到星球', false, true);
    this.button('quality', x + 36 * u, y + panelH - 58 * u, 138 * u, 34 * u, `画质 · ${this.state.quality}`, false, true);
    this.region('helpCloseX', x + panelW - 58 * u, y + 18 * u, 40 * u, 40 * u, 20);
    this.sansText('×', x + panelW - 38 * u, y + 45 * u, 20 * u, 'rgba(243,232,210,0.5)', 'center', 300);
  }

  private drawJournal(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const u = this.u;
    ctx.fillStyle = 'rgba(5,9,15,0.66)';
    ctx.fillRect(0, 0, w, h);
    const panelW = Math.min(600 * u, w - 40);
    const panelH = Math.min(560 * u, h - 40);
    const x = (w - panelW) / 2;
    const y = (h - panelH) / 2;
    this.roundRect(x, y, panelW, panelH, 10 * u);
    ctx.fillStyle = 'rgba(243,232,210,0.95)';
    ctx.fill();
    this.spaced('THE LITTLE BOOK', x + 38 * u, y + 48 * u, 8.5 * u, 2.4 * u, 'rgba(24,34,44,0.4)', 'left', 400, 'sans');
    this.text('今天的心愿', x + 38 * u, y + 88 * u, 27 * u, palette.ink, 'left', 400);
    this.rule(x + 38 * u, y + 103 * u, x + panelW - 38 * u, y + 103 * u, 'rgba(24,34,44,0.18)');
    let ry = y + 140 * u;
    for (const task of this.state.tasks) {
      this.text(task.label, x + 38 * u, ry, 14 * u, task.done ? 'rgba(24,34,44,0.4)' : palette.ink);
      this.sansText(
        task.optional ? 'optional' : `${Math.min(task.count, task.total)} / ${task.total}`,
        x + panelW - 38 * u,
        ry,
        9.5 * u,
        'rgba(24,34,44,0.4)',
        'right',
      );
      this.text(task.detail, x + 38 * u, ry + 20 * u, 10.5 * u, 'rgba(24,34,44,0.48)', 'left', 400, true);
      this.rule(x + 38 * u, ry + 34 * u, x + panelW - 38 * u, ry + 34 * u, 'rgba(24,34,44,0.1)');
      ry += 69 * u;
    }
    this.sansText('SPACE / 点击空白处  ·  回到星球', x + panelW / 2, y + panelH - 34 * u, 9 * u, 'rgba(24,34,44,0.38)', 'center');
    this.region('closeOverlay', x, y + panelH - 64 * u, panelW, 64 * u, 0);
  }

  private drawPhoto(): void {
    const u = this.u;
    this.sansText('留影模式', 28 * u, 40 * u, 10 * u, 'rgba(243,232,210,0.5)', 'left', 500);
    this.text(this.state.touch ? '拖动环顾 · 轻触左上角返回' : '拖动环顾 · 滚轮远近 · P 返回', 28 * u, 58 * u, 10 * u, 'rgba(243,232,210,0.32)');
    this.region('photoExit', 0, 0, 220 * u, 88 * u, 0);
  }

  private drawMap(): void {
    if (this.mobile) {
      this.drawMapMobile();
      return;
    }
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const u = this.u;
    const map = this.state.map;
    ctx.fillStyle = '#08111c';
    ctx.fillRect(0, 0, w, h);
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.44, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
    bg.addColorStop(0, '#152b3e');
    bg.addColorStop(0.55, '#0b1826');
    bg.addColorStop(1, '#050a11');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // star field, deterministic so it doesn't shimmer between redraws
    for (let i = 0; i < 120; i++) {
      const sx = ((i * 73.17 + 19) % 100) / 100 * w;
      const sy = ((i * 37.31 + 11) % 100) / 100 * h;
      const a = 0.12 + ((i * 13) % 7) * 0.035;
      ctx.fillStyle = `rgba(243,232,210,${a.toFixed(3)})`;
      ctx.fillRect(sx, sy, (i % 5 === 0 ? 2 : 1) * u, (i % 5 === 0 ? 2 : 1) * u);
    }

    const panelW = Math.min(980 * u, w - 40);
    const panelH = Math.min(610 * u, h - 36);
    const px = (w - panelW) / 2;
    const py = (h - panelH) / 2;

    this.spaced('LA CARTE DES ÉTOILES', px + 26 * u, py + 42 * u, 8.5 * u, 2.7 * u, 'rgba(231,200,139,0.7)', 'left', 400, 'sans');
    this.text('星 图', px + 24 * u, py + 86 * u, 34 * u, palette.paper, 'left', 400);
    this.rule(px + 26 * u, py + 102 * u, px + panelW - 26 * u, py + 102 * u, 'rgba(243,232,210,0.14)');

    this.sansText(`星忆  ${map?.memories ?? 0} / 3`, px + panelW - 26 * u, py + 46 * u, 11 * u, 'rgba(231,200,139,0.86)', 'right', 500);
    this.sansText(`狐狸记得  ${map?.fox ?? 0} 段`, px + panelW - 26 * u, py + 68 * u, 9.5 * u, 'rgba(243,232,210,0.46)', 'right');
    this.sansText('选择一颗星球，沿着候鸟的路线启程。', px + 26 * u, py + 126 * u, 10.5 * u, 'rgba(243,232,210,0.48)');

    const positions: Record<string, [number, number]> = {
      lamplighter: [0.24, 0.31],
      merchant: [0.77, 0.31],
      king: [0.72, 0.69],
      b612: [0.26, 0.72],
    };
    const nodes = map?.planets ?? [];
    const nodeR = Math.min(54 * u, panelW * 0.058);
    const nodePoint = (id: string): [number, number] => {
      const [nx, ny] = positions[id] ?? [0.5, 0.5];
      return [px + panelW * nx, py + panelH * ny];
    };

    // constellation route
    ctx.strokeStyle = 'rgba(243,232,210,0.12)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3 * u, 7 * u]);
    const route = ['b612', 'lamplighter', 'merchant', 'king', 'b612'];
    ctx.beginPath();
    route.forEach((id, index) => {
      const [nx, ny] = nodePoint(id);
      if (index === 0) ctx.moveTo(nx, ny);
      else ctx.lineTo(nx, ny);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    for (const planet of nodes) {
      const [nx, ny] = nodePoint(planet.id);
      const active = planet.current;
      const dim = !planet.visited && !active;
      const r = nodeR * (active ? 1.08 : 0.9);

      // soft halo
      const halo = ctx.createRadialGradient(nx, ny, r * 0.5, nx, ny, r * 1.65);
      halo.addColorStop(0, this.hexAlpha(planet.color, active ? 0.28 : 0.12));
      halo.addColorStop(1, this.hexAlpha(planet.color, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(nx, ny, r * 1.65, 0, Math.PI * 2);
      ctx.fill();

      // planet body
      const sphere = ctx.createRadialGradient(nx - r * 0.35, ny - r * 0.4, r * 0.08, nx, ny, r);
      sphere.addColorStop(0, this.hexMix(planet.color, '#ffffff', 0.35));
      sphere.addColorStop(0.55, planet.color);
      sphere.addColorStop(1, this.hexMix(planet.color, '#05090f', 0.58));
      ctx.fillStyle = sphere;
      ctx.beginPath();
      ctx.arc(nx, ny, r, 0, Math.PI * 2);
      ctx.fill();

      // meridian and ring
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(nx, ny, r * 0.55, r, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (planet.id === 'merchant') {
        ctx.strokeStyle = this.hexAlpha(planet.accent, 0.62);
        ctx.beginPath();
        ctx.ellipse(nx, ny + r * 0.1, r * 1.45, r * 0.34, -0.22, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (planet.id === 'lamplighter') {
        ctx.fillStyle = this.hexAlpha(planet.accent, 0.86);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + 0.4;
          ctx.beginPath();
          ctx.arc(nx + Math.cos(a) * r * 0.68, ny + Math.sin(a) * r * 0.68, 1.5 * u, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (planet.id === 'king') {
        ctx.fillStyle = this.hexAlpha(planet.accent, 0.65);
        ctx.fillRect(nx - r * 0.18, ny - r * 0.1, r * 0.36, r * 0.2);
      }

      ctx.strokeStyle = active
        ? 'rgba(247,223,176,0.92)'
        : planet.complete
          ? 'rgba(231,200,139,0.5)'
          : 'rgba(243,232,210,0.22)';
      ctx.lineWidth = active ? 2 * u : 1;
      ctx.beginPath();
      ctx.arc(nx, ny, r + 6 * u, 0, Math.PI * 2);
      ctx.stroke();
      if (active) {
        ctx.setLineDash([2 * u, 5 * u]);
        ctx.beginPath();
        ctx.arc(nx, ny, r + 13 * u, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (dim) {
        ctx.fillStyle = 'rgba(5,9,15,0.4)';
        ctx.beginPath();
        ctx.arc(nx, ny, r + 6 * u, 0, Math.PI * 2);
        ctx.fill();
      }

      this.text(planet.name, nx, ny + r + 30 * u, 19 * u, active ? palette.goldBright : 'rgba(243,232,210,0.9)', 'center', 400);
      this.sansText(planet.epithet, nx, ny + r + 49 * u, 9 * u, 'rgba(243,232,210,0.42)', 'center');
      if (active) {
        this.sansText('你在这里', nx, ny + r + 68 * u, 8.5 * u, 'rgba(231,200,139,0.8)', 'center', 500);
      } else if (planet.complete) {
        const completeLabel = planet.id === 'b612' ? '四束星光已点亮' : '✓ 星忆已拾起';
        this.sansText(completeLabel, nx, ny + r + 68 * u, 8.5 * u, 'rgba(231,200,139,0.72)', 'center', 500);
      } else if (planet.visited) {
        this.sansText('曾到访', nx, ny + r + 68 * u, 8.5 * u, 'rgba(243,232,210,0.4)', 'center');
      } else {
        this.sansText('尚未抵达', nx, ny + r + 68 * u, 8.5 * u, 'rgba(243,232,210,0.3)', 'center');
      }

      this.region(`travel:${planet.id}`, nx - r - 45 * u, ny - r - 20 * u, r * 2 + 90 * u, r * 2 + 110 * u, r);
    }

    this.rule(px + 26 * u, py + panelH - 38 * u, px + panelW - 26 * u, py + panelH - 38 * u, 'rgba(243,232,210,0.1)');
    this.sansText('点击星球启程  ·  ESC / M 关闭', px + 26 * u, py + panelH - 16 * u, 9 * u, 'rgba(243,232,210,0.36)');
    this.text('×', px + panelW - 38 * u, py + 48 * u, 22 * u, 'rgba(243,232,210,0.55)', 'center', 300);
    this.region('closeOverlay', px + panelW - 60 * u, py + 22 * u, 44 * u, 44 * u, 22);
  }

  private drawMapMobile(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const u = this.u;
    const map = this.state.map;
    ctx.fillStyle = '#08111c';
    ctx.fillRect(0, 0, w, h);
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.25, 0, w * 0.5, h * 0.5, Math.max(w, h));
    bg.addColorStop(0, '#173049');
    bg.addColorStop(1, '#050a11');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const sx = ((i * 73.17 + 19) % 100) / 100 * w;
      const sy = ((i * 37.31 + 11) % 100) / 100 * h;
      ctx.fillStyle = `rgba(243,232,210,${(0.1 + (i % 6) * 0.04).toFixed(3)})`;
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }

    const pad = 18;
    this.spaced('LA CARTE DES ÉTOILES', pad, 46 * u, 7 * u, 2 * u, 'rgba(231,200,139,0.7)', 'left', 400, 'sans');
    this.text('星 图', pad, 84 * u, 29 * u, palette.paper, 'left', 400);
    this.sansText(`星忆 ${map?.memories ?? 0} / 3`, w - pad, 58 * u, 9 * u, 'rgba(231,200,139,0.82)', 'right', 500);
    this.sansText(`狐狸 ${map?.fox ?? 0} 段`, w - pad, 76 * u, 8.5 * u, 'rgba(243,232,210,0.42)', 'right');
    this.rule(pad, 100 * u, w - pad, 100 * u, 'rgba(243,232,210,0.12)');
    this.sansText('选择一颗星球，启程。', pad, 124 * u, 9 * u, 'rgba(243,232,210,0.44)');

    const rowH = Math.min(82 * u, (h - 190 * u) / 4 - 8);
    let y = 142 * u;
    for (const planet of map?.planets ?? []) {
      const x = pad;
      const rw = w - pad * 2;
      const active = planet.current;
      this.roundRect(x, y, rw, rowH, 7 * u);
      ctx.fillStyle = active ? 'rgba(231,200,139,0.1)' : 'rgba(255,255,255,0.035)';
      ctx.fill();
      ctx.strokeStyle = active ? 'rgba(231,200,139,0.55)' : 'rgba(243,232,210,0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const cx = x + 34 * u;
      const cy = y + rowH / 2;
      const r = Math.min(22 * u, rowH * 0.3);
      const sphere = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.08, cx, cy, r);
      sphere.addColorStop(0, this.hexMix(planet.color, '#ffffff', 0.34));
      sphere.addColorStop(0.6, planet.color);
      sphere.addColorStop(1, this.hexMix(planet.color, '#05090f', 0.55));
      ctx.fillStyle = sphere;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      if (active) {
        ctx.strokeStyle = palette.gold;
        ctx.beginPath();
        ctx.arc(cx, cy, r + 4 * u, 0, Math.PI * 2);
        ctx.stroke();
      }

      this.text(planet.name, x + 64 * u, y + 28 * u, 17 * u, active ? palette.goldBright : palette.paper, 'left', 400);
      this.sansText(planet.epithet, x + 64 * u, y + 44 * u, 8.5 * u, 'rgba(243,232,210,0.44)');
      const status = active
        ? '你在这里'
        : planet.complete
          ? planet.id === 'b612'
            ? '四束星光已点亮'
            : '✓ 星忆已拾起'
          : planet.visited
            ? '曾到访'
            : '尚未抵达';
      this.sansText(status, x + 64 * u, y + 61 * u, 8.5 * u, active ? 'rgba(231,200,139,0.9)' : 'rgba(243,232,210,0.38)');
      this.sansText('›', x + rw - 18 * u, y + rowH / 2 + 5 * u, 18 * u, 'rgba(243,232,210,0.32)', 'right');
      this.region(`travel:${planet.id}`, x, y, rw, rowH, 7 * u);
      y += rowH + 8 * u;
    }

    this.sansText('点击星球启程  ·  右上 × 关闭', pad, h - 24 * u, 8.5 * u, 'rgba(243,232,210,0.34)');
    this.text('×', w - pad, 40 * u, 20 * u, 'rgba(243,232,210,0.55)', 'right', 300);
    this.region('closeOverlay', w - pad - 24 * u, 18 * u, 40 * u, 40 * u, 20);
  }

  private drawTravel(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const u = this.u;
    const travel = this.state.travel;
    if (!travel) return;
    const p = clamp(travel.progress, 0, 1);
    ctx.fillStyle = `rgba(4,8,14,${(0.72 + p * 0.28).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h * 0.46;
    for (let i = 0; i < 34; i++) {
      const seed = (i * 47.13 + 13) % 100;
      const angle = (seed / 100) * Math.PI * 2;
      const distance = (((seed * 7.7 + p * 900) % 620) / 620) * Math.max(w, h) * 0.72;
      const len = 12 + (i % 5) * 9;
      const x1 = cx + Math.cos(angle) * distance;
      const y1 = cy + Math.sin(angle) * distance;
      const x2 = cx + Math.cos(angle) * (distance + len);
      const y2 = cy + Math.sin(angle) * (distance + len);
      ctx.strokeStyle = `rgba(243,232,210,${(0.06 + (i % 4) * 0.035).toFixed(3)})`;
      ctx.lineWidth = i % 7 === 0 ? 1.6 : 0.8;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 190 * u);
    glow.addColorStop(0, this.hexAlpha(travel.color, 0.26));
    glow.addColorStop(1, this.hexAlpha(travel.color, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, 190 * u, 0, Math.PI * 2);
    ctx.fill();
    this.diamond(cx, cy, 7 * u, travel.color);
    ctx.strokeStyle = 'rgba(243,232,210,0.26)';
    ctx.beginPath();
    ctx.arc(cx, cy, 13 * u, 0, Math.PI * 2);
    ctx.stroke();

    this.spaced('INTERSTELLAR PASSAGE', cx, cy - 70 * u, 8 * u, 3.4 * u, 'rgba(231,200,139,0.66)', 'center', 400, 'sans');
    this.text(`前往 ${travel.name}`, cx, cy + 96 * u, 26 * u, palette.paper, 'center', 400);
    this.sansText(travel.epithet, cx, cy + 122 * u, 10.5 * u, 'rgba(243,232,210,0.48)', 'center');
    const barW = Math.min(260 * u, w - 80);
    const by = cy + 154 * u;
    this.roundRect(cx - barW / 2, by, barW, 2 * u, 1 * u);
    ctx.fillStyle = 'rgba(243,232,210,0.16)';
    ctx.fill();
    this.roundRect(cx - barW / 2, by, barW * p, 2 * u, 1 * u);
    ctx.fillStyle = palette.gold;
    ctx.fill();
    this.sansText(`${Math.round(p * 100)}%`, cx, by + 22 * u, 8.5 * u, 'rgba(243,232,210,0.42)', 'center');
  }

  private hexAlpha(hex: string, alpha: number): string {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
  }

  private hexMix(a: string, b: string, t: number): string {
    const parse = (hex: string) => {
      const h = hex.replace('#', '');
      const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };
    const ca = parse(a);
    const cb = parse(b);
    const mix = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
    return `rgb(${mix[0]},${mix[1]},${mix[2]})`;
  }

  private drawEnding(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const u = this.u;
    const portrait = h > w * 1.05;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(7,12,20,0.62)');
    g.addColorStop(0.6, 'rgba(7,12,20,0.34)');
    g.addColorStop(1, 'rgba(7,12,20,0.72)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    if (!portrait) {
      const side = ctx.createLinearGradient(0, 0, w * 0.58, 0);
      side.addColorStop(0, 'rgba(5,9,15,0.58)');
      side.addColorStop(1, 'rgba(5,9,15,0)');
      ctx.fillStyle = side;
      ctx.fillRect(0, 0, w * 0.58, h);
    }

    const x = portrait ? w / 2 : Math.max(42, w * 0.075);
    const align: 'center' | 'left' = portrait ? 'center' : 'left';
    const top = portrait ? h * 0.22 : h * 0.25;

    this.spaced('B-612  ·  A SMALL ETERNITY', x, top - 44 * u, 8.5 * u, 3 * u, 'rgba(231,200,139,0.68)', align, 400, 'sans');
    this.text('星旅 · 完', x, top + 48 * u, portrait ? 46 * u : 58 * u, palette.paper, align, 400);
    this.spaced('THE JOURNEY HOME', x, top + 82 * u, 9 * u, 3.8 * u, 'rgba(243,232,210,0.42)', align, 400, 'sans');
    this.rule(x - (portrait ? 40 * u : 0), top + 108 * u, x + 40 * u, top + 108 * u, 'rgba(231,200,139,0.4)');

    const quote = '“真正重要的东西，用眼睛是看不见的。”';
    if (portrait) {
      this.text(quote, x, top + 154 * u, 17 * u, 'rgba(243,232,210,0.9)', 'center', 400, true);
      this.text('你替一颗很小的星球，照料好了它的光。', x, top + 190 * u, 11 * u, 'rgba(243,232,210,0.5)', 'center');
    } else {
      this.text('真正重要的东西，', x, top + 158 * u, 18 * u, 'rgba(243,232,210,0.9)', align, 400, true);
      this.text('用眼睛是看不见的。', x, top + 184 * u, 18 * u, 'rgba(243,232,210,0.9)', align, 400, true);
      this.text('你替一颗很小的星球，照料好了它的光。', x, top + 218 * u, 11 * u, 'rgba(243,232,210,0.5)');
    }

    if (this.state.ending) {
      const stats = this.state.ending;
      const sy = top + (portrait ? 234 : 272) * u;
      this.sansText(
        `漫游 ${stats.minutes} 分钟   ·   星忆 ${stats.memories} / 3   ·   ${stats.foxCount > 0 ? `狐狸记得 ${stats.foxCount} 段` : stats.fox ? '狐狸记得你' : '麦田还在等你'}`,
        x,
        sy,
        9.5 * u,
        'rgba(231,200,139,0.66)',
        align,
      );
    }

    const by = portrait ? h - 158 * u : top + 314 * u;
    const bw = Math.min(236 * u, w - 80);
    const bx = portrait ? w / 2 - bw / 2 : x;
    this.button('restart', bx, by, bw, 48 * u, '再走一次', true);
    if (this.state.canPostcard) {
      this.button('postcard', bx, by + 60 * u, bw, 42 * u, '留一张明信片', false, true);
    }
    this.text('献给每一个曾经驯养过什么的人', portrait ? w / 2 : x, h - 28 * u, 9.5 * u, 'rgba(243,232,210,0.32)', align);
  }
}
