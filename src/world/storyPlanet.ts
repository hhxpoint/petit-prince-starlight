import {
  AdditiveBlending,
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  Quaternion,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, smoothstep } from '../core/math';
import { fbm3, noise3 } from '../core/noise';
import { Rng } from '../core/rng';
import type { PlanetId, Progress } from '../game/progress';
import { MERCHANT_TARGET } from '../game/progress';
import { SparkMarker, type LandmarkTarget } from './landmarks';
import { pointOnSphere, tangentBasis } from './layout';
import { standard } from './materials';
import { pathTexture, softPuff, terrainWash } from './textures';
import { King, Lamplighter, Merchant, npcOrient } from './storyCharacters';

type StoryId = Exclude<PlanetId, 'b612'>;
type Quality = 'high' | 'balanced' | 'low';

interface Palette {
  low: string;
  grass: string;
  dry: string;
  rock: string;
  high: string;
  accent: string;
}

interface PlanetConfig {
  id: StoryId;
  radius: number;
  seed: number;
  startLat: number;
  startLon: number;
  landmarkLat: number;
  landmarkLon: number;
  palette: Palette;
  pathColor: string;
  tree: string;
  leaf: string;
  timeOfDay: number;
  epithet: string;
}

const CONFIG: Record<StoryId, PlanetConfig> = {
  lamplighter: {
    id: 'lamplighter',
    radius: 12.5,
    seed: 329,
    startLat: 4,
    startLon: -12,
    landmarkLat: 16,
    landmarkLon: 4,
    palette: {
      low: '#3d5b62',
      grass: '#64847b',
      dry: '#8e9c7f',
      rock: '#74848a',
      high: '#a3ada5',
      accent: '#f1c47e',
    },
    pathColor: '#b8a581',
    tree: '#4a5b55',
    leaf: '#6f8172',
    timeOfDay: 0.875,
    epithet: '一分钟一次日出',
  },
  merchant: {
    id: 'merchant',
    radius: 11.2,
    seed: 328,
    startLat: -2,
    startLon: -14,
    landmarkLat: 11,
    landmarkLon: 3,
    palette: {
      low: '#7b6244',
      grass: '#b99a64',
      dry: '#d3b780',
      rock: '#a08862',
      high: '#e2c996',
      accent: '#f0c878',
    },
    pathColor: '#e0c38f',
    tree: '#7a5b3e',
    leaf: '#9c8458',
    timeOfDay: 0.62,
    epithet: '星星可以装进瓶子',
  },
  king: {
    id: 'king',
    radius: 10.8,
    seed: 325,
    startLat: -7,
    startLon: -16,
    landmarkLat: 7,
    landmarkLon: 2,
    palette: {
      low: '#5b4b6b',
      grass: '#83708d',
      dry: '#ae99a6',
      rock: '#938090',
      high: '#c8b6be',
      accent: '#e5bb6f',
    },
    pathColor: '#b55665',
    tree: '#54455b',
    leaf: '#756074',
    timeOfDay: 0.315,
    epithet: '命令星星坐下',
  },
};

const UP = new Vector3(0, 1, 0);
const _q = new Quaternion();
const _m = new Matrix4();

const alignToGround = (group: Group, dir: Vector3, lift = 0.02): void => {
  group.position.copy(dir).normalize().multiplyScalar(CONFIG[group.userData.planet as StoryId]?.radius ?? 12 + lift);
};

const makeMatrix = (dir: Vector3, position: Vector3, up: Vector3, scale: number, rotation: number): Matrix4 => {
  _q.setFromUnitVectors(UP, up);
  _q.multiply(new Quaternion().setFromAxisAngle(UP, rotation));
  _m.compose(position, _q, new Vector3(scale, scale, scale));
  return _m.clone();
};

const bladeGeometry = (): BufferGeometry => {
  const positions: number[] = [];
  const indices: number[] = [];
  let vertex = 0;
  const rng = new Rng(31);
  for (let b = 0; b < 4; b++) {
    const a = (b / 4) * Math.PI * 2 + rng.range(-0.3, 0.3);
    const c = Math.cos(a);
    const s = Math.sin(a);
    const w = 0.024;
    const h = rng.range(0.2, 0.38);
    const bend = rng.range(-0.03, 0.03);
    positions.push(-w * c, 0, -w * s, w * c, 0, w * s, w * 0.15 * c + bend, h, w * 0.15 * s, -w * 0.1 * c, h * 0.55, -w * 0.1 * s);
    indices.push(vertex, vertex + 1, vertex + 2, vertex, vertex + 2, vertex + 3);
    vertex += 4;
  }
  const geom = new BufferGeometry();
  geom.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
};

const flowerGeometry = (color: string): BufferGeometry => {
  const parts: BufferGeometry[] = [];
  const stem = new CylinderGeometry(0.008, 0.014, 0.32, 4, 1);
  stem.translate(0, 0.16, 0);
  parts.push(stem);
  for (let i = 0; i < 6; i++) {
    const petal = new CircleGeometry(0.06, 5);
    petal.rotateX(-Math.PI / 2.5);
    petal.rotateY((i / 6) * Math.PI * 2);
    petal.translate(Math.cos((i / 6) * Math.PI * 2) * 0.045, 0.34, Math.sin((i / 6) * Math.PI * 2) * 0.045);
    parts.push(petal);
  }
  const merged = mergeGeometries(parts, false);
  void color;
  return merged;
};

export class StoryPlanet {
  readonly id: StoryId;
  readonly group = new Group();
  readonly startDir: Vector3;
  readonly startFacing: Vector3;
  readonly landmarkDir: Vector3;
  readonly targets: LandmarkTarget[] = [];
  readonly radius: number;
  readonly timeOfDay: number;
  private readonly config: PlanetConfig;
  private readonly quality: Quality;
  private readonly npc: Lamplighter | Merchant | King;
  private readonly markers: SparkMarker[] = [];
  private readonly lampGlass: MeshStandardMaterial[] = [];
  private readonly lampGlows: SpriteMaterial[] = [];
  private greatGlow: SpriteMaterial | null = null;
  private greatLampLight: PointLight | null = null;
  private houseLight: PointLight | null = null;
  private greatLampGlass: MeshStandardMaterial | null = null;
  private jarGlows: MeshStandardMaterial[] = [];
  private jarTargets: LandmarkTarget[] = [];
  private sundial: Group | null = null;
  private kingTarget: LandmarkTarget | null = null;
  private merchantTarget: LandmarkTarget | null = null;
  private lamplighterTarget: LandmarkTarget | null = null;
  private greatLampTarget: LandmarkTarget | null = null;
  private time = 0;

  constructor(id: StoryId, quality: Quality, progress: Progress) {
    this.id = id;
    this.config = CONFIG[id];
    this.quality = quality;
    this.radius = this.config.radius;
    this.timeOfDay = this.config.timeOfDay;
    this.startDir = pointOnSphere(this.config.startLat, this.config.startLon);
    this.landmarkDir = pointOnSphere(this.config.landmarkLat, this.config.landmarkLon);
    const toward = this.landmarkDir.clone().sub(this.startDir).projectOnPlane(this.startDir).normalize();
    this.startFacing = toward.lengthSq() > 0.01 ? toward : new Vector3(0, 0, 1);
    this.buildTerrain();
    this.buildPath();
    this.buildFlora();
    this.buildTrees();
    if (id === 'lamplighter') this.buildLamplighter();
    else if (id === 'merchant') this.buildMerchant();
    else this.buildKing();
    this.addLighting();

    this.npc = id === 'lamplighter' ? new Lamplighter() : id === 'merchant' ? new Merchant() : new King();
    this.placeNpc();
    this.addNpcTarget();
    this.update(0, 0, progress, false, this.startDir, this.startFacing);
    this.group.name = `story-${id}`;
  }

  // ---------------------------------------------------------------------------
  // geometry helpers

  private heightAt(dir: Vector3): number {
    const d = dir.clone().normalize();
    const seed = this.config.seed;
    let h = 0.47 + fbm3(d.x * 1.75, d.y * 1.75, d.z * 1.75, 4, seed) * 0.36;
    h += fbm3(d.x * 5.4, d.y * 5.4, d.z * 5.4, 3, seed + 7) * 0.1;
    const startA = Math.acos(clamp(d.dot(this.startDir), -1, 1));
    const landA = Math.acos(clamp(d.dot(this.landmarkDir), -1, 1));
    const startMask = 1 - smoothstep(0.05, 0.2, startA);
    const landMask = 1 - smoothstep(0.09, 0.31, landA);
    h = h * (1 - startMask * 0.75) + 0.54 * startMask * 0.75;
    h = h * (1 - landMask * 0.8) + 0.53 * landMask * 0.8;
    if (this.id === 'lamplighter') {
      h += Math.exp(-Math.pow(landA / 0.12, 2)) * 0.2;
    }
    if (this.id === 'merchant') {
      h += Math.sin(d.x * 15 + d.z * 9) * 0.025;
    }
    if (this.id === 'king') {
      h += Math.exp(-Math.pow(landA / 0.16, 2)) * 0.08;
    }
    return clamp(h, 0.08, 1.08);
  }

  surfaceRadiusAt(dir: Vector3): number {
    return this.radius + this.heightAt(dir) * 1.95;
  }

  normalAt(dir: Vector3): Vector3 {
    const n = dir.clone().normalize();
    const a = this.surfacePointAt(n);
    const { north, east } = tangentBasis(n);
    const b = this.surfacePointAt(n.clone().addScaledVector(east, 0.014).normalize());
    const c = this.surfacePointAt(n.clone().addScaledVector(north, 0.014).normalize());
    const normal = new Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
    if (normal.dot(n) < 0) normal.negate();
    return normal;
  }

  surfacePointAt(dir: Vector3, lift = 0): Vector3 {
    return dir.clone().normalize().multiplyScalar(this.surfaceRadiusAt(dir) + lift);
  }

  isBlocked(_dir: Vector3): boolean {
    return false;
  }

  private placeRoot(dir: Vector3, lift = 0.015, yaw = 0): Group {
    const group = new Group();
    group.position.copy(this.surfacePointAt(dir, lift));
    const up = this.normalAt(dir);
    group.quaternion.setFromUnitVectors(UP, up);
    group.rotateY(yaw);
    this.group.add(group);
    return group;
  }

  private yawToward(from: Vector3, to: Vector3): number {
    const { north, east } = tangentBasis(from);
    const target = to.clone().sub(from).projectOnPlane(from).normalize();
    return Math.atan2(target.dot(east), target.dot(north));
  }

  // ---------------------------------------------------------------------------
  // landscape

  private buildTerrain(): void {
    const detail = this.quality === 'high' ? 34 : this.quality === 'balanced' ? 26 : 20;
    const base = new IcosahedronGeometry(1, detail);
    const geometry = base.index ? base.toNonIndexed() : base;
    const pos = geometry.getAttribute('position') as BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const palette = this.config.palette;
    const c = new Color();
    const low = new Color(palette.low);
    const grass = new Color(palette.grass);
    const dry = new Color(palette.dry);
    const rock = new Color(palette.rock);
    const high = new Color(palette.high);
    for (let i = 0; i < pos.count; i++) {
      const dir = new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      const h = this.heightAt(dir);
      const r = this.surfaceRadiusAt(dir);
      pos.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);
      const n = noise3(dir.x * 7.2, dir.y * 7.2, dir.z * 7.2, this.config.seed + 3);
      const patch = fbm3(dir.x * 2.8, dir.y * 2.8, dir.z * 2.8, 2, this.config.seed + 8);
      if (h < 0.34) c.copy(low).lerp(grass, smoothstep(0.2, 0.34, h));
      else if (h < 0.58) c.copy(grass).lerp(dry, smoothstep(0.34, 0.58, h));
      else c.copy(dry).lerp(rock, smoothstep(0.58, 0.82, h)).lerp(high, smoothstep(0.82, 1.02, h));
      c.offsetHSL(n * 0.02 + patch * 0.015, patch * 0.04, n * 0.035 - 0.01);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const material = new MeshStandardMaterial({
      vertexColors: true,
      map: terrainWash(),
      roughness: 0.98,
      metalness: 0,
      flatShading: true,
    });
    const terrain = new Mesh(geometry, material);
    terrain.receiveShadow = true;
    terrain.castShadow = false;
    this.group.add(terrain);
  }

  private buildPath(): void {
    const points = 40;
    const width = 0.45;
    const vertices: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const p = new Vector3();
    const side = new Vector3();
    for (let i = 0; i <= points; i++) {
      const t = i / points;
      p.copy(this.startDir).lerp(this.landmarkDir, t).normalize();
      const tangent = this.landmarkDir.clone().sub(this.startDir).projectOnPlane(p).normalize();
      side.crossVectors(tangent, p).normalize();
      const r = this.surfaceRadiusAt(p) + 0.055;
      for (const sign of [-1, 1]) {
        const edge = p.clone().addScaledVector(side, (sign * width * 0.5) / this.radius).normalize();
        const point = edge.multiplyScalar(r + 0.01);
        vertices.push(point.x, point.y, point.z);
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
    const material = new MeshStandardMaterial({
      color: new Color(this.config.pathColor),
      map: pathTexture(),
      roughness: 1,
      transparent: true,
      alphaTest: 0.04,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.group.add(new Mesh(geometry, material));
  }

  private buildFlora(): void {
    const rng = new Rng(this.config.seed + 90);
    const count = this.quality === 'high' ? 3600 : this.quality === 'balanced' ? 1900 : 900;
    const grass = new InstancedMesh(
      bladeGeometry(),
      standard('#ffffff', { roughness: 0.98, emissive: this.config.palette.low, emissiveIntensity: 0.25 }),
      count,
    );
    (grass.material as MeshStandardMaterial).side = DoubleSide;
    grass.frustumCulled = false;
    grass.receiveShadow = true;
    let n = 0;
    for (let attempt = 0; attempt < count * 5 && n < count; attempt++) {
      const dir = new Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize();
      const h = this.heightAt(dir);
      if (h < 0.25 || h > 1.0) continue;
      if (Math.acos(clamp(dir.dot(this.landmarkDir), -1, 1)) < 0.045) continue;
      const matrix = makeMatrix(dir, this.surfacePointAt(dir, 0.02), this.normalAt(dir), rng.range(0.55, 1.25), rng.range(0, Math.PI * 2));
      grass.setMatrixAt(n, matrix);
      const tint = new Color(this.config.palette.grass);
      tint.offsetHSL(rng.range(-0.02, 0.02), 0, rng.range(-0.05, 0.06));
      grass.setColorAt(n, tint);
      n++;
    }
    grass.count = n;
    if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
    this.group.add(grass);

    const flowers = new InstancedMesh(
      flowerGeometry(this.config.palette.accent),
      standard('#ffffff', { roughness: 0.85 }),
      this.quality === 'low' ? 40 : 150,
    );
    (flowers.material as MeshStandardMaterial).side = DoubleSide;
    flowers.frustumCulled = false;
    let f = 0;
    for (let attempt = 0; attempt < 1600 && f < flowers.count; attempt++) {
      const dir = new Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize();
      if (this.heightAt(dir) < 0.32) continue;
      flowers.setMatrixAt(f, makeMatrix(dir, this.surfacePointAt(dir, 0.02), this.normalAt(dir), rng.range(0.4, 0.85), rng.range(0, 6.28)));
      const tint = new Color(rng.pick([this.config.palette.accent, '#efe0bd', '#c99190', '#b7c5a1']));
      flowers.setColorAt(f, tint);
      f++;
    }
    flowers.count = f;
    if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
    this.group.add(flowers);

    const rocks = new InstancedMesh(
      new DodecahedronGeometry(0.28, 0),
      standard(this.config.palette.rock, { roughness: 0.96 }),
      this.quality === 'low' ? 8 : 18,
    );
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    rocks.frustumCulled = false;
    for (let i = 0; i < rocks.count; i++) {
      const dir = new Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize();
      const m = makeMatrix(dir, this.surfacePointAt(dir, 0.02), this.normalAt(dir), rng.range(0.5, 1.8), rng.range(0, 6.28));
      m.scale(new Vector3(1, rng.range(0.4, 0.8), rng.range(0.7, 1.3)));
      rocks.setMatrixAt(i, m);
    }
    this.group.add(rocks);
  }

  // ---------------------------------------------------------------------------
  // chapters

  private addTarget(
    id: string,
    kind: LandmarkTarget['kind'],
    root: Group,
    color: string,
    height: number,
    radius: number,
    label: string,
    scale = 0.9,
  ): LandmarkTarget {
    const marker = new SparkMarker(color, height, scale);
    root.add(marker.group);
    this.markers.push(marker);
    const target: LandmarkTarget = {
      id,
      kind,
      index: 0,
      root,
      marker,
      radius,
      baseLabel: label,
      active: true,
    };
    this.targets.push(target);
    return target;
  }

  private addNpcTarget(): void {
    const height = this.id === 'merchant' ? 2.0 : 2.2;
    if (this.id === 'lamplighter') {
      const target = this.addTarget('lamplighter', 'lamplighter', this.npc.group, '#f1c47e', height, 2.2, '守灯人');
      this.lamplighterTarget = target;
    } else if (this.id === 'merchant') {
      const target = this.addTarget('merchant', 'merchant', this.npc.group, '#e7bf6b', height, 2.3, '商人');
      this.merchantTarget = target;
    } else {
      const target = this.addTarget('king', 'king', this.npc.group, '#e5bb6f', height, 2.4, '国王');
      this.kingTarget = target;
    }
  }

  private placeNpc(): void {
    const toward = this.startDir.clone().sub(this.landmarkDir).projectOnPlane(this.landmarkDir).normalize();
    const side = new Vector3().crossVectors(toward, this.landmarkDir).normalize();
    const offset = this.id === 'merchant' ? 0.026 : this.id === 'king' ? 0.055 : 0.07;
    const sideOffset = this.id === 'lamplighter' ? 0.0 : this.id === 'merchant' ? -0.085 : -0.075;
    const dir = this.landmarkDir
      .clone()
      .addScaledVector(toward, offset)
      .addScaledVector(side, sideOffset)
      .normalize();
    const pos = this.surfacePointAt(dir, 0.02);
    // Use the planet's local up rather than the (sometimes very steep) terrain
    // normal, so humanoid NPCs never lie sideways on a slope.
    npcOrient(this.npc.group, pos, dir, toward);
    this.group.add(this.npc.group);
    if (this.id === 'king') this.npc.group.scale.setScalar(1.0);
  }

  private addLighting(): void {
    const warm = this.id === 'lamplighter' ? '#ffb45e' : this.id === 'merchant' ? '#ffd79a' : '#f0c77a';
    const cool = this.id === 'lamplighter' ? '#8fb8c7' : '#b9cfda';
    const ambient = new AmbientLight(new Color(this.id === 'lamplighter' ? '#33485c' : cool), this.id === 'lamplighter' ? 0.55 : 0.4);
    this.group.add(ambient);

    const key = new DirectionalLight(new Color(warm), this.id === 'lamplighter' ? 1.35 : 1.75);
    const { east } = tangentBasis(this.landmarkDir);
    const keyDir = this.landmarkDir.clone().addScaledVector(east, 0.24).normalize();
    key.position.copy(this.surfacePointAt(keyDir, 7));
    key.target.position.copy(this.surfacePointAt(this.landmarkDir, 0));
    this.group.add(key, key.target);

    const fill = new DirectionalLight(new Color(cool), this.id === 'lamplighter' ? 0.34 : 0.3);
    const fillDir = this.startDir.clone().addScaledVector(east, -0.18).normalize();
    fill.position.copy(this.surfacePointAt(fillDir, 9));
    fill.target.position.copy(this.surfacePointAt(this.landmarkDir, 0));
    this.group.add(fill, fill.target);

    if (this.id === 'lamplighter') {
      const houseLight = new PointLight(new Color('#ffb35e'), 3.0, 12, 2);
      houseLight.position.copy(this.surfacePointAt(this.landmarkDir.clone().addScaledVector(east, 0.07).normalize(), 3));
      this.group.add(houseLight);
      this.houseLight = houseLight;
    }
  }

  private addGlow(root: Group, color: string, y: number, size: number, opacity: number): SpriteMaterial {
    const material = new SpriteMaterial({
      map: softPuff(),
      color: new Color(color),
      transparent: true,
      opacity,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const sprite = new Sprite(material);
    sprite.position.y = y;
    sprite.scale.setScalar(size);
    root.add(sprite);
    return material;
  }

  private buildTrees(): void {
    const rng = new Rng(this.config.seed + 411);
    const count = this.quality === 'low' ? 3 : this.quality === 'balanced' ? 5 : 8;
    const trunk = standard(this.config.tree, { flat: true, roughness: 0.95 });
    const leaf = standard(this.config.leaf, { flat: true, roughness: 0.94 });
    let placed = 0;
    for (let attempt = 0; attempt < 300 && placed < count; attempt++) {
      const dir = new Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize();
      if (Math.acos(clamp(dir.dot(this.landmarkDir), -1, 1)) < 0.1) continue;
      if (Math.acos(clamp(dir.dot(this.startDir), -1, 1)) < 0.24) continue;
      if (this.id === 'king' && Math.acos(clamp(dir.dot(this.startDir), -1, 1)) < 0.46) continue;
      if (this.heightAt(dir) < 0.27) continue;
      const root = this.placeRoot(dir, 0.04, rng.range(0, 6.28));
      const scale = rng.range(0.42, 0.72);
      if (this.id === 'merchant') {
        const cactus = new Mesh(new CylinderGeometry(0.11, 0.15, 1.5, 6), leaf);
        cactus.position.y = 0.75;
        cactus.castShadow = true;
        root.add(cactus);
        for (const side of [-1, 1]) {
          const arm = new Mesh(new CapsuleGeometry(0.06, 0.35, 4, 5), leaf);
          arm.position.set(side * 0.16, 0.82 + rng.range(-0.1, 0.2), 0);
          arm.rotation.z = side * 0.8;
          root.add(arm);
        }
      } else if (this.id === 'king') {
        const pillar = new Mesh(new CylinderGeometry(0.05, 0.09, 1.75, 5), trunk);
        pillar.position.y = 0.88;
        const crown = new Mesh(new ConeGeometry(0.42, 1.45, 7), leaf);
        crown.position.y = 1.95;
        crown.castShadow = true;
        root.add(pillar, crown);
      } else {
        const trunkMesh = new Mesh(new CylinderGeometry(0.06, 0.11, 1.25, 5), trunk);
        trunkMesh.position.y = 0.63;
        trunkMesh.castShadow = true;
        root.add(trunkMesh);
        for (let i = 0; i < 3; i++) {
          const cone = new Mesh(new ConeGeometry(0.55 - i * 0.12, 0.75, 7), leaf);
          cone.position.y = 1.2 + i * 0.42;
          cone.castShadow = true;
          root.add(cone);
        }
      }
      root.scale.setScalar(scale);
      placed++;
    }
  }

  private buildLamplighter(): void {
    const root = this.placeRoot(this.landmarkDir, 0.01, this.yawToward(this.landmarkDir, this.startDir));
    const stone = standard('#68767a', { roughness: 0.95 });
    const wood = standard('#5b4a3a', { flat: true, roughness: 0.9 });
    const brass = standard('#9f8652', { flat: true, roughness: 0.4, metalness: 0.2 });
    const glow = new MeshStandardMaterial({
      color: new Color('#f3d59a'),
      emissive: new Color('#ffb95e'),
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.8,
      roughness: 0.25,
    });

    const foundation = new Mesh(new CylinderGeometry(1.85, 2.1, 0.42, 14), stone);
    foundation.position.y = -0.12;
    foundation.receiveShadow = true;
    root.add(foundation);
    const base = new Mesh(new CylinderGeometry(1.2, 1.5, 0.25, 12), stone);
    base.position.y = 0.08;
    base.receiveShadow = true;
    root.add(base);
    const post = new Mesh(new CylinderGeometry(0.08, 0.12, 3.0, 6), brass);
    post.position.y = 1.65;
    post.castShadow = true;
    root.add(post);
    const cage = new Group();
    cage.position.y = 3.1;
    const cap = new Mesh(new ConeGeometry(0.44, 0.3, 6), brass);
    cap.position.y = 0.34;
    const bottom = new Mesh(new CylinderGeometry(0.24, 0.3, 0.1, 6), brass);
    bottom.position.y = -0.25;
    const glass = new Mesh(new BoxGeometry(0.38, 0.48, 0.38), glow);
    glass.position.y = 0.03;
    const top = new Mesh(new ConeGeometry(0.3, 0.2, 6), brass);
    top.position.y = 0.3;
    cage.add(glass, cap, bottom, top);
    root.add(cage);
    this.greatGlow = this.addGlow(cage, '#ffbd68', 0.03, 2.0, 0.36);
    this.greatLampGlass = glow;
    this.greatLampLight = new PointLight(new Color('#ffc77f'), 0, 10, 2);
    this.greatLampLight.position.set(0, 3.1, 0);
    root.add(this.greatLampLight);
    this.greatLampTarget = this.addTarget('great-lamp', 'relic', root, '#ffd18a', 3.9, 2.3, '山顶大灯', 1.1);

    // a stone keeper's house and a bench
    const house = new Group();
    const body = new Mesh(new BoxGeometry(1.4, 0.95, 1.05), stone);
    body.position.y = 0.52;
    const roof = new Mesh(new ConeGeometry(1.1, 0.55, 4), wood);
    roof.position.y = 1.22;
    roof.rotation.y = Math.PI / 4;
    const windowMat = standard('#ffd08a', { flat: false, emissive: '#ffad58', emissiveIntensity: 0.5 });
    const window = new Mesh(new PlaneGeometry(0.28, 0.34), windowMat);
    window.position.set(0.35, 0.58, 0.531);
    house.add(body, roof, window);
    this.addGlow(house, '#ffc271', 0.66, 1.0, 0.2);
    house.position.set(1.7, 0, -0.5);
    root.add(house);

    const pathLampCount = this.quality === 'low' ? 4 : 7;
    for (let i = 0; i < pathLampCount; i++) {
      const t = 0.18 + (i / pathLampCount) * 0.7;
      const p = this.startDir.clone().lerp(this.landmarkDir, t).normalize();
      const { east } = tangentBasis(p);
      const side = i % 2 ? 1 : -1;
      const dir = p.clone().addScaledVector(east, side * (1.0 / this.radius)).normalize();
      const lamp = this.placeRoot(dir, 0.01, 0);
      const smallPost = new Mesh(new CylinderGeometry(0.035, 0.05, 1.1, 5), brass);
      smallPost.position.y = 0.55;
      const smallGlass = new Mesh(new SphereGeometry(0.16, 8, 6), glow.clone());
      smallGlass.position.y = 1.15;
      lamp.add(smallPost, smallGlass);
      this.lampGlass.push(smallGlass.material as MeshStandardMaterial);
      this.lampGlows.push(this.addGlow(lamp, '#ffc36b', 1.15, 0.85, 0.3));
    }
    this.group.add(root);
  }

  private buildMerchant(): void {
    const root = this.placeRoot(this.landmarkDir, 0.01, this.yawToward(this.landmarkDir, this.startDir));
    const wood = standard('#89684a', { flat: true, roughness: 0.9 });
    const woodLight = standard('#b48a5d', { flat: true, roughness: 0.86 });
    const cloth = standard('#c46250', { flat: false, roughness: 0.9, emissive: '#3c140f', emissiveIntensity: 0.14 });
    const clothLight = standard('#f0d9b0', { flat: false, roughness: 0.9, emissive: '#4a331c', emissiveIntensity: 0.1 });
    const brass = standard('#b38d53', { flat: true, roughness: 0.4, metalness: 0.18 });

    const foundation = new Mesh(new CylinderGeometry(2.15, 2.4, 0.5, 14), wood);
    foundation.position.y = -0.2;
    foundation.receiveShadow = true;
    root.add(foundation);
    const deck = new Mesh(new CylinderGeometry(1.9, 2.1, 0.22, 12), woodLight);
    deck.position.y = 0.1;
    deck.receiveShadow = true;
    root.add(deck);
    const counter = new Mesh(new BoxGeometry(2.7, 0.85, 0.8), wood);
    counter.position.set(0, 0.52, 0.55);
    counter.castShadow = true;
    root.add(counter);
    const counterTop = new Mesh(new BoxGeometry(2.9, 0.1, 0.95), woodLight);
    counterTop.position.set(0, 0.98, 0.55);
    root.add(counterTop);
    for (const x of [-1.25, 1.25]) {
      const post = new Mesh(new CylinderGeometry(0.045, 0.055, 2.0, 5), wood);
      post.position.set(x, 1.0, 0.6);
      root.add(post);
    }
    const awning = new Group();
    for (let i = 0; i < 7; i++) {
      const strip = new Mesh(new BoxGeometry(0.4, 0.02, 1.6), i % 2 ? cloth : clothLight);
      strip.position.set(-1.2 + i * 0.4, 2.0, 0.2);
      strip.rotation.x = 0.1;
      awning.add(strip);
    }
    root.add(awning);

    // shelves and jars behind the counter
    const shelf = new Mesh(new BoxGeometry(2.2, 1.4, 0.12), wood);
    shelf.position.set(0, 1.0, -0.35);
    root.add(shelf);
    this.addGlow(root, '#ffca74', 1.1, 3.0, 0.09);
    const glow = new MeshStandardMaterial({
      color: new Color('#ffe0a2'),
      emissive: new Color('#e9ad4e'),
      emissiveIntensity: 0.5,
      transparent: true,
      opacity: 0.88,
      roughness: 0.25,
    });
    for (let i = 0; i < 7; i++) {
      const jar = new Mesh(new SphereGeometry(0.1, 7, 6), glow.clone());
      jar.position.set(-0.9 + i * 0.3, 1.05 + (i % 2) * 0.42, -0.27);
      root.add(jar);
    }

    for (let i = 0; i < MERCHANT_TARGET; i++) {
      const jarRoot = new Group();
      jarRoot.position.set((i - 1) * 0.7, 1.02, 0.55);
      root.add(jarRoot);
      const jar = new Mesh(new CylinderGeometry(0.19, 0.23, 0.5, 10), glow.clone());
      jar.position.y = 0.27;
      const lid = new Mesh(new CylinderGeometry(0.2, 0.17, 0.08, 10), brass);
      lid.position.y = 0.56;
      const star = new Mesh(new IcosahedronGeometry(0.075, 0), standard('#ffe7a8', { flat: true, emissive: '#ffc45f', emissiveIntensity: 1.2 }));
      star.position.y = 0.2;
      jarRoot.add(jar, lid, star);
      this.addGlow(jarRoot, '#ffd98e', 0.3, 1.2, 0.28);
      this.jarGlows.push(jar.material as MeshStandardMaterial);
      const target = this.addTarget(`jar-${i}`, 'relic', jarRoot, '#ffd98e', 1.35, 1.75, `星星罐 ${i + 1}`, 0.7);
      this.jarTargets.push(target);
    }

    // scales, crates and a ledger
    const scale = new Group();
    const stand = new Mesh(new CylinderGeometry(0.045, 0.07, 1.2, 5), brass);
    stand.position.y = 0.6;
    const beam = new Mesh(new BoxGeometry(1.7, 0.035, 0.035), brass);
    beam.position.y = 1.2;
    const panL = new Mesh(new CylinderGeometry(0.2, 0.1, 0.06, 8), brass);
    panL.position.set(-0.65, 0.96, 0);
    const panR = new Mesh(new CylinderGeometry(0.2, 0.1, 0.06, 8), brass);
    panR.position.set(0.65, 0.96, 0);
    scale.add(stand, beam, panL, panR);
    scale.position.set(-1.7, 0, -0.1);
    root.add(scale);
    const rng = new Rng(711);
    for (let i = 0; i < 4; i++) {
      const crate = new Mesh(new BoxGeometry(rng.range(0.4, 0.7), rng.range(0.3, 0.5), rng.range(0.35, 0.6)), wood);
      crate.position.set(1.5 + rng.range(-0.3, 0.4), 0.3 + i * 0.2, -0.8 + rng.range(-0.3, 0.3));
      crate.rotation.y = rng.range(0, 1.5);
      root.add(crate);
    }
    const hanging = new Group();
    hanging.position.set(0, 1.75, 1.05);
    const cord = new Mesh(new CylinderGeometry(0.012, 0.012, 0.35, 4), brass);
    cord.position.y = 0.2;
    const bulb = new Mesh(new SphereGeometry(0.12, 8, 6), glow.clone());
    bulb.position.y = -0.02;
    hanging.add(cord, bulb);
    this.addGlow(hanging, '#ffcf8f', -0.02, 1.1, 0.16);
    root.add(hanging);
    const lampLight = new PointLight(new Color('#ffcf8f'), 3.2, 9, 2);
    lampLight.position.set(0, 2.3, 1.3);
    root.add(lampLight);
    this.group.add(root);
  }

  private buildKing(): void {
    const root = this.placeRoot(this.landmarkDir, 0.01, this.yawToward(this.landmarkDir, this.startDir));
    const stone = standard('#8e7d8d', { roughness: 0.94 });
    const stoneDark = standard('#6e5f72', { roughness: 0.96 });
    const gold = standard('#c5a15f', { flat: true, roughness: 0.38, metalness: 0.15 });
    const cloth = standard('#823c4b', { flat: false, roughness: 0.95 });
    const clothDeep = standard('#5f2d3b', { flat: false, roughness: 0.95 });

    const foundation = new Mesh(new CylinderGeometry(2.65, 2.95, 0.8, 16), stoneDark);
    foundation.position.y = -0.35;
    foundation.receiveShadow = true;
    root.add(foundation);
    const dais = new Group();
    for (let i = 0; i < 3; i++) {
      const step = new Mesh(new CylinderGeometry(2.3 - i * 0.42, 2.45 - i * 0.42, 0.18, 16), i === 2 ? stoneDark : stone);
      step.position.y = 0.09 + i * 0.17;
      step.receiveShadow = true;
      step.castShadow = true;
      dais.add(step);
    }
    root.add(dais);

    const throne = new Group();
    const seat = new Mesh(new BoxGeometry(1.15, 0.22, 0.9), stoneDark);
    seat.position.y = 0.75;
    const back = new Mesh(new BoxGeometry(1.25, 1.6, 0.18), stoneDark);
    back.position.set(0, 1.45, -0.4);
    back.rotation.x = -0.08;
    const backTrim = new Mesh(new BoxGeometry(1.0, 1.35, 0.03), cloth);
    backTrim.position.set(0, 1.45, -0.3);
    for (const x of [-0.56, 0.56]) {
      const arm = new Mesh(new BoxGeometry(0.15, 0.65, 0.85), stone);
      arm.position.set(x, 0.9, 0);
      throne.add(arm);
      const finial = new Mesh(new SphereGeometry(0.11, 8, 6), gold);
      finial.position.set(x, 1.25, 0.35);
      throne.add(finial);
    }
    const crownMark = new Mesh(new TorusGeometry(0.18, 0.025, 5, 12), gold);
    crownMark.position.set(0, 1.8, -0.26);
    throne.add(seat, back, backTrim, crownMark);
    throne.position.y = 0.55;
    root.add(throne);

    for (let i = 0; i < 4; i++) {
      const x = i < 2 ? -1.7 : 1.7;
      const z = i % 2 === 0 ? -1.2 : 0.8;
      const column = new Mesh(new CylinderGeometry(0.17, 0.23, 2.4, 8), stone);
      column.position.set(x, 1.25, z);
      column.castShadow = true;
      const cap = new Mesh(new BoxGeometry(0.52, 0.18, 0.52), gold);
      cap.position.set(x, 2.5, z);
      root.add(column, cap);
    }
    for (const x of [-2.1, 2.1]) {
      const bannerPole = new Mesh(new CylinderGeometry(0.03, 0.04, 2.7, 5), gold);
      bannerPole.position.set(x, 1.35, 1.1);
      const banner = new Mesh(new PlaneGeometry(0.65, 1.2), cloth);
      banner.position.set(x, 1.9, 1.12);
      banner.rotation.y = x < 0 ? 0.1 : -0.1;
      root.add(bannerPole, banner);
      const star = new Mesh(new IcosahedronGeometry(0.1, 0), gold);
      star.position.set(x, 1.95, 1.14);
      root.add(star);
      this.addGlow(root, '#ffd27a', 2.1, 1.8, 0.28);
    }

    const sundial = new Group();
    sundial.position.set(2.45, 0.04, 1.55);
    root.add(sundial);
    const dialPost = new Mesh(new CylinderGeometry(0.16, 0.22, 0.55, 6), stone);
    dialPost.position.y = 0.27;
    const dialBase = new Mesh(new CylinderGeometry(0.62, 0.7, 0.12, 12), stone);
    dialBase.position.y = 0.04;
    const dial = new Mesh(new CylinderGeometry(0.5, 0.5, 0.055, 14), stoneDark);
    dial.position.y = 0.58;
    const rim = new Mesh(new TorusGeometry(0.5, 0.025, 4, 18), gold);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.61;
    const gnomon = new Mesh(new ConeGeometry(0.09, 0.42, 4), gold);
    gnomon.position.set(0, 0.74, 0);
    gnomon.rotation.z = 0.38;
    const shadowLine = new Mesh(new BoxGeometry(0.035, 0.01, 0.42), stoneDark);
    shadowLine.position.set(0, 0.615, 0.1);
    shadowLine.rotation.y = 0.5;
    sundial.add(dialPost, dialBase, dial, rim, gnomon, shadowLine);
    this.addGlow(sundial, '#e5bb6f', 0.64, 0.9, 0.16);
    for (const x of [-1.85, 1.85]) {
      const brazier = new Group();
      brazier.position.set(x, 0.55, 1.2);
      const bowl = new Mesh(new CylinderGeometry(0.2, 0.12, 0.24, 8), gold);
      const fire = new Mesh(new SphereGeometry(0.16, 8, 6), standard('#ffd27a', { flat: true, emissive: '#ffae45', emissiveIntensity: 1.6 }));
      fire.position.y = 0.22;
      brazier.add(bowl, fire);
      this.addGlow(brazier, '#ffc46d', 0.25, 1.2, 0.34);
      root.add(brazier);
      const light = new PointLight(new Color('#ffc46d'), 2.6, 8, 2);
      light.position.set(x, 1.2, 1.25);
      root.add(light);
    }
    this.sundial = sundial;
    this.addTarget('sundial', 'relic', sundial, '#e5bb6f', 1.35, 1.8, '王家日晷', 0.8);
    this.group.add(root);
  }

  // ---------------------------------------------------------------------------
  // frame update

  update(
    dt: number,
    time: number,
    progress: Progress,
    night: boolean,
    _playerDir: Vector3,
    _playerFacing: Vector3,
  ): void {
    this.time = time;
    const completed = progress.roseMemories.includes(this.id);
    if (this.lamplighterTarget) this.lamplighterTarget.active = true;
    if (this.greatLampTarget) this.greatLampTarget.active = progress.lamplighter.met && !progress.lamplighter.lit;
    if (this.merchantTarget) this.merchantTarget.active = true;
    if (this.kingTarget) this.kingTarget.active = true;
    for (let i = 0; i < this.jarTargets.length; i++) {
      this.jarTargets[i].active = progress.merchant.met && progress.merchant.counted === i;
    }
    if (this.sundial) this.sundial.rotation.y = progress.king.commands >= 2 ? Math.PI * 0.2 : 0;
    const sundialTarget = this.targets.find((t) => t.id === 'sundial');
    if (sundialTarget) sundialTarget.active = progress.king.met && progress.king.commands === 1;

    this.lamplighterTarget?.marker.setVisible(!completed && (!progress.lamplighter.met || !progress.lamplighter.lit));
    this.greatLampTarget?.marker.setVisible(!progress.lamplighter.lit && progress.lamplighter.met);
    this.merchantTarget?.marker.setVisible(!completed && (progress.merchant.counted >= MERCHANT_TARGET || !progress.merchant.met));
    this.jarTargets.forEach((target, i) => {
      target.marker.setVisible(!completed && progress.merchant.met && progress.merchant.counted === i);
    });
    this.kingTarget?.marker.setVisible(!completed);
    if (sundialTarget) sundialTarget.marker.setVisible(progress.king.met && progress.king.commands === 1 && !completed);

    for (const marker of this.markers) marker.update(dt, time, false);

    const lit = progress.lamplighter.lit;
    for (const mat of this.lampGlass) {
      mat.emissiveIntensity = lit ? 1.8 + Math.sin(time * 4 + this.config.seed) * 0.08 : 0.32;
    }
    this.lampGlows.forEach((mat, i) => {
      mat.opacity = lit ? 0.38 + Math.sin(time * 3 + i) * 0.03 : 0.18;
    });
    if (this.greatLampGlass) {
      this.greatLampGlass.emissiveIntensity = lit ? 2.0 + Math.sin(time * 5) * 0.1 : 0.28;
    }
    if (this.greatGlow) this.greatGlow.opacity = lit ? 0.46 : 0.15;
    if (this.greatLampLight) {
      this.greatLampLight.intensity += ((lit ? 2.4 : 0) - this.greatLampLight.intensity) * (1 - Math.exp(-dt * 3));
    }
    if (this.houseLight) {
      this.houseLight.intensity = lit ? 4.4 : 2.8;
    }
    for (let i = 0; i < this.jarGlows.length; i++) {
      this.jarGlows[i].emissiveIntensity = progress.merchant.counted > i ? 0.2 : 0.5 + Math.sin(time * 2 + i) * 0.06;
    }
    if (this.npc instanceof Lamplighter) this.npc.update(dt, time, lit);
    else if (this.npc instanceof Merchant) this.npc.update(dt, time, progress.merchant.met && progress.merchant.counted < MERCHANT_TARGET);
    else this.npc.update(dt, time);
    void night;
  }

  dispose(): void {
    this.group.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => material.dispose());
    });
    this.markers.forEach((marker) => marker.group.removeFromParent());
  }
}
