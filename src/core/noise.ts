import { clamp } from './math';

const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

const hash = (x: number, y: number, z: number, seed: number): number => {
  let h = seed + Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
};

/** 3D value noise, [-1, 1]. Cheap enough for per-vertex terrain generation. */
export const noise3 = (x: number, y: number, z: number, seed = 1337): number => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = fade(x - xi);
  const yf = fade(y - yi);
  const zf = fade(z - zi);

  const c000 = hash(xi, yi, zi, seed);
  const c100 = hash(xi + 1, yi, zi, seed);
  const c010 = hash(xi, yi + 1, zi, seed);
  const c110 = hash(xi + 1, yi + 1, zi, seed);
  const c001 = hash(xi, yi, zi + 1, seed);
  const c101 = hash(xi + 1, yi, zi + 1, seed);
  const c011 = hash(xi, yi + 1, zi + 1, seed);
  const c111 = hash(xi + 1, yi + 1, zi + 1, seed);

  const x00 = c000 + (c100 - c000) * xf;
  const x10 = c010 + (c110 - c010) * xf;
  const x01 = c001 + (c101 - c001) * xf;
  const x11 = c011 + (c111 - c011) * xf;
  const y0 = x00 + (x10 - x00) * yf;
  const y1 = x01 + (x11 - x01) * yf;
  return (y0 + (y1 - y0) * zf) * 2 - 1;
};

export const fbm3 = (
  x: number,
  y: number,
  z: number,
  octaves = 4,
  seed = 1337,
  lacunarity = 2.03,
  gain = 0.5,
): number => {
  let amp = 1;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise3(x * freq, y * freq, z * freq, seed + i * 7919) * amp;
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return sum / norm;
};

export const voronoiEdge = (x: number, y: number, z: number, seed = 99): number => {
  const scale = 2.3;
  const px = x * scale;
  const py = y * scale;
  const pz = z * scale;
  const xi = Math.floor(px);
  const yi = Math.floor(py);
  const zi = Math.floor(pz);
  let d1 = 99;
  let d2 = 99;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = xi + dx;
        const cy = yi + dy;
        const cz = zi + dz;
        const ox = hash(cx, cy, cz, seed);
        const oy = hash(cx, cy, cz, seed + 101);
        const oz = hash(cx, cy, cz, seed + 202);
        const dist = Math.hypot(px - (cx + ox), py - (cy + oy), pz - (cz + oz));
        if (dist < d1) {
          d2 = d1;
          d1 = dist;
        } else if (dist < d2) {
          d2 = dist;
        }
      }
    }
  }
  return clamp(d2 - d1);
};
