import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, Vector3 } from 'three';
import { clamp, lerp, smoothstep } from '../core/math';
import { fbm3, noise3, voronoiEdge } from '../core/noise';
import {
  ALL_PLACES,
  PLACES,
  PLANET_RADIUS,
  TERRAIN_HEIGHT,
  angularDistance,
  tangentBasis,
} from './layout';

export const TERRAIN_SEED = 612;

const _dir = new Vector3();
const _a = new Vector3();
const _b = new Vector3();
const _c = new Vector3();
const _d = new Vector3();

const pondAngle = angularDistance(PLACES.pond.dir, PLACES.pond.dir);
void pondAngle;

/** Raw normalised elevation, roughly 0..1.1. Water sits around 0.18. */
export const heightNormalizedAt = (dir: Vector3): number => {
  _dir.copy(dir).normalize();
  const x = _dir.x;
  const y = _dir.y;
  const z = _dir.z;

  const continent = fbm3(x * 1.7, y * 1.7, z * 1.7, 4, TERRAIN_SEED);
  const detail = fbm3(x * 5.2 + 1.7, y * 5.2 - 2.3, z * 5.2 + 0.8, 3, TERRAIN_SEED + 31);
  const ridgeNoise = 1 - Math.abs(noise3(x * 2.7, y * 2.7, z * 2.7, TERRAIN_SEED + 71));
  const ridge = Math.pow(ridgeNoise, 4) * 0.2;
  let h = 0.47 + continent * 0.32 + detail * 0.12 + ridge;

  // Quiet plateaus around the places we ask the player to stand.
  for (const place of ALL_PLACES) {
    if (!place.clearing) continue;
    const angle = angularDistance(_dir, place.dir);
    if (angle > place.clearing) continue;
    const mask = 1 - smoothstep(place.clearing * 0.3, place.clearing, angle);
    h = lerp(h, place.level ?? 0.54, mask * 0.82);
  }

  // The mirror pond is a real depression in the ground.
  const pondDist = angularDistance(_dir, PLACES.pond.dir);
  if (pondDist < 0.3) {
    const basin = Math.exp(-Math.pow(pondDist / 0.135, 2));
    h -= basin * 0.38;
  }

  // A soft shoulder below the volcano cones so they look planted.
  for (const id of ['volcanoA', 'volcanoB'] as const) {
    const dist = angularDistance(_dir, PLACES[id].dir);
    h += Math.exp(-Math.pow(dist / 0.11, 2)) * 0.16;
  }

  // The little prince's side of the planet tilts toward the light.
  h += Math.max(0, y) * 0.035;
  return clamp(h, 0.06, 1.16);
};

export const surfaceRadiusAt = (dir: Vector3): number =>
  PLANET_RADIUS + heightNormalizedAt(dir) * TERRAIN_HEIGHT;

export const surfacePointAt = (dir: Vector3, lift = 0): Vector3 =>
  dir.clone().normalize().multiplyScalar(surfaceRadiusAt(dir) + lift);

/** Approximate ground normal, including the planet's curvature. */
export const terrainNormalAt = (dir: Vector3, out = new Vector3()): Vector3 => {
  const n = dir.clone().normalize();
  const { north, east } = tangentBasis(n);
  const eps = 0.012;
  const p0 = surfacePointAt(n.clone().addScaledVector(east, eps).normalize());
  const p1 = surfacePointAt(n.clone().addScaledVector(east, -eps).normalize());
  const p2 = surfacePointAt(n.clone().addScaledVector(north, eps).normalize());
  const p3 = surfacePointAt(n.clone().addScaledVector(north, -eps).normalize());
  _a.subVectors(p0, p1);
  _b.subVectors(p2, p3);
  out.crossVectors(_a, _b).normalize();
  if (out.dot(n) < 0) out.negate();
  return out;
};

export const slopeAt = (dir: Vector3): number => {
  const n = dir.clone().normalize();
  const { north, east } = tangentBasis(n);
  const eps = 0.03;
  const h0 = heightNormalizedAt(n);
  const hx = heightNormalizedAt(n.clone().addScaledVector(east, eps).normalize());
  const hz = heightNormalizedAt(n.clone().addScaledVector(north, eps).normalize());
  return Math.min(1.5, Math.hypot(hx - h0, hz - h0) / eps * 0.15);
};

export const isPondWater = (dir: Vector3): boolean => {
  const angle = angularDistance(dir, PLACES.pond.dir);
  return angle < 0.098;
};

/** Radius of the water surface, a spherical cap inside the basin. */
export const POND_RADIUS = 1.82;
export const POND_ANGLE = POND_RADIUS / PLANET_RADIUS;
export const POND_SURFACE_RADIUS =
  PLANET_RADIUS + (heightNormalizedAt(PLACES.pond.dir) + 0.12) * TERRAIN_HEIGHT;

const palette = {
  low: new Color('#5f7c5a'),
  grass: new Color('#7e9b64'),
  dry: new Color('#a9a271'),
  moss: new Color('#526f4e'),
  rock: new Color('#918471'),
  high: new Color('#ad9c82'),
  sand: new Color('#c4ae8b'),
  waterEdge: new Color('#668777'),
};

const color = new Color();
const tmpColor = new Color();

export interface TerrainStyle {
  moisture: number;
  sunlight: number;
}

export const colorAt = (dir: Vector3, out = new Color()): { color: Color; moisture: number; sunlight: number } => {
  const h = heightNormalizedAt(dir);
  const slope = slopeAt(dir);
  const n = noise3(dir.x * 8.1, dir.y * 8.1, dir.z * 8.1, TERRAIN_SEED + 9);
  const patch = fbm3(dir.x * 3.4, dir.y * 3.4, dir.z * 3.4, 3, TERRAIN_SEED + 12);
  const edge = voronoiEdge(dir.x, dir.y, dir.z, TERRAIN_SEED + 4);
  const pondDist = angularDistance(dir, PLACES.pond.dir);
  const moisture = clamp(
    0.5 + patch * 0.5 + (1 - smoothstep(POND_RADIUS / 2.8, 0.24, pondDist)) * 0.28,
  );
  const sunlight = clamp(-dir.y * 0.7 + 0.7);

  if (h < 0.25) {
    out.copy(palette.waterEdge).lerp(palette.sand, smoothstep(0.08, 0.24, h));
  } else if (h < 0.52) {
    out.copy(palette.low).lerp(palette.grass, smoothstep(0.25, 0.52, h));
  } else if (h < 0.78) {
    out.copy(palette.grass).lerp(palette.dry, smoothstep(0.52, 0.78, h));
  } else {
    out.copy(palette.dry).lerp(palette.rock, smoothstep(0.78, 0.98, h));
    if (h > 0.99) out.lerp(palette.high, smoothstep(0.99, 1.12, h));
  }

  const meadow = fbm3(dir.x * 1.25 + 3.1, dir.y * 1.25 - 1.7, dir.z * 1.25 + 0.4, 3, TERRAIN_SEED + 88);
  out.lerp(palette.moss, moisture * 0.25 * (1 - smoothstep(0.6, 0.95, slope)));
  out.lerp(palette.dry, smoothstep(0.18, 0.58, meadow) * 0.35 * (1 - moisture * 0.5));
  out.lerp(palette.low, smoothstep(0.42, 0.76, -meadow) * 0.2);
  out.offsetHSL(n * 0.03 + patch * 0.026, 0.04 + patch * 0.075, n * 0.065 + edge * 0.04 - 0.03);
  const shade = 0.88 + sunlight * 0.11;
  out.r *= shade;
  out.g *= shade;
  out.b *= shade;
  return { color: out, moisture, sunlight };
};

export const createTerrainGeometry = (detail = 36): BufferGeometry => {
  const base = new IcosahedronGeometry(1, detail);
  const geometry = base.index ? base.toNonIndexed() : base;
  const pos = geometry.getAttribute('position') as BufferAttribute;
  const count = pos.count;
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const dir = new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    const r = surfaceRadiusAt(dir);
    pos.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);
    const sample = colorAt(dir, color);
    tmpColor.copy(sample.color);
    // Break up the facets by face. Tiny variation reads as brushwork.
    const face = Math.floor(i / 3);
    const jitter = Math.sin(face * 12.9898) * 0.012;
    tmpColor.offsetHSL(jitter, 0, jitter * 0.6);
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
};

/** A slightly inflated copy used for the planet's soft rim / watercolour halo. */
export const createHaloGeometry = (detail = 16): BufferGeometry => {
  const base = new IcosahedronGeometry(1, detail);
  const geometry = base.index ? base.toNonIndexed() : base;
  const pos = geometry.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const dir = new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    const r = PLANET_RADIUS + 0.75;
    pos.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);
  }
  geometry.computeVertexNormals();
  return geometry;
};

/** Build a strip following a great-circle path. Paths sit just above the moss. */
export const createPathGeometry = (
  from: Vector3,
  to: Vector3,
  width = 0.56,
  segments = 42,
  lift = 0.035,
): BufferGeometry => {
  const vertices: number[] = [];
  const indices: number[] = [];
  const uvs: number[] = [];
  const p = new Vector3();
  const prev = new Vector3();
  const next = new Vector3();
  const tangent = new Vector3();
  const side = new Vector3();
  const up = new Vector3();

  const sample = (t: number): Vector3 => {
    const dot = clamp(from.dot(to), -1, 1);
    const theta = Math.acos(dot) * t;
    const rel = to.clone().addScaledVector(from, -dot);
    if (rel.lengthSq() < 1e-6) return from.clone();
    rel.normalize();
    return from.clone().multiplyScalar(Math.cos(theta)).addScaledVector(rel, Math.sin(theta)).normalize();
  };

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    p.copy(sample(t));
    prev.copy(sample(Math.max(0, t - 0.01)));
    next.copy(sample(Math.min(1, t + 0.01)));
    tangent.subVectors(next, prev).normalize();
    up.copy(p);
    side.crossVectors(tangent, up).normalize();
    const wobble = 1 + Math.sin(t * 39) * 0.08;
    const r = surfaceRadiusAt(p) + lift;
    for (const sign of [-1, 1]) {
      const edgeDir = p.clone().addScaledVector(side, (width * wobble * 0.5 * sign) / PLANET_RADIUS).normalize();
      const edge = edgeDir.multiplyScalar(r + 0.012);
      vertices.push(edge.x, edge.y, edge.z);
      uvs.push(sign < 0 ? 0 : 1, t);
    }
    if (i > 0) {
      const a = (i - 1) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
};
