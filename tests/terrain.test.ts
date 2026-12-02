import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { PLACES, PLANET_RADIUS, angularDistance, slerpDir } from '../src/world/layout';
import {
  POND_RADIUS,
  heightNormalizedAt,
  isPondWater,
  surfaceRadiusAt,
  terrainNormalAt,
} from '../src/world/terrain';

describe('B-612 terrain', () => {
  it('is deterministic', () => {
    const a = heightNormalizedAt(PLACES.rose.dir);
    for (let i = 0; i < 20; i++) expect(heightNormalizedAt(PLACES.rose.dir)).toBe(a);
  });

  it('stays inside the intended shell', () => {
    const samples = [
      new Vector3(1, 0, 0),
      new Vector3(0, 1, 0),
      new Vector3(0, 0, 1),
      PLACES.pond.dir,
      PLACES.volcanoA.dir,
      PLACES.baobabs.dir,
    ];
    for (const dir of samples) {
      const h = heightNormalizedAt(dir);
      expect(h).toBeGreaterThanOrEqual(0.05);
      expect(h).toBeLessThanOrEqual(1.2);
      expect(surfaceRadiusAt(dir)).toBeGreaterThan(PLANET_RADIUS);
    }
  });

  it('carves a pond below its rim', () => {
    const rim = slerpDir(PLACES.pond.dir, PLACES.rose.dir, 0.32);
    expect(heightNormalizedAt(PLACES.pond.dir)).toBeLessThan(heightNormalizedAt(rim));
    expect(isPondWater(PLACES.pond.dir)).toBe(true);
    expect(isPondWater(PLACES.rose.dir)).toBe(false);
  });

  it('returns an outward-facing normal', () => {
    for (const dir of [PLACES.start.dir, PLACES.fox.dir, PLACES.lamp.dir]) {
      const normal = terrainNormalAt(dir);
      expect(normal.dot(dir)).toBeGreaterThan(0.8);
      expect(normal.length()).toBeCloseTo(1, 3);
    }
  });

  it('keeps landmarks within a small walkable world', () => {
    for (const place of Object.values(PLACES)) {
      expect(angularDistance(place.dir, PLACES.start.dir) * PLANET_RADIUS).toBeLessThan(120);
    }
  });
});
