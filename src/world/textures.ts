import { CanvasTexture, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
import { get2D, makeCanvas } from '../core/canvas';

const cache = new Map<string, Texture>();

const finish = (texture: Texture, repeat = false): Texture => {
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  if (repeat) {
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
  }
  return texture;
};

/** A soft round puff, used for clouds, stars and magic. */
export const softPuff = (): Texture => {
  const key = 'soft-puff';
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = makeCanvas(128, 128);
  const ctx = get2D(canvas);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 63);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.5)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const texture = finish(new CanvasTexture(canvas as unknown as HTMLCanvasElement));
  cache.set(key, texture);
  return texture;
};

/** A tiny four-point star with a warm centre. */
export const starSprite = (): Texture => {
  const key = 'star-sprite';
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = makeCanvas(64, 64);
  const ctx = get2D(canvas);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,252,232,1)');
  g.addColorStop(0.16, 'rgba(255,240,190,0.9)');
  g.addColorStop(0.45, 'rgba(255,224,168,0.18)');
  g.addColorStop(1, 'rgba(255,220,160,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = 'rgba(255,249,226,0.85)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(32, 3);
  ctx.lineTo(32, 61);
  ctx.moveTo(3, 32);
  ctx.lineTo(61, 32);
  ctx.stroke();
  const texture = finish(new CanvasTexture(canvas as unknown as HTMLCanvasElement));
  cache.set(key, texture);
  return texture;
};

/** Layered painted cloud, transparent. */
export const cloudSprite = (): Texture => {
  const key = 'cloud-sprite';
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = makeCanvas(512, 256);
  const ctx = get2D(canvas);
  const lobes: [number, number, number, number][] = [
    [95, 168, 72, 0.82],
    [146, 136, 92, 0.9],
    [212, 120, 102, 0.96],
    [285, 130, 96, 0.94],
    [350, 146, 82, 0.86],
    [410, 164, 58, 0.7],
    [250, 92, 64, 0.72],
    [175, 92, 55, 0.58],
  ];
  for (const [x, y, r, alpha] of lobes) {
    const g = ctx.createRadialGradient(x, y - r * 0.12, r * 0.08, x, y, r);
    g.addColorStop(0, `rgba(255,249,238,${alpha})`);
    g.addColorStop(0.55, `rgba(255,244,230,${alpha * 0.96})`);
    g.addColorStop(0.82, `rgba(246,233,220,${alpha * 0.6})`);
    g.addColorStop(1, 'rgba(242,229,218,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // warm crown, cool underbelly
  ctx.globalCompositeOperation = 'source-atop';
  const crown = ctx.createLinearGradient(0, 40, 0, 150);
  crown.addColorStop(0, 'rgba(255,249,235,0.6)');
  crown.addColorStop(1, 'rgba(255,240,220,0)');
  ctx.fillStyle = crown;
  ctx.fillRect(0, 30, 512, 130);
  const belly = ctx.createLinearGradient(0, 150, 0, 252);
  belly.addColorStop(0, 'rgba(151,174,186,0)');
  belly.addColorStop(1, 'rgba(137,160,176,0.32)');
  ctx.fillStyle = belly;
  ctx.fillRect(0, 140, 512, 116);
  const texture = finish(new CanvasTexture(canvas as unknown as HTMLCanvasElement));
  cache.set(key, texture);
  return texture;
};

export const paperTexture = (): Texture => {
  const key = 'paper';
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = makeCanvas(512, 512);
  const ctx = get2D(canvas);
  ctx.fillStyle = '#f3e8d3';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const a = Math.random() * 0.045;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(80,62,45,${a})` : `rgba(255,255,255,${a})`;
    ctx.fillRect(x, y, 1, 1);
  }
  const texture = finish(new CanvasTexture(canvas as unknown as HTMLCanvasElement));
  cache.set(key, texture);
  return texture;
};

/**
 * A quiet wash of green and straw that multiplies over the vertex colours.
 * Keeping it almost white means the planet's palette remains in charge.
 */
export const terrainWash = (): Texture => {
  const key = 'terrain-wash';
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = makeCanvas(512, 512);
  const ctx = get2D(canvas);
  ctx.fillStyle = '#f4f1e4';
  ctx.fillRect(0, 0, 512, 512);
  let seed = 9182;
  const rnd = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 420; i++) {
    const x = rnd() * 512;
    const y = rnd() * 512;
    const rx = 10 + rnd() * 70;
    const ry = 4 + rnd() * 30;
    const warm = rnd() > 0.55;
    const alpha = 0.018 + rnd() * 0.045;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rnd() * Math.PI);
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, Math.max(rx, ry));
    g.addColorStop(0, warm ? `rgba(172,149,99,${alpha})` : `rgba(52,82,44,${alpha})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // fine bristle strokes
  for (let i = 0; i < 900; i++) {
    ctx.strokeStyle = rnd() > 0.5 ? 'rgba(54,82,47,0.055)' : 'rgba(255,249,222,0.05)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    const x = rnd() * 512;
    const y = rnd() * 512;
    ctx.moveTo(x, y);
    ctx.lineTo(x + rnd() * 7 - 3, y + rnd() * 13 + 3);
    ctx.stroke();
  }
  const texture = finish(new CanvasTexture(canvas as unknown as HTMLCanvasElement), true);
  texture.repeat.set(3.4, 2.6);
  texture.anisotropy = 4;
  cache.set(key, texture);
  return texture;
};

/** A soft-edged earthen ribbon; the alpha keeps paths from looking like tape. */
export const pathTexture = (): Texture => {
  const key = 'path-texture';
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = makeCanvas(128, 512);
  const ctx = get2D(canvas);
  ctx.clearRect(0, 0, 128, 512);
  let seed = 4411;
  const rnd = (): number => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return seed / 4294967296;
  };
  for (let y = -2; y < 514; y += 4) {
    const edge = 12 + rnd() * 16;
    const alpha = 0.72 + rnd() * 0.22;
    const grad = ctx.createLinearGradient(0, 0, 128, 0);
    grad.addColorStop(0, 'rgba(154,131,99,0)');
    grad.addColorStop(0.12, `rgba(173,150,116,${alpha})`);
    grad.addColorStop(0.5, `rgba(196,173,135,${alpha})`);
    grad.addColorStop(0.88, `rgba(166,142,108,${alpha})`);
    grad.addColorStop(1, 'rgba(154,131,99,0)');
    ctx.fillStyle = grad;
    const left = edge + Math.sin(y * 0.07) * 4;
    const right = 128 - edge + Math.sin(y * 0.05 + 2) * 5;
    ctx.fillRect(left, y, Math.max(2, right - left), 4);
  }
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(97,82,61,0.14)' : 'rgba(235,218,183,0.12)';
    const x = rnd() * 128;
    const y = rnd() * 512;
    ctx.fillRect(x, y, 1 + rnd() * 2, 1 + rnd() * 3);
  }
  const texture = finish(new CanvasTexture(canvas as unknown as HTMLCanvasElement), true);
  texture.repeat.set(1, 5);
  texture.anisotropy = 4;
  cache.set(key, texture);
  return texture;
};

export const disposeTextures = (): void => {
  for (const texture of cache.values()) texture.dispose();
  cache.clear();
};
