import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  BackSide,
  Object3D,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry as BufferGeometryType,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, smoothstep } from '../core/math';
import { Rng } from '../core/rng';
import { ALL_PLACES, PLACES, PLANET_RADIUS, angularDistance, pointOnSphere, slerpDir, tangentBasis } from './layout';
import {
  POND_ANGLE,
  POND_RADIUS,
  POND_SURFACE_RADIUS,
  colorAt,
  createPathGeometry,
  createTerrainGeometry,
  heightNormalizedAt,
  slopeAt,
  surfacePointAt,
  surfaceRadiusAt,
  terrainNormalAt,
} from './terrain';
import { COLORS, standard } from './materials';
import { softPuff } from './textures';
import { pathTexture, terrainWash } from './textures';

const UP = new Vector3(0, 1, 0);
const _q = new Quaternion();
const _m = new Matrix4();
const _scale = new Vector3();
const _pos = new Vector3();
const _normal = new Vector3();

export interface PondView {
  center: Vector3;
  radius: number;
  surfaceRadius: number;
}

export interface FloraCounts {
  trees: number;
  grass: number;
  flowers: number;
  rocks: number;
}

interface TreeRecord {
  dir: Vector3;
  scale: number;
  rotation: number;
  type: 'broad' | 'tall' | 'willow';
  tint: Color;
}

interface InstanceRecord {
  dir: Vector3;
  scale: number;
  rotation: number;
  tint: Color;
}

const makeMatrix = (dir: Vector3, scale: number, rotation: number, out = new Matrix4()): Matrix4 => {
  _pos.copy(surfacePointAt(dir, 0.01));
  const normal = terrainNormalAt(dir, _normal);
  _q.setFromUnitVectors(UP, normal);
  const align = new Quaternion().setFromAxisAngle(UP, rotation);
  _q.multiply(align);
  _scale.setScalar(scale);
  out.compose(_pos, _q, _scale);
  return out;
};

const blobGeometry = (r: number, x: number, y: number, z: number, sy = 1): BufferGeometryType => {
  const g = new IcosahedronGeometry(r, 1);
  g.scale(1, sy, 1);
  g.translate(x, y, z);
  return g;
};

const broadCanopy = (): BufferGeometryType => {
  const parts = [
    blobGeometry(1.02, 0, 2.28, 0, 1.05),
    blobGeometry(0.72, -0.78, 1.94, 0.16, 0.9),
    blobGeometry(0.7, 0.72, 2.0, -0.16, 0.92),
    blobGeometry(0.58, 0.2, 2.82, 0.1, 0.9),
    blobGeometry(0.52, -0.3, 2.2, 0.7, 0.9),
  ];
  return mergeGeometries(parts, false) as BufferGeometryType;
};

const tallCanopy = (): BufferGeometryType => {
  const parts = [
    blobGeometry(0.83, 0, 1.9, 0, 1.55),
    blobGeometry(0.64, 0, 2.65, 0, 1.2),
    blobGeometry(0.42, 0, 3.25, 0, 1.15),
  ];
  return mergeGeometries(parts, false) as BufferGeometryType;
};

const willowCanopy = (): BufferGeometryType => {
  const parts: BufferGeometryType[] = [blobGeometry(1.05, 0, 2.25, 0, 0.74)];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const radius = 0.65 + (i % 3) * 0.15;
    const g = new ConeGeometry(0.11, 1.5 + (i % 4) * 0.2, 5, 1, true);
    g.rotateX(Math.PI);
    g.translate(Math.cos(a) * radius, 1.58, Math.sin(a) * radius);
    parts.push(g);
  }
  return mergeGeometries(parts, false) as BufferGeometryType;
};

const trunkGeometry = (height: number, r0: number, r1: number): BufferGeometryType => {
  const parts: BufferGeometryType[] = [];
  const trunk = new CylinderGeometry(r1 * 0.62, r0, height, 6, 1);
  trunk.translate(0, height / 2, 0);
  parts.push(trunk);
  for (let i = 0; i < 3; i++) {
    const branch = new CylinderGeometry(r1 * 0.28, r1 * 0.42, height * 0.58, 5, 1);
    branch.rotateZ((i - 1) * 0.55);
    branch.rotateY(i * 2.1);
    branch.translate((i - 1) * 0.24, height * 0.82, i === 1 ? 0.18 : -0.14);
    parts.push(branch);
  }
  return mergeGeometries(parts, false) as BufferGeometryType;
};

const bladeGeometry = (): BufferGeometryType => {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rng = new Rng(17);
  let vertex = 0;
  for (let b = 0; b < 4; b++) {
    const angle = (b / 4) * Math.PI * 2 + rng.range(-0.38, 0.38);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const ox = c * rng.range(0.015, 0.055);
    const oz = s * rng.range(0.015, 0.055);
    const width = rng.range(0.016, 0.028);
    const height = rng.range(0.2, 0.39);
    const bend = rng.range(-0.045, 0.045);
    const verts = [
      [ox - width * c, 0, oz - width * s],
      [ox + width * c, 0, oz + width * s],
      [ox + width * 0.16 * c + bend, height, oz + width * 0.16 * s + bend * 0.4],
      [ox + width * 0.08 * c + bend, height * 0.62, oz + width * 0.08 * s + bend * 0.2],
    ];
    // A tapered quad, bent halfway up: 2 triangles.
    for (const [x, y, z] of [verts[0], verts[1], verts[2], verts[3]]) {
      positions.push(x, y, z);
      uvs.push(0.5, y / height);
    }
    indices.push(vertex, vertex + 1, vertex + 3, vertex + 1, vertex + 2, vertex + 3);
    vertex += 4;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
};

const flowerGeometry = (): BufferGeometryType => {
  const parts: BufferGeometryType[] = [];
  const stem = new CylinderGeometry(0.008, 0.012, 0.33, 4, 1);
  stem.translate(0, 0.165, 0);
  parts.push(stem);
  for (let i = 0; i < 5; i++) {
    const petal = new CircleGeometry(0.075, 5);
    petal.scale(1, 1.4, 1);
    petal.rotateX(-Math.PI / 2.8);
    petal.rotateY((i / 5) * Math.PI * 2);
    petal.translate(Math.cos((i / 5) * Math.PI * 2) * 0.055, 0.34, Math.sin((i / 5) * Math.PI * 2) * 0.055);
    parts.push(petal);
  }
  const centre = new SphereGeometry(0.04, 6, 4);
  centre.translate(0, 0.34, 0);
  parts.push(centre);
  return mergeGeometries(parts, false) as BufferGeometryType;
};

const waterVertex = /* glsl */ `
  attribute float edge;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vEdge;
  #include <fog_pars_vertex>
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vEdge = edge;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const waterFragment = /* glsl */ `
  uniform float uTime;
  uniform vec3 uShallow;
  uniform vec3 uDeep;
  uniform vec3 uSky;
  uniform vec3 uSunDir;
  uniform float uOpacity;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vEdge;
  #include <fog_pars_fragment>
  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorld);
    vec3 n = normalize(vNormal + vec3(
      sin(vWorld.x * 2.7 + uTime * 0.8) * 0.035,
      0.0,
      cos(vWorld.z * 3.1 - uTime * 0.65) * 0.035));
    float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 2.4);
    float ripple = sin(vWorld.x * 4.0 + uTime * 1.1) * cos(vWorld.z * 3.4 - uTime * 0.7);
    float ripple2 = sin((vWorld.x + vWorld.z) * 8.0 - uTime * 1.8) * 0.35;
    vec3 col = mix(uDeep, uShallow, smoothstep(-0.8, 0.8, ripple + ripple2));
    col = mix(col, uSky, fresnel * 0.62);
    vec3 h = normalize(uSunDir + viewDir);
    float spec = pow(max(dot(n, h), 0.0), 90.0);
    col += vec3(1.0, 0.88, 0.70) * spec * 0.8;
    float shine = pow(max(sin(vWorld.x * 3.5 + uTime * 0.6) * cos(vWorld.z * 4.1 + uTime * 0.4), 0.0), 14.0);
    col += vec3(0.9, 0.8, 0.6) * shine * 0.08;
    float alpha = smoothstep(1.02, 0.78, vEdge) * uOpacity;
    gl_FragColor = vec4(col, alpha);
    #include <fog_fragment>
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const atmosphereVertex = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vNormalW;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const atmosphereFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uStrength;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorld);
    float rim = pow(1.0 - abs(dot(viewDir, normalize(vNormalW))), 3.4);
    float below = smoothstep(0.2, -0.4, normalize(vWorld).y);
    gl_FragColor = vec4(uColor, rim * uStrength * (0.45 + below * 0.4));
  }
`;

export class PlanetWorld {
  readonly group = new Group();
  readonly colliders: { dir: Vector3; radius: number }[] = [];
  readonly pond: PondView;
  readonly floraCounts: FloraCounts = { trees: 0, grass: 0, flowers: 0, rocks: 0 };
  private windMaterials: ShaderMaterial[] = [];
  private standardWind: MeshStandardMaterial[] = [];
  private windUniforms: { value: number }[] = [];
  private butterflies: Mesh[] = [];
  private butterflyCenters: Vector3[] = [];
  private time = 0;
  private quality: 'high' | 'balanced' | 'low';

  constructor(quality: 'high' | 'balanced' | 'low') {
    this.quality = quality;
    this.pond = {
      center: PLACES.pond.dir.clone(),
      radius: POND_RADIUS,
      surfaceRadius: POND_SURFACE_RADIUS,
    };

    const terrain = new Mesh(
      createTerrainGeometry(quality === 'high' ? 40 : quality === 'balanced' ? 30 : 22),
      new MeshStandardMaterial({
        vertexColors: true,
        map: terrainWash(),
        roughness: 0.98,
        metalness: 0,
        flatShading: true,
      }),
    );
    terrain.receiveShadow = true;
    terrain.castShadow = false;
    terrain.name = 'B-612 terrain';
    this.group.add(terrain);

    this.buildPaths();
    this.buildPond();
    this.buildTrees(quality === 'low' ? 14 : quality === 'balanced' ? 22 : 30);
    this.buildBushes(quality === 'low' ? 8 : 18);
    this.buildGrass(quality === 'high' ? 14000 : quality === 'balanced' ? 7600 : 4800);
    this.buildFlowers(quality === 'high' ? 480 : quality === 'balanced' ? 260 : 90);
    this.buildRocks(quality === 'high' ? 34 : 20);
    this.buildReeds(quality === 'high' ? 260 : 130);
    this.buildAtmosphere();
    this.buildDock();
    this.buildMeadowFlora();
    this.buildButterflies();
  }

  private buildPaths(): void {
    const points: [string, string][] = [
      ['rose', 'pond'],
      ['pond', 'fox'],
      ['fox', 'baobabs'],
      ['baobabs', 'volcanoA'],
      ['volcanoA', 'volcanoB'],
      ['volcanoB', 'lamp'],
      ['lamp', 'lookout'],
      ['lookout', 'rose'],
    ];
    const geos: BufferGeometryType[] = [];
    for (const [a, b] of points) {
      let from = PLACES[a as keyof typeof PLACES].dir;
      let to = PLACES[b as keyof typeof PLACES].dir;
      if (a === 'pond') from = slerpDir(PLACES.pond.dir, PLACES.rose.dir, POND_ANGLE * 1.15);
      if (b === 'pond') to = slerpDir(PLACES.pond.dir, PLACES.fox.dir, POND_ANGLE * 1.15);
      const geo = createPathGeometry(from, to, a === 'rose' || b === 'rose' ? 0.48 : 0.38, 56, 0.07);
      geos.push(geo);
    }
    const merged = mergeGeometries(geos, false) as BufferGeometryType;
    const material = new MeshStandardMaterial({
      color: new Color('#ffffff'),
      map: pathTexture(),
      roughness: 1,
      metalness: 0,
      flatShading: false,
      transparent: true,
      alphaTest: 0.035,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const path = new Mesh(merged, material);
    path.receiveShadow = true;
    path.name = 'footpaths';
    this.group.add(path);
    for (const g of geos) g.dispose();
  }

  private buildPond(): void {
    const segments = 42;
    const rings = 10;
    const { north, east } = tangentBasis(PLACES.pond.dir);
    const positions: number[] = [];
    const normals: number[] = [];
    const edges: number[] = [];
    const indices: number[] = [];

    positions.push(
      PLACES.pond.dir.x * POND_SURFACE_RADIUS,
      PLACES.pond.dir.y * POND_SURFACE_RADIUS,
      PLACES.pond.dir.z * POND_SURFACE_RADIUS,
    );
    normals.push(PLACES.pond.dir.x, PLACES.pond.dir.y, PLACES.pond.dir.z);
    edges.push(0);

    for (let r = 1; r <= rings; r++) {
      const radius = (r / rings) * POND_RADIUS;
      const angle = (radius / PLANET_RADIUS) * 1.0;
      for (let s = 0; s < segments; s++) {
        const a = (s / segments) * Math.PI * 2;
        const dir = PLACES.pond.dir
          .clone()
          .addScaledVector(east, Math.sin(a) * Math.tan(angle))
          .addScaledVector(north, Math.cos(a) * Math.tan(angle))
          .normalize();
        const point = dir.multiplyScalar(POND_SURFACE_RADIUS);
        positions.push(point.x, point.y, point.z);
        normals.push(PLACES.pond.dir.x, PLACES.pond.dir.y, PLACES.pond.dir.z);
        edges.push(r / rings);
      }
    }

    for (let s = 0; s < segments; s++) {
      indices.push(0, 1 + ((s + 1) % segments), 1 + s);
    }
    for (let r = 1; r < rings; r++) {
      const base = 1 + (r - 1) * segments;
      const next = 1 + r * segments;
      for (let s = 0; s < segments; s++) {
        const s1 = (s + 1) % segments;
        indices.push(base + s, base + s1, next + s);
        indices.push(base + s1, next + s1, next + s);
      }
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
    geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edges), 1));
    geometry.setIndex(indices);
    geometry.computeBoundingSphere();

    const material = new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uShallow: { value: new Color('#8ebfba') },
        uDeep: { value: new Color('#315f69') },
        uSky: { value: new Color('#e5c8b0') },
        uSunDir: { value: new Vector3(0.4, 0.6, 0.2) },
        uOpacity: { value: 0.84 },
        fogColor: { value: new Color('#d7c6b4') },
        fogDensity: { value: 0.0095 },
      },
      vertexShader: waterVertex,
      fragmentShader: waterFragment,
      transparent: true,
      depthWrite: false,
      fog: true,
      side: DoubleSide,
    });
    this.windMaterials.push(material);
    const water = new Mesh(geometry, material);
    water.renderOrder = 2;
    water.name = 'mirror pond';
    this.group.add(water);
    this.colliders.push({ dir: PLACES.pond.dir.clone(), radius: POND_RADIUS * 0.9 });

    // lily pads
    const padGeo = new CircleGeometry(0.24, 9, 0.24, Math.PI * 2 - 0.42);
    const padMat = standard('#6f8f65', { roughness: 0.8 });
    const padGroup = new Group();
    const rng = new Rng(881);
    for (let i = 0; i < 11; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(0.5, 1.55);
      const dir = PLACES.pond.dir
        .clone()
        .addScaledVector(east, Math.sin(a) * (r / PLANET_RADIUS))
        .addScaledVector(north, Math.cos(a) * (r / PLANET_RADIUS))
        .normalize();
      const pad = new Mesh(padGeo, padMat);
      pad.position.copy(dir).multiplyScalar(POND_SURFACE_RADIUS + 0.012);
      pad.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), dir);
      pad.rotateZ(rng.range(0, Math.PI * 2));
      const s = rng.range(0.6, 1.15);
      pad.scale.setScalar(s);
      padGroup.add(pad);
    }
    this.group.add(padGroup);

    // shoreline stones
    const stoneGeo = new DodecahedronGeometry(0.2, 0);
    const stoneMat = standard('#9e9485');
    const rngStone = new Rng(991);
    for (let i = 0; i < 16; i++) {
      const a = rngStone.range(0, Math.PI * 2);
      const dir = PLACES.pond.dir
        .clone()
        .addScaledVector(east, Math.sin(a) * ((POND_RADIUS + 0.3) / PLANET_RADIUS))
        .addScaledVector(north, Math.cos(a) * ((POND_RADIUS + 0.3) / PLANET_RADIUS))
        .normalize();
      const stone = new Mesh(stoneGeo, stoneMat);
      stone.position.copy(surfacePointAt(dir, 0.02));
      stone.quaternion.setFromUnitVectors(UP, terrainNormalAt(dir));
      stone.scale.set(rngStone.range(0.6, 1.5), rngStone.range(0.3, 0.6), rngStone.range(0.7, 1.2));
      stone.rotation.y = rngStone.range(0, 6);
      this.group.add(stone);
    }
  }

  private findSpots(count: number, seed: number, minSpacing: number, filter?: (dir: Vector3) => boolean): Vector3[] {
    const rng = new Rng(seed);
    const spots: Vector3[] = [];
    const blocked = ALL_PLACES.map((p) => p.dir);
    for (let attempt = 0; attempt < count * 90 && spots.length < count; attempt++) {
      const lat = Math.asin(rng.range(-1, 1));
      const lon = rng.range(0, Math.PI * 2);
      const dir = new Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)).normalize();
      if (angularDistance(dir, PLACES.pond.dir) < 0.16) continue;
      if (heightNormalizedAt(dir) < 0.3 || heightNormalizedAt(dir) > 1.03) continue;
      if (slopeAt(dir) > 0.75) continue;
      let nearPlace = false;
      for (const p of blocked) {
        if (angularDistance(dir, p) < 0.12) {
          nearPlace = true;
          break;
        }
      }
      if (nearPlace) continue;
      if (spots.some((s) => angularDistance(dir, s) * PLANET_RADIUS < minSpacing)) continue;
      if (filter && !filter(dir)) continue;
      spots.push(dir);
    }
    return spots;
  }

  private buildTrees(count: number): void {
    const records: TreeRecord[] = [];
    const rng = new Rng(712);
    const start = PLACES.start.dir;
    const rose = PLACES.rose.dir;
    const axis = rose.clone().sub(start);
    const sightBlocked = (dir: Vector3): boolean => {
      const t = clamp(dir.clone().sub(start).dot(axis) / Math.max(0.0001, axis.lengthSq()), -0.15, 1.15);
      const closest = start.clone().addScaledVector(axis, t).normalize();
      return angularDistance(dir, closest) < 0.09;
    };
    const treeSpots = this.findSpots(count, 888, 2.5, (dir) => !sightBlocked(dir));
    for (const dir of treeSpots) {
      const lat = Math.asin(dir.y);
      const nearPond = angularDistance(dir, PLACES.pond.dir) < 0.27;
      const type: TreeRecord['type'] = nearPond ? 'willow' : rng.chance(0.36) ? 'tall' : 'broad';
      const tint = new Color(type === 'willow' ? '#a9b477' : type === 'tall' ? '#68845f' : '#78975f');
      tint.offsetHSL(rng.range(-0.02, 0.02), rng.range(-0.03, 0.03), rng.range(-0.04, 0.045));
      records.push({
        dir,
        scale: rng.range(type === 'broad' ? 1.0 : 0.9, type === 'broad' ? 1.62 : 1.4),
        rotation: rng.range(0, Math.PI * 2),
        type,
        tint,
      });
      void lat;
    }

    const trunkMat = standard('#705c48', { roughness: 0.96 });
    const leafMat = standard('#ffffff', { roughness: 0.92 });

    for (const type of ['broad', 'tall', 'willow'] as const) {
      const list = records.filter((r) => r.type === type);
      if (!list.length) continue;
      const trunkGeo = trunkGeometry(type === 'willow' ? 1.8 : 2.0, 0.24, 0.17);
      const canopyGeo = type === 'broad' ? broadCanopy() : type === 'tall' ? tallCanopy() : willowCanopy();
      const trunks = new InstancedMesh(trunkGeo, trunkMat, list.length);
      const canopies = new InstancedMesh(canopyGeo, leafMat, list.length);
      trunks.castShadow = true;
      trunks.receiveShadow = true;
      canopies.castShadow = true;
      canopies.receiveShadow = true;
      trunks.frustumCulled = false;
      canopies.frustumCulled = false;
      for (let i = 0; i < list.length; i++) {
        const record = list[i];
        const matrix = makeMatrix(record.dir, record.scale, record.rotation);
        trunks.setMatrixAt(i, matrix);
        canopies.setMatrixAt(i, matrix);
        canopies.setColorAt(i, record.tint);
      }
      trunks.instanceMatrix.needsUpdate = true;
      canopies.instanceMatrix.needsUpdate = true;
      if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;

      const ink = new MeshBasicMaterial({
        color: new Color('#26352f'),
        side: BackSide,
        transparent: true,
        opacity: 0.42,
        depthWrite: true,
      });
      const outlineTrunks = new InstancedMesh(trunkGeo, ink, list.length);
      const outlineCanopies = new InstancedMesh(canopyGeo, ink, list.length);
      outlineTrunks.frustumCulled = false;
      outlineCanopies.frustumCulled = false;
      for (let i = 0; i < list.length; i++) {
        const base = makeMatrix(list[i].dir, list[i].scale * 1.032, list[i].rotation);
        outlineTrunks.setMatrixAt(i, base);
        outlineCanopies.setMatrixAt(i, base);
      }
      outlineTrunks.instanceMatrix.needsUpdate = true;
      outlineCanopies.instanceMatrix.needsUpdate = true;
      this.group.add(outlineTrunks, outlineCanopies, trunks, canopies);
      this.colliders.push({ dir: list[0].dir.clone(), radius: 0.5 });
    }
    if (records.length) {
      const shadowGeom = new CircleGeometry(1, 20);
      const shadowMat = new MeshBasicMaterial({
        map: softPuff(),
        color: new Color('#1b2a20'),
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const shadows = new InstancedMesh(shadowGeom, shadowMat, records.length);
      shadows.frustumCulled = false;
      shadows.renderOrder = 2;
      const q = new Quaternion();
      for (let i = 0; i < records.length; i++) {
        const record = records[i];
        const position = surfacePointAt(record.dir, 0.035);
        const normal = terrainNormalAt(record.dir);
        q.setFromUnitVectors(new Vector3(0, 0, 1), normal);
        const matrix = new Matrix4().compose(position, q, new Vector3(2.7 * record.scale, 2.7 * record.scale, 1));
        shadows.setMatrixAt(i, matrix);
      }
      shadows.instanceMatrix.needsUpdate = true;
      this.group.add(shadows);
    }
    this.floraCounts.trees = records.length;
  }

  private buildBushes(count: number): void {
    const rng = new Rng(1201);
    const spots = this.findSpots(count, 1202, 0.9);
    const geo = new IcosahedronGeometry(0.42, 1);
    geo.scale(1, 0.7, 1);
    geo.translate(0, 0.28, 0);
    const mat = standard('#ffffff', { roughness: 0.92 });
    const bush = new InstancedMesh(geo, mat, spots.length);
    bush.castShadow = true;
    bush.receiveShadow = true;
    bush.frustumCulled = false;
    for (let i = 0; i < spots.length; i++) {
      const matrix = makeMatrix(spots[i], rng.range(0.6, 1.35), rng.range(0, Math.PI * 2));
      bush.setMatrixAt(i, matrix);
      const tint = new Color('#7f986b');
      tint.offsetHSL(rng.range(-0.03, 0.03), rng.range(-0.03, 0.05), rng.range(-0.04, 0.06));
      bush.setColorAt(i, tint);
    }
    if (bush.instanceColor) bush.instanceColor.needsUpdate = true;
    this.group.add(bush);
  }

  private buildGrass(count: number): void {
    const rng = new Rng(518);
    const geo = bladeGeometry();
    const mat = standard('#ffffff', { roughness: 0.98, emissive: '#26331f', emissiveIntensity: 0.42 });
    mat.side = DoubleSide;
    const timeUniform = { value: 0 };
    this.windUniforms.push(timeUniform);
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = timeUniform;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float wind = sin(uWindTime * 1.2 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4);
          transformed.x += wind * 0.035 * max(position.y, 0.0);
          transformed.z += cos(uWindTime * 0.9 + instanceMatrix[3].x * 0.5) * 0.02 * max(position.y, 0.0);`,
        );
    };
    this.standardWind.push(mat);
    const spots: InstanceRecord[] = [];
    for (let attempt = 0; attempt < count * 7 && spots.length < count; attempt++) {
      const lat = Math.asin(rng.range(-1, 1));
      const lon = rng.range(0, Math.PI * 2);
      const dir = new Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)).normalize();
      if (angularDistance(dir, PLACES.pond.dir) < POND_ANGLE * 1.18) continue;
      if (heightNormalizedAt(dir) < 0.22 || heightNormalizedAt(dir) > 1.08) continue;
      if (slopeAt(dir) > 0.9) continue;
      const tint = new Color('#b3c487');
      tint.offsetHSL(rng.range(-0.05, 0.03), rng.range(-0.04, 0.04), rng.range(-0.06, 0.08));
      spots.push({ dir, scale: rng.range(0.55, 1.35), rotation: rng.range(0, Math.PI * 2), tint });
    }
    const grass = new InstancedMesh(geo, mat, spots.length);
    grass.receiveShadow = true;
    grass.castShadow = false;
    grass.frustumCulled = false;
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      const matrix = makeMatrix(s.dir, s.scale, s.rotation);
      grass.setMatrixAt(i, matrix);
      grass.setColorAt(i, s.tint);
    }
    if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
    this.group.add(grass);
    this.floraCounts.grass = spots.length;
  }

  private buildFlowers(count: number): void {
    const rng = new Rng(326);
    const spots = this.findSpots(count, 327, 0.22);
    const geo = flowerGeometry();
    const mat = standard('#ffffff', { roughness: 0.85 });
    mat.side = DoubleSide;
    const flowers = new InstancedMesh(geo, mat, spots.length);
    flowers.castShadow = false;
    flowers.receiveShadow = true;
    flowers.frustumCulled = false;
    const colors = ['#e8cfa3', '#e4b3ad', '#d9c2d9', '#f0dcc0', '#bcc99a'];
    for (let i = 0; i < spots.length; i++) {
      const matrix = makeMatrix(spots[i], rng.range(0.65, 1.35), rng.range(0, Math.PI * 2));
      flowers.setMatrixAt(i, matrix);
      const tint = new Color(colors[i % colors.length]);
      tint.offsetHSL(rng.range(-0.02, 0.02), 0, rng.range(-0.03, 0.04));
      flowers.setColorAt(i, tint);
    }
    if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
    this.group.add(flowers);
    this.floraCounts.flowers = spots.length;
  }

  private buildRocks(count: number): void {
    const rng = new Rng(919);
    const spots = this.findSpots(count, 920, 1.1);
    const geo = new DodecahedronGeometry(0.5, 0);
    const mat = standard('#a39785', { roughness: 0.95 });
    const rocks = new InstancedMesh(geo, mat, spots.length);
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    rocks.frustumCulled = false;
    for (let i = 0; i < spots.length; i++) {
      const dir = spots[i];
      const matrix = makeMatrix(dir, rng.range(0.35, 1.25), rng.range(0, 6.28));
      const s = rng.range(0.5, 1.2);
      matrix.scale(new Vector3(s, s * rng.range(0.3, 0.75), s * rng.range(0.6, 1.2)));
      rocks.setMatrixAt(i, matrix);
      const tint = new Color('#a79b89');
      tint.offsetHSL(rng.range(-0.02, 0.02), 0, rng.range(-0.05, 0.04));
      rocks.setColorAt(i, tint);
    }
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    this.group.add(rocks);
    this.floraCounts.rocks = spots.length;
  }

  private buildReeds(count: number): void {
    const rng = new Rng(177);
    const geo = new CylinderGeometry(0.012, 0.02, 0.85, 4, 1, true);
    geo.translate(0, 0.42, 0);
    const mat = standard('#7d8f62', { roughness: 1 });
    mat.side = DoubleSide;
    const reeds = new InstancedMesh(geo, mat, count);
    const { north, east } = tangentBasis(PLACES.pond.dir);
    for (let i = 0; i < count; i++) {
      const a = rng.range(0, Math.PI * 2);
      const radius = POND_RADIUS + rng.range(0.02, 0.52);
      const dir = PLACES.pond.dir
        .clone()
        .addScaledVector(east, Math.sin(a) * (radius / PLANET_RADIUS))
        .addScaledVector(north, Math.cos(a) * (radius / PLANET_RADIUS))
        .normalize();
      const matrix = makeMatrix(dir, rng.range(0.4, 1.1), rng.range(0, 6.28));
      reeds.setMatrixAt(i, matrix);
      const tint = new Color('#8a9d69');
      tint.offsetHSL(rng.range(-0.02, 0.03), 0, rng.range(-0.04, 0.05));
      reeds.setColorAt(i, tint);
    }
    if (reeds.instanceColor) reeds.instanceColor.needsUpdate = true;
    reeds.frustumCulled = false;
    reeds.receiveShadow = true;
    this.group.add(reeds);
  }

  private buildDock(): void {
    const { north, east } = tangentBasis(PLACES.pond.dir);
    const dir = PLACES.pond.dir
      .clone()
      .addScaledVector(east, (POND_RADIUS + 0.55) / PLANET_RADIUS)
      .normalize();
    const group = new Group();
    group.position.copy(surfacePointAt(dir, 0.02));
    group.quaternion.setFromUnitVectors(UP, terrainNormalAt(dir));
    group.rotateY(0.18);
    const wood = standard('#8b7056', { roughness: 0.9 });
    for (let i = 0; i < 5; i++) {
      const plank = new Mesh(new PlaneGeometry(0.9, 0.16), wood);
      plank.rotation.x = -Math.PI / 2;
      plank.position.set(0, 0.1, -i * 0.17);
      group.add(plank);
    }
    for (const x of [-0.44, 0.44]) {
      const post = new Mesh(new CylinderGeometry(0.035, 0.045, 0.42, 5), wood);
      post.position.set(x, 0.2, 0.05);
      group.add(post);
    }
    this.group.add(group);
  }

  private buildMeadowFlora(): void {
    const rng = new Rng(2407);
    const centers = [PLACES.start.dir, PLACES.rose.dir, PLACES.fox.dir];
    const numFlowers = this.quality === 'high' ? 620 : this.quality === 'balanced' ? 340 : 220;
    const flowers: BufferGeometryType[] = [];
    const stem = new CylinderGeometry(0.008, 0.014, 0.34, 4, 1);
    stem.translate(0, 0.17, 0);
    flowers.push(stem);
    for (let p = 0; p < 7; p++) {
      const petal = new CircleGeometry(0.058, 6);
      petal.scale(1, 1.5, 1);
      petal.rotateX(-Math.PI / 2.6);
      petal.rotateY((p / 7) * Math.PI * 2);
      petal.translate(Math.cos((p / 7) * Math.PI * 2) * 0.045, 0.345, Math.sin((p / 7) * Math.PI * 2) * 0.045);
      flowers.push(petal);
    }
    const heart = new SphereGeometry(0.032, 6, 4);
    heart.translate(0, 0.35, 0);
    flowers.push(heart);
    const cosmosGeo = mergeGeometries(flowers, false) as BufferGeometryType;
    cosmosGeo.rotateX(0.14);
    const mat = standard('#ffffff', { roughness: 0.82 });
    mat.side = DoubleSide;
    const mesh = new InstancedMesh(cosmosGeo, mat, numFlowers);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    const colors = ['#f1d58f', '#e59a93', '#cba9c9', '#f4e9cf', '#b7c47a', '#e0a65f', '#e9b7a3', '#d5c77f'];
    const dummy = new Object3D();
    let n = 0;
    for (let attempt = 0; attempt < numFlowers * 12 && n < numFlowers; attempt++) {
      const center = centers[attempt % centers.length];
      const { north, east } = tangentBasis(center);
      const a = rng.range(0, Math.PI * 2);
      const radius = rng.range(0.055, 0.32);
      const dir = center
        .clone()
        .addScaledVector(east, Math.sin(a) * Math.tan(radius))
        .addScaledVector(north, Math.cos(a) * Math.tan(radius))
        .normalize();
      if (angularDistance(dir, PLACES.pond.dir) < POND_ANGLE * 1.25) continue;
      if (heightNormalizedAt(dir) < 0.25 || slopeAt(dir) > 0.8) continue;
      if (angularDistance(dir, PLACES.rose.dir) < 0.075) continue;
      if (angularDistance(dir, PLACES.start.dir) < 0.07) continue;
      const s = rng.range(0.42, 0.9);
      const matrix = makeMatrix(dir, s, rng.range(0, 6.28));
      mesh.setMatrixAt(n, matrix);
      const tint = new Color(colors[n % colors.length]);
      tint.offsetHSL(rng.range(-0.015, 0.015), 0.08, rng.range(-0.03, 0.04));
      mesh.setColorAt(n, tint);
      n++;
    }
    mesh.count = n;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.group.add(mesh);

    // low clover: fills the close-up ground without another tall layer
    const cloverParts: BufferGeometryType[] = [];
    for (let l = 0; l < 4; l++) {
      const leaf = new CircleGeometry(0.034, 5);
      leaf.rotateX(-Math.PI / 2);
      leaf.rotateY((l / 4) * Math.PI * 2);
      leaf.translate(Math.cos((l / 4) * Math.PI * 2) * 0.032, 0.012, Math.sin((l / 4) * Math.PI * 2) * 0.032);
      cloverParts.push(leaf);
    }
    const cloverGeo = mergeGeometries(cloverParts, false) as BufferGeometryType;
    const cloverMat = standard('#799069', { roughness: 1 });
    cloverMat.side = DoubleSide;
    const clover = new InstancedMesh(cloverGeo, cloverMat, this.quality === 'low' ? 380 : 900);
    clover.frustumCulled = false;
    clover.receiveShadow = true;
    let cn = 0;
    const cloverCenters = [PLACES.start.dir, PLACES.rose.dir, PLACES.fox.dir];
    for (let attempt = 0; attempt < 7000 && cn < clover.count; attempt++) {
      const center = cloverCenters[attempt % cloverCenters.length];
      const { north, east } = tangentBasis(center);
      const a = rng.range(0, Math.PI * 2);
      const radius = rng.range(0.03, 0.24);
      const dir = center
        .clone()
        .addScaledVector(east, Math.sin(a) * Math.tan(radius))
        .addScaledVector(north, Math.cos(a) * Math.tan(radius))
        .normalize();
      if (angularDistance(dir, PLACES.pond.dir) < POND_ANGLE * 1.2) continue;
      if (heightNormalizedAt(dir) < 0.25 || slopeAt(dir) > 0.85) continue;
      clover.setMatrixAt(cn, makeMatrix(dir, rng.range(0.4, 0.9), rng.range(0, 6.28)));
      cn++;
    }
    clover.count = cn;
    this.group.add(clover);

    // three oversized tufts in the near foreground frame the camera
    const tuftMat = standard('#a3b879', { roughness: 0.95, emissive: '#28351f', emissiveIntensity: 0.35 });
    tuftMat.side = DoubleSide;
    const tuftGeo = bladeGeometry();
    for (let i = 0; i < 5; i++) {
      const center = i < 3 ? PLACES.start.dir : PLACES.rose.dir;
      const { north, east } = tangentBasis(center);
      const a = (i / 5) * Math.PI * 2 + 0.6;
      const dir = center
        .clone()
        .addScaledVector(east, Math.sin(a) * 0.045)
        .addScaledVector(north, Math.cos(a) * 0.045)
        .normalize();
      if (angularDistance(dir, PLACES.rose.dir) < 0.04) continue;
      const tuft = new Mesh(tuftGeo, tuftMat);
      tuft.position.copy(surfacePointAt(dir, 0.02));
      tuft.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), terrainNormalAt(dir));
      const s = 1.7 + (i % 3) * 0.35;
      tuft.scale.set(s, s, s);
      tuft.receiveShadow = true;
      this.group.add(tuft);
    }

    // wheat: a small golden field at the edge of the meadow
    const wheatGeo = new BufferGeometry();
    const p: number[] = [];
    for (let s = 0; s < 3; s++) {
      const a = (s / 3) * Math.PI * 2;
      const x = Math.cos(a) * 0.04;
      const z = Math.sin(a) * 0.04;
      p.push(x, 0, z, x, 0.58, z);
    }
    wheatGeo.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
    const wheat = new InstancedMesh(wheatGeo, standard('#c5ad76', { roughness: 0.9 }), 140);
    wheat.frustumCulled = false;
    let wn = 0;
    for (let attempt = 0; attempt < 2200 && wn < 140; attempt++) {
      const center = PLACES.fox.dir;
      const { north, east } = tangentBasis(center);
      const a = rng.range(0, Math.PI * 2);
      const radius = rng.range(0.02, 0.16);
      const dir = center
        .clone()
        .addScaledVector(east, Math.sin(a) * Math.tan(radius))
        .addScaledVector(north, Math.cos(a) * Math.tan(radius))
        .normalize();
      if (heightNormalizedAt(dir) < 0.3 || slopeAt(dir) > 0.8) continue;
      wheat.setMatrixAt(wn, makeMatrix(dir, rng.range(0.8, 1.3), rng.range(0, 6.28)));
      wn++;
    }
    wheat.count = wn;
    this.group.add(wheat);
    void dummy;
  }

  private buildButterflies(): void {
    const rng = new Rng(4901);
    const wingGeoParts: BufferGeometryType[] = [];
    for (const side of [-1, 1]) {
      const wing = new CircleGeometry(0.09, 5);
      wing.rotateX(-Math.PI / 2);
      wing.scale(1.5, 1, 0.8);
      wing.translate(side * 0.1, 0, 0);
      wingGeoParts.push(wing);
    }
    const wingGeo = mergeGeometries(wingGeoParts, false) as BufferGeometryType;
    const colors = ['#f6e5c2', '#eac6b2', '#f0d6dc', '#e8d9a5'];
    for (let i = 0; i < 12; i++) {
      const mat = new MeshBasicMaterial({
        color: new Color(colors[i % colors.length]),
        side: DoubleSide,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const butterfly = new Mesh(wingGeo, mat);
      const center = i < 7 ? PLACES.rose.dir : PLACES.start.dir;
      const { north, east } = tangentBasis(center);
      const a = rng.range(0, Math.PI * 2);
      const dir = center
        .clone()
        .addScaledVector(east, Math.sin(a) * 0.15)
        .addScaledVector(north, Math.cos(a) * 0.15)
        .normalize();
      butterfly.position.copy(surfacePointAt(dir, rng.range(0.6, 1.8)));
      butterfly.rotation.y = rng.range(0, Math.PI * 2);
      butterfly.scale.setScalar(rng.range(0.7, 1.35));
      butterfly.renderOrder = 6;
      this.butterflies.push(butterfly);
      this.butterflyCenters.push(butterfly.position.clone());
      this.group.add(butterfly);
    }
  }

  private buildAtmosphere(): void {
    const mat = new ShaderMaterial({
      uniforms: {
        uColor: { value: new Color('#cfdfdf') },
        uStrength: { value: 0.55 },
      },
      vertexShader: atmosphereVertex,
      fragmentShader: atmosphereFragment,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: 0,
    });
    const glow = new Mesh(new SphereGeometry(PLANET_RADIUS + 0.55, 48, 32), mat);
    glow.frustumCulled = false;
    glow.renderOrder = 3;
    this.group.add(glow);
  }

  update(dt: number, time: number, sunDir: Vector3, skyColor: Color, night: number): void {
    this.time = time;
    for (const mat of this.windMaterials) {
      const uniform = mat.uniforms.uTime;
      if (uniform) uniform.value = time;
      if (mat.uniforms.uSunDir) mat.uniforms.uSunDir.value.copy(sunDir);
      if (mat.uniforms.uSky) mat.uniforms.uSky.value.lerp(skyColor, 0.02);
    }
    for (const uniform of this.windUniforms) uniform.value = time;
    for (let i = 0; i < this.butterflies.length; i++) {
      const butterfly = this.butterflies[i];
      const center = this.butterflyCenters[i];
      const phase = time * 1.7 + i * 1.3;
      butterfly.position.x = center.x + Math.sin(phase * 0.55) * 0.75;
      butterfly.position.y = center.y + Math.sin(phase * 0.9) * 0.3;
      butterfly.position.z = center.z + Math.cos(phase * 0.42) * 0.75;
      butterfly.rotation.y = Math.sin(phase * 0.3) * 1.1;
      butterfly.scale.x = 0.38 + Math.abs(Math.sin(time * 8 + i)) * 1.0;
    }
    void dt;
    void night;
  }

  dispose(): void {
    this.group.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      obj.geometry.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat.dispose();
    });
  }

  /** A few explicit landmarks used by gameplay. */
  getRoseDir(): Vector3 {
    return PLACES.rose.dir;
  }

  getLookoutDir(): Vector3 {
    return PLACES.lookout.dir;
  }

  /** Build a soft ground ring used to stage the ending. */
  createStarlightRing(): Group {
    const group = new Group();
    const ring = new Mesh(
      new TorusGeometry(1.7, 0.018, 4, 80),
      new MeshStandardMaterial({ color: new Color('#f1d69f'), emissive: new Color('#e8bd70'), emissiveIntensity: 1.2 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.08;
    group.add(ring);
    return group;
  }
}
