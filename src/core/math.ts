export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const clamp = (v: number, min = 0, max = 1): number =>
  v < min ? min : v > max ? max : v;

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const invLerp = (a: number, b: number, v: number): number =>
  a === b ? 0 : clamp((v - a) / (b - a));

export const smoothstep = (a: number, b: number, v: number): number => {
  const t = invLerp(a, b, v);
  return t * t * (3 - 2 * t);
};

/** Frame-rate independent exponential smoothing. */
export const damp = (current: number, target: number, lambda: number, dt: number): number =>
  lerp(current, target, 1 - Math.exp(-lambda * dt));

export const dampVec = (
  current: { x: number; y: number; z: number },
  target: { x: number; y: number; z: number },
  lambda: number,
  dt: number,
): void => {
  const k = 1 - Math.exp(-lambda * dt);
  current.x += (target.x - current.x) * k;
  current.y += (target.y - current.y) * k;
  current.z += (target.z - current.z) * k;
};

export const lerpAngle = (a: number, b: number, t: number): number => {
  let d = ((b - a + Math.PI) % TAU) - Math.PI;
  if (d < -Math.PI) d += TAU;
  return a + d * t;
};

export const wrap01 = (v: number): number => ((v % 1) + 1) % 1;

export const hash01 = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
};

export const formatNumber = (n: number, digits = 0): string =>
  n.toFixed(digits).replace(/\.0+$/, '');

/** 0..1 value that eases in and out around noon / midnight. */
export const daylightCurve = (hour: number): number => {
  const h = ((hour % 24) + 24) % 24;
  if (h < 5 || h > 21) return 0;
  if (h < 8) return smoothstep(5, 8, h);
  if (h > 18) return 1 - smoothstep(18, 21, h);
  return 1;
};
