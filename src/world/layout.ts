import { Vector3 } from 'three';
import { DEG } from '../core/math';

/** Little planet B-612, an original interpretation. Radius in metres. */
export const PLANET_RADIUS = 17;
export const TERRAIN_HEIGHT = 1.55;

/** lat / lon in degrees -> point on the unit sphere. */
export const pointOnSphere = (latDeg: number, lonDeg: number): Vector3 => {
  const lat = latDeg * DEG;
  const lon = lonDeg * DEG;
  return new Vector3(
    Math.cos(lat) * Math.cos(lon),
    Math.sin(lat),
    Math.cos(lat) * Math.sin(lon),
  ).normalize();
};

export interface Place {
  id: string;
  name: string;
  dir: Vector3;
  /** radians of terrain flattening around the place */
  clearing?: number;
  /** terrain height blended toward this normalised value */
  level?: number;
}

const place = (
  id: string,
  name: string,
  lat: number,
  lon: number,
  clearing = 0,
  level = 0.54,
): Place => ({ id, name, dir: pointOnSphere(lat, lon), clearing, level });

/**
 * Landmarks are deliberately close together: this is a small world.
 * Starting at the rose, every other place is a 15–35 second walk.
 */
export const PLACES = {
  start: place('start', '玫瑰园', 15.5, -6, 0.17, 0.62),
  rose: place('rose', '玫瑰', 18.5, 2.5, 0.14, 0.55),
  pond: place('pond', '镜湖', 35.5, 41, 0.1, 0.34),
  fox: place('fox', '麦田', 11, 71, 0.16, 0.5),
  baobabs: place('baobabs', '猴面包树林', 24, 147, 0.2, 0.58),
  volcanoA: place('volcanoA', '北火山', -2, 207, 0.14, 0.6),
  volcanoB: place('volcanoB', '南火山', -11, 236, 0.14, 0.6),
  lamp: place('lamp', '守灯人的山脊', -18, 289, 0.13, 0.52),
  lookout: place('lookout', '观星台', 5, 330, 0.1, 0.56),
} as const;

export const ALL_PLACES: Place[] = Object.values(PLACES);

export const placeById = (id: string): Place =>
  ALL_PLACES.find((p) => p.id === id) ?? PLACES.start;

/** Direction helpers used by world building and gameplay. */
export const tangentBasis = (dir: Vector3): { north: Vector3; east: Vector3 } => {
  const reference = Math.abs(dir.y) > 0.94 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
  const east = new Vector3().crossVectors(reference, dir).normalize();
  const north = new Vector3().crossVectors(dir, east).normalize();
  return { north, east };
};

export const moveOnSphere = (dir: Vector3, tangent: Vector3, distance: number): Vector3 => {
  const next = dir.clone().addScaledVector(tangent, distance / PLANET_RADIUS);
  return next.normalize();
};

export const angularDistance = (a: Vector3, b: Vector3): number =>
  Math.acos(Math.min(1, Math.max(-1, a.dot(b))));

/** Great-circle sample from a to b, lifted a little above the surface for paths. */
export const slerpDir = (a: Vector3, b: Vector3, t: number): Vector3 => {
  const dot = Math.min(1, Math.max(-1, a.dot(b)));
  const theta = Math.acos(dot) * t;
  const rel = b.clone().addScaledVector(a, -dot);
  if (rel.lengthSq() < 1e-8) return a.clone();
  rel.normalize();
  return a.clone().multiplyScalar(Math.cos(theta)).addScaledVector(rel, Math.sin(theta)).normalize();
};
