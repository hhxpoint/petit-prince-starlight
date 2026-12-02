import {
  AdditiveBlending,
  BoxGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  Quaternion,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
} from 'three';
import { clamp, smoothstep } from '../core/math';
import { Rng } from '../core/rng';
import type { Progress } from '../game/progress';
import { PLACES, PLANET_RADIUS, angularDistance, slerpDir, tangentBasis } from './layout';
import { COLORS, outline, standard } from './materials';
import {
  POND_RADIUS,
  POND_SURFACE_RADIUS,
  surfacePointAt,
  terrainNormalAt,
} from './terrain';
import { Fox } from './characters';
import { softPuff, starSprite } from './textures';

const UP = new Vector3(0, 1, 0);

export type LandmarkKind =
  | 'rose'
  | 'baobab'
  | 'volcano'
  | 'lamp'
  | 'fox'
  | 'lamplighter'
  | 'merchant'
  | 'king'
  | 'relic';

export interface LandmarkTarget {
  id: string;
  kind: LandmarkKind;
  index: number;
  root: Group;
  marker: SparkMarker;
  radius: number;
  baseLabel: string;
  active: boolean;
}

const alignToGround = (group: Group, dir: Vector3, lift = 0.02): void => {
  group.position.copy(surfacePointAt(dir, lift));
  group.quaternion.setFromUnitVectors(UP, terrainNormalAt(dir));
};

/** A small, diegetic wisp that marks a place that still wants attention. */
export class SparkMarker {
  readonly group = new Group();
  private sprite: Sprite;
  private beam: Mesh;
  private ring: Mesh;
  private baseY: number;
  private color: Color;
  private visible = true;
  private time = 0;
  private scale: number;

  constructor(color = '#efd39a', height = 2.0, scale = 1) {
    this.baseY = height;
    this.scale = scale;
    this.color = new Color(color);
    const material = new SpriteMaterial({
      map: starSprite(),
      color: this.color,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.sprite = new Sprite(material);
    this.sprite.position.y = height;
    this.sprite.scale.setScalar(0.3 * scale);
    this.sprite.renderOrder = 15;
    this.group.add(this.sprite);

    const beamMat = new MeshBasicMaterial({
      color: this.color,
      transparent: true,
      opacity: 0.045,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      fog: false,
    });
    this.beam = new Mesh(new CylinderGeometry(0.014, 0.065, height, 6, 1, true), beamMat);
    this.beam.position.y = height / 2;
    this.beam.renderOrder = 14;
    this.group.add(this.beam);

    const ringMat = new MeshBasicMaterial({
      color: this.color,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: AdditiveBlending,
      fog: false,
    });
    this.ring = new Mesh(new TorusGeometry(0.56 * scale, 0.012, 3, 36), ringMat);
    this.ring.rotation.x = Math.PI / 2;
    this.ring.position.y = 0.04;
    this.ring.renderOrder = 14;
    this.group.add(this.ring);
    this.group.renderOrder = 15;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.group.visible = visible;
  }

  update(dt: number, time: number, dim = false): void {
    if (!this.visible) return;
    this.time = time;
    this.sprite.position.y = this.baseY + Math.sin(time * 1.4) * 0.09;
    const pulse = 0.84 + Math.sin(time * 2.1) * 0.16;
    this.sprite.scale.setScalar(0.3 * this.scale * pulse);
    (this.sprite.material as SpriteMaterial).opacity = dim ? 0.34 : 0.85;
    (this.beam.material as MeshBasicMaterial).opacity = dim ? 0.025 : 0.075;
    (this.ring.material as MeshBasicMaterial).opacity = dim ? 0.1 : 0.26;
    this.ring.rotation.z += dt * 0.18;
    this.ring.scale.setScalar(1 + Math.sin(time * 1.6) * 0.06);
    void this.color;
  }
}

class SmokePlume {
  readonly group = new Group();
  private puffs: Sprite[] = [];
  private phases: number[] = [];
  private active = true;
  private time = 0;

  constructor(seed: number, count = 6) {
    const rng = new Rng(seed);
    for (let i = 0; i < count; i++) {
      const material = new SpriteMaterial({
        map: softPuff(),
        color: new Color('#b5b3a8'),
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
        fog: true,
      });
      const puff = new Sprite(material);
      const phase = rng.range(0, 1);
      this.phases.push(phase);
      puff.scale.setScalar(rng.range(0.55, 1.2));
      puff.position.set(rng.range(-0.14, 0.14), 0.8, rng.range(-0.1, 0.1));
      this.puffs.push(puff);
      this.group.add(puff);
    }
  }

  setActive(active: boolean): void {
    this.active = active;
  }

  update(dt: number, time: number): void {
    this.time = time;
    for (let i = 0; i < this.puffs.length; i++) {
      const puff = this.puffs[i];
      const phase = (time * 0.06 + this.phases[i]) % 1;
      const y = 0.85 + phase * 2.1;
      puff.position.y = y;
      puff.position.x = Math.sin(time * 0.35 + i) * 0.14 * (1 + phase);
      const s = 0.35 + phase * 1.4;
      puff.scale.setScalar(s);
      puff.material.opacity = this.active ? (1 - phase) * 0.16 : Math.max(0, puff.material.opacity - dt * 0.1);
    }
    this.group.visible = this.active || this.puffs.some((p) => p.material.opacity > 0.002);
    this.group.rotation.y += dt * 0.02;
  }
}

const makePetal = (color: string): Mesh => {
  const geo = new SphereGeometry(0.15, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const material = standard(color, { flat: false, roughness: 0.62 });
  material.side = DoubleSide;
  const petal = new Mesh(geo, material);
  petal.scale.set(1, 0.38, 0.72);
  petal.castShadow = true;
  return petal;
};

export class Landmarks {
  readonly group = new Group();
  readonly targets: LandmarkTarget[] = [];
  readonly fox: Fox;
  readonly foxGroup: Group;
  private roseBloom = new Group();
  private roses: Mesh[] = [];
  private cloche = new Group();
  private clocheMat = new MeshStandardMaterial({
    color: new Color('#dbe5e0'),
    transparent: true,
    opacity: 0.045,
    roughness: 0.06,
    metalness: 0.12,
    side: DoubleSide,
    depthWrite: false,
  });
  private petalBaseScale = 1;
  private waterPulse = 0;
  private roseGlow: Sprite | null = null;
  private roseMemoryLights: Sprite[] = [];
  private wateringCan = new Group();
  private volcanoSmoke: SmokePlume[] = [];
  private volcanoGlow: MeshStandardMaterial[] = [];
  private lampLight!: PointLight;
  private lampFlame!: Sprite;
  private lampGlass!: MeshStandardMaterial;
  private lampLit = false;
  private lampPulse = 0;
  private markers: SparkMarker[] = [];
  private roseMarker!: SparkMarker;
  private lampMarker!: SparkMarker;
  private foxMarker: SparkMarker;
  private time = 0;
  private progress: Progress | null = null;
  private lanternGlass: MeshStandardMaterial[] = [];

  constructor() {
    this.buildRose();
    this.buildBaobabs();
    this.buildVolcanoes();
    this.buildLamp();
    this.buildLookout();

    this.fox = new Fox();
    this.foxGroup = this.fox.group;
    const foxDir = slerpDir(PLACES.fox.dir, PLACES.start.dir, 0.016);
    this.placeOnGround(this.foxGroup, foxDir, 0.02);
    this.foxGroup.rotation.y += 0.8;
    this.group.add(this.foxGroup);
    this.foxMarker = new SparkMarker('#f2c78e', 1.25, 0.85);
    this.foxGroup.add(this.foxMarker.group);
    this.foxMarker.group.position.set(0, 0, 0);
    this.markers.push(this.foxMarker);
    this.targets.push({
      id: 'fox',
      kind: 'fox',
      index: 0,
      root: this.foxGroup,
      marker: this.foxMarker,
      radius: 2.1,
      baseLabel: '和狐狸说说话',
      active: true,
    });
  }

  private placeOnGround(group: Group, dir: Vector3, lift = 0): void {
    group.position.copy(surfacePointAt(dir, lift));
    group.quaternion.setFromUnitVectors(UP, terrainNormalAt(dir));
  }

  private targetRoot(dir: Vector3, lift = 0): Group {
    const group = new Group();
    this.placeOnGround(group, dir, lift);
    this.group.add(group);
    return group;
  }

  private buildRose(): void {
    const root = this.targetRoot(PLACES.rose.dir, 0.03);
    root.scale.setScalar(0.78);
    const stone = standard('#a69a86', { roughness: 0.96 });
    const darkStone = standard('#8b7f6e', { roughness: 0.98 });
    const base = new Mesh(new CylinderGeometry(1.25, 1.4, 0.16, 16), stone);
    base.position.y = 0.02;
    base.receiveShadow = true;
    base.castShadow = true;
    root.add(base);
    const inner = new Mesh(new CylinderGeometry(1.08, 1.12, 0.2, 16), darkStone);
    inner.position.y = 0.09;
    inner.receiveShadow = true;
    root.add(inner);

    this.roseBloom.position.y = 1.18;
    const stemMat = standard('#6f845b', { flat: false, roughness: 0.9 });
    const stem = new Mesh(new CylinderGeometry(0.022, 0.032, 0.95, 6), stemMat);
    stem.position.y = 0.47;
    stem.castShadow = true;
    root.add(stem);
    for (let i = 0; i < 4; i++) {
      const leaf = new Mesh(new SphereGeometry(0.13, 8, 5), standard('#7d966b', { flat: true }));
      leaf.scale.set(0.9, 0.12, 0.4);
      const a = i * 1.8 + 0.6;
      leaf.position.set(Math.cos(a) * 0.16, 0.38 + i * 0.1, Math.sin(a) * 0.16);
      leaf.rotation.set(0.3, -a, 0.55);
      leaf.castShadow = true;
      root.add(leaf);
    }

    const pinks = ['#c97483', '#db8d96', '#e7a6a3', '#b86376'];
    for (let ring = 0; ring < 3; ring++) {
      const count = [8, 6, 4][ring];
      const radius = [0.13, 0.085, 0.04][ring];
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + ring * 0.5;
        const petal = makePetal(pinks[(i + ring) % pinks.length]);
        petal.position.set(Math.cos(a) * radius, 0.06 * ring - 0.015, Math.sin(a) * radius);
        petal.rotation.y = -a + Math.PI / 2;
        petal.rotation.x = 0.55 - ring * 0.18;
        petal.scale.multiplyScalar(1 - ring * 0.14);
        this.roseBloom.add(petal);
        this.roses.push(petal);
      }
    }
    const centre = new Mesh(new IcosahedronGeometry(0.055, 1), standard('#d5a65c', { flat: true, emissive: '#3b2413', emissiveIntensity: 0.2 }));
    centre.position.y = 0.13;
    this.roseBloom.add(centre);
    root.add(this.roseBloom);

    // a low ring of stones and a handful of rose bushes make the garden feel kept
    const border = standard('#948975', { roughness: 0.96 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      if (a > 1.1 && a < 1.9) continue;
      const stone = new Mesh(new DodecahedronGeometry(0.16, 0), border);
      stone.position.set(Math.cos(a) * 1.5, 0.11, Math.sin(a) * 1.5);
      stone.scale.set(1.4, 0.55, 0.9);
      stone.rotation.y = a;
      stone.castShadow = true;
      root.add(stone);
    }
    const bushMat = standard('#6f8a5f', { roughness: 0.92 });
    const blossomMat = standard('#d99298', { roughness: 0.8 });
    for (let b = 0; b < 5; b++) {
      const a = 0.9 + b * 1.15;
      const bush = new Mesh(new IcosahedronGeometry(0.24, 1), bushMat);
      bush.position.set(Math.cos(a) * 1.8, 0.2, Math.sin(a) * 1.8);
      bush.scale.set(1.2, 0.75, 1);
      bush.castShadow = true;
      root.add(bush);
      for (let f = 0; f < 4; f++) {
        const blossom = new Mesh(new IcosahedronGeometry(0.045, 0), blossomMat);
        blossom.position.set(
          Math.cos(a) * 1.8 + Math.cos(f * 1.7) * 0.2,
          0.35 + (f % 2) * 0.08,
          Math.sin(a) * 1.8 + Math.sin(f * 1.7) * 0.2,
        );
        root.add(blossom);
      }
    }
    // a simple wooden bench, turned toward the rose
    const benchWood = standard('#7d644d', { flat: true, roughness: 0.9 });
    const bench = new Group();
    const seat = new Mesh(new BoxGeometry(0.85, 0.08, 0.3), benchWood);
    seat.position.y = 0.38;
    const back = new Mesh(new BoxGeometry(0.85, 0.3, 0.06), benchWood);
    back.position.set(0, 0.56, -0.14);
    bench.add(seat, back);
    for (const x of [-0.3, 0.3]) {
      const leg = new Mesh(new BoxGeometry(0.07, 0.38, 0.24), benchWood);
      leg.position.set(x, 0.19, 0);
      bench.add(leg);
    }
    bench.position.set(-1.8, 0, 0.9);
    bench.rotation.y = 0.7;
    root.add(bench);


    // The glass cloche: faint, cold, and a little too protective.
    const dome = new Mesh(new SphereGeometry(1.15, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), this.clocheMat);
    dome.position.y = 0.16;
    dome.renderOrder = 4;
    this.cloche.add(dome);
    const rim = new Mesh(new TorusGeometry(1.15, 0.026, 5, 40), standard('#b09a72', { roughness: 0.45, metalness: 0.25 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.16;
    this.cloche.add(rim);
    const knob = new Mesh(new SphereGeometry(0.08, 10, 7), standard('#c6ad7d', { roughness: 0.4, metalness: 0.2 }));
    knob.position.y = 1.31;
    this.cloche.add(knob);
    root.add(this.cloche);

    const glow = new Sprite(new SpriteMaterial({
      map: softPuff(),
      color: new Color('#ffd3a0'),
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: AdditiveBlending,
    }));
    glow.position.y = 0.9;
    glow.scale.setScalar(2.1);
    root.add(glow);
    this.roseGlow = glow;

    const memoryColors = ['#91c6d3', '#ffd18a', '#c7a4d8'];
    for (let i = 0; i < 3; i++) {
      const memory = new Sprite(new SpriteMaterial({
        map: softPuff(),
        color: new Color(memoryColors[i]),
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: AdditiveBlending,
      }));
      memory.position.set(Math.cos(i * 2.1) * 0.9, 1.35, Math.sin(i * 2.1) * 0.9);
      memory.scale.setScalar(0.5);
      memory.visible = false;
      root.add(memory);
      this.roseMemoryLights.push(memory);
    }

    this.buildWateringCan();
    this.wateringCan.position.set(1.54, 0.11, 0.48);
    this.wateringCan.rotation.y = -0.4;
    root.add(this.wateringCan);

    this.roseMarker = new SparkMarker('#f0c994', 2.2, 0.8);
    root.add(this.roseMarker.group);
    this.markers.push(this.roseMarker);
    this.targets.push({
      id: 'rose',
      kind: 'rose',
      index: 0,
      root,
      marker: this.roseMarker,
      radius: 2.55,
      baseLabel: '照料玫瑰',
      active: true,
    });
  }

  private buildWateringCan(): void {
    const metal = standard('#786f63', { roughness: 0.5, metalness: 0.32 });
    const body = new Mesh(new CylinderGeometry(0.15, 0.18, 0.28, 10), metal);
    body.position.y = 0.18;
    body.castShadow = true;
    const handle = new Mesh(new TorusGeometry(0.13, 0.018, 5, 12, Math.PI * 1.3), metal);
    handle.position.set(0, 0.35, -0.04);
    handle.rotation.set(0, 0, -0.35);
    const spout = new Mesh(new CylinderGeometry(0.02, 0.035, 0.35, 6), metal);
    spout.rotation.z = Math.PI / 2.5;
    spout.position.set(0.2, 0.3, 0);
    const spoutTip = new Mesh(new ConeGeometry(0.05, 0.12, 6), metal);
    spoutTip.rotation.z = -Math.PI / 2.5;
    spoutTip.position.set(0.32, 0.28, 0);
    this.wateringCan.add(body, handle, spout, spoutTip);
    outline(body, COLORS.deepInk, 0.02, 0.36);
  }

  private buildBigBaobab(x: number, z: number, scale: number, rng: Rng): Group {
    const group = new Group();
    group.position.set(x, 0.02, z);
    const bark = standard('#786350', { flat: true, roughness: 0.98 });
    const barkLight = standard('#8a725d', { flat: true, roughness: 0.98 });
    const leaf = standard('#5f795e', { flat: true, roughness: 0.9 });
    const trunk = new Mesh(new CylinderGeometry(0.34, 0.58, 1.4, 7), bark);
    trunk.position.y = 0.7;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    group.add(trunk);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rng.range(-0.2, 0.2);
      const branch = new Mesh(new CylinderGeometry(0.09, 0.22, 1.1, 5), i % 2 ? bark : barkLight);
      branch.position.set(Math.cos(a) * 0.26, 1.45, Math.sin(a) * 0.26);
      branch.rotation.set(Math.sin(a) * 0.86, 0, Math.cos(a) * 0.86);
      branch.castShadow = true;
      group.add(branch);
      const canopy = new Mesh(new IcosahedronGeometry(0.4, 1), leaf);
      canopy.position.set(Math.cos(a) * 0.85, 1.78, Math.sin(a) * 0.85);
      canopy.scale.set(1.2, 0.6, 1.2);
      canopy.castShadow = true;
      group.add(canopy);
    }
    outline(trunk, COLORS.deepInk, 0.018, 0.35);
    group.scale.setScalar(scale);
    return group;
  }

  private buildBaobabs(): void {
    const root = new Group();
    alignToGround(root, PLACES.baobabs.dir, 0.01);
    this.group.add(root);
    const rng = new Rng(666);
    root.add(this.buildBigBaobab(-2.0, -0.3, 1.05, rng));
    root.add(this.buildBigBaobab(2.1, 0.6, 0.78, rng.fork(3)));
    root.add(this.buildBigBaobab(0.4, 2.0, 0.72, rng.fork(7)));

    const trunkMat = standard('#806a53', { flat: true, roughness: 0.95 });
    const leafMat = standard('#778d63', { flat: true, roughness: 0.9 });
    for (let i = 0; i < 5; i++) {
      const dir = slerpDir(PLACES.baobabs.dir, PLACES.rose.dir, 0.035 + i * 0.008);
      const offset = tangentBasis(PLACES.baobabs.dir);
      const shifted = dir
        .clone()
        .addScaledVector(offset.east, Math.sin(i * 1.9) * 0.025)
        .addScaledVector(offset.north, Math.cos(i * 1.9) * 0.025)
        .normalize();
      const sproutRoot = this.targetRoot(shifted, 0.02);
      const trunk = new Mesh(new CylinderGeometry(0.09, 0.16, 0.56, 6), trunkMat);
      trunk.position.y = 0.28;
      trunk.castShadow = true;
      sproutRoot.add(trunk);
      const roots = new Group();
      for (let r = 0; r < 4; r++) {
        const a = (r / 4) * Math.PI * 2 + 0.4;
        const rootLeg = new Mesh(new CylinderGeometry(0.025, 0.06, 0.48, 5), trunkMat);
        rootLeg.position.set(Math.cos(a) * 0.16, 0.08, Math.sin(a) * 0.16);
        rootLeg.rotation.z = Math.cos(a) * 0.8;
        rootLeg.rotation.x = Math.sin(a) * 0.8;
        roots.add(rootLeg);
      }
      sproutRoot.add(roots);
      for (let l = 0; l < 3; l++) {
        const leaf = new Mesh(new IcosahedronGeometry(0.22, 1), leafMat);
        leaf.position.set(Math.cos(l * 2.1) * 0.14, 0.65 + l * 0.05, Math.sin(l * 2.1) * 0.14);
        leaf.scale.set(1, 0.55, 1);
        leaf.castShadow = true;
        sproutRoot.add(leaf);
      }
      outline(trunk, COLORS.deepInk, 0.02, 0.36);
      const marker = new SparkMarker('#dfc692', 1.35, 0.75);
      sproutRoot.add(marker.group);
      this.markers.push(marker);
      this.targets.push({
        id: `baobab-${i}`,
        kind: 'baobab',
        index: i,
        root: sproutRoot,
        marker,
        radius: 1.8,
        baseLabel: '拔掉猴面包树幼苗',
        active: true,
      });
    }
  }

  private buildVolcano(dir: Vector3, id: string, index: number): void {
    const root = this.targetRoot(dir, 0.01);
    const rock = standard('#82776c', { flat: true, roughness: 0.98 });
    const rockDark = standard('#635d56', { flat: true, roughness: 0.98 });
    const cone = new Mesh(new CylinderGeometry(0.3, 1.35, 1.15, 9, 2), rock);
    cone.position.y = 0.55;
    cone.castShadow = true;
    cone.receiveShadow = true;
    root.add(cone);
    const rim = new Mesh(new TorusGeometry(0.31, 0.065, 5, 16), rockDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.11;
    root.add(rim);
    const craterMat = new MeshStandardMaterial({
      color: new Color('#6c5c4e'),
      emissive: new Color('#9a5d3e'),
      emissiveIntensity: 0.12,
      roughness: 0.9,
      flatShading: true,
    });
    this.volcanoGlow.push(craterMat);
    const crater = new Mesh(new CircleGeometry(0.3, 12), craterMat);
    crater.rotation.x = -Math.PI / 2;
    crater.position.y = 1.13;
    root.add(crater);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + index;
      const boulder = new Mesh(new IcosahedronGeometry(0.17, 0), rockDark);
      boulder.position.set(Math.cos(a) * 0.85, 0.12, Math.sin(a) * 0.85);
      boulder.scale.set(1, 0.6, 0.8);
      boulder.castShadow = true;
      root.add(boulder);
    }
    const smoke = new SmokePlume(840 + index * 7, 6);
    smoke.group.position.y = 1.1;
    root.add(smoke.group);
    this.volcanoSmoke.push(smoke);
    outline(cone, COLORS.deepInk, 0.019, 0.38);
    const marker = new SparkMarker('#e6cd9c', 2.35, 0.9);
    root.add(marker.group);
    this.markers.push(marker);
    this.targets.push({
      id,
      kind: 'volcano',
      index,
      root,
      marker,
      radius: 2.15,
      baseLabel: '清理火山口',
      active: true,
    });
  }

  private buildVolcanoes(): void {
    this.buildVolcano(PLACES.volcanoA.dir, 'volcano-a', 0);
    this.buildVolcano(PLACES.volcanoB.dir, 'volcano-b', 1);
  }

  private buildLamp(): void {
    const root = this.targetRoot(PLACES.lamp.dir, 0.02);
    const stone = standard('#8e8577', { roughness: 0.96 });
    const iron = standard('#4a4b46', { roughness: 0.7, metalness: 0.25 });
    const base = new Mesh(new CylinderGeometry(0.55, 0.68, 0.24, 9), stone);
    base.position.y = 0.12;
    base.castShadow = true;
    base.receiveShadow = true;
    root.add(base);
    const post = new Mesh(new CylinderGeometry(0.045, 0.06, 1.8, 6), iron);
    post.position.y = 1.1;
    post.castShadow = true;
    root.add(post);
    const arm = new Mesh(new CylinderGeometry(0.035, 0.035, 0.55, 5), iron);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(0.26, 1.95, 0);
    root.add(arm);
    const lantern = new Group();
    lantern.position.set(0.53, 1.98, 0);
    const frame = new Mesh(new BoxGeometry(0.32, 0.4, 0.32), iron);
    frame.position.y = 0;
    lantern.add(frame);
    this.lampGlass = new MeshStandardMaterial({
      color: new Color('#f2dba4'),
      emissive: new Color('#e8b869'),
      emissiveIntensity: 0.05,
      transparent: true,
      opacity: 0.55,
      roughness: 0.25,
    });
    const glass = new Mesh(new BoxGeometry(0.25, 0.31, 0.25), this.lampGlass);
    glass.position.y = 0.01;
    lantern.add(glass);
    const roof = new Mesh(new ConeGeometry(0.27, 0.18, 4), iron);
    roof.position.y = 0.3;
    roof.rotation.y = Math.PI / 4;
    lantern.add(roof);
    const bottom = new Mesh(new BoxGeometry(0.36, 0.06, 0.36), iron);
    bottom.position.y = -0.23;
    lantern.add(bottom);
    root.add(lantern);

    this.lampLight = new PointLight(new Color('#ffcf8c'), 0, 8, 2);
    this.lampLight.position.set(0.53, 2.0, 0);
    this.lampLight.castShadow = false;
    root.add(this.lampLight);

    this.lampFlame = new Sprite(
      new SpriteMaterial({
        map: softPuff(),
        color: new Color('#ffd49b'),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.lampFlame.scale.setScalar(0.8);
    this.lampFlame.position.set(0.53, 2.0, 0);
    root.add(this.lampFlame);

    // A rocking chair, because waiting is part of the job.
    const chair = new Group();
    const wood = standard('#806b52', { flat: true, roughness: 0.9 });
    const seat = new Mesh(new BoxGeometry(0.6, 0.06, 0.4), wood);
    seat.position.y = 0.42;
    const back = new Mesh(new BoxGeometry(0.6, 0.55, 0.06), wood);
    back.position.set(0, 0.7, -0.19);
    back.rotation.x = -0.15;
    const legGeo = new CylinderGeometry(0.022, 0.03, 0.4, 5);
    for (const [x, z] of [
      [-0.24, 0.14],
      [0.24, 0.14],
      [-0.24, -0.14],
      [0.24, -0.14],
    ]) {
      const leg = new Mesh(legGeo, wood);
      leg.position.set(x, 0.2, z);
      chair.add(leg);
    }
    chair.add(seat, back);
    chair.position.set(-1.05, 0, 0.2);
    chair.rotation.y = -0.7;
    root.add(chair);
    this.lampMarker = new SparkMarker('#f2d29a', 2.75, 0.95);
    root.add(this.lampMarker.group);
    this.markers.push(this.lampMarker);
    this.targets.push({
      id: 'lamp',
      kind: 'lamp',
      index: 0,
      root,
      marker: this.lampMarker,
      radius: 2.2,
      baseLabel: '替守灯人点灯',
      active: true,
    });
  }

  private buildPathLanterns(): void {
    const stone = standard('#8d8374', { roughness: 0.96 });
    const iron = standard('#4a4b46', { roughness: 0.75, metalness: 0.2 });
    const rng = new Rng(731);
    for (let i = 0; i < 4; i++) {
      const t = 0.18 + i * 0.18;
      const center = slerpDir(PLACES.start.dir, PLACES.rose.dir, t);
      const { east } = tangentBasis(center);
      const side = i % 2 === 0 ? 1 : -1;
      const dir = center.clone().addScaledVector(east, side * (1.1 / PLANET_RADIUS)).normalize();
      const root = new Group();
      this.placeOnGround(root, dir, 0.02);
      root.scale.setScalar(0.62);
      const base = new Mesh(new CylinderGeometry(0.33, 0.42, 0.25, 8), stone);
      base.position.y = 0.12;
      base.castShadow = true;
      root.add(base);
      const post = new Mesh(new CylinderGeometry(0.08, 0.11, 0.75, 6), stone);
      post.position.y = 0.6;
      root.add(post);
      const housing = new Mesh(new BoxGeometry(0.42, 0.46, 0.42), iron);
      housing.position.y = 1.16;
      root.add(housing);
      const glassMat = new MeshStandardMaterial({
        color: new Color('#f4dcb0'),
        emissive: new Color('#ffb968'),
        emissiveIntensity: 0.04,
        transparent: true,
        opacity: 0.72,
        roughness: 0.3,
      });
      const glass = new Mesh(new BoxGeometry(0.3, 0.35, 0.3), glassMat);
      glass.position.y = 1.16;
      root.add(glass);
      this.lanternGlass.push(glassMat);
      const roof = new Mesh(new ConeGeometry(0.36, 0.26, 4), iron);
      roof.position.y = 1.5;
      roof.rotation.y = Math.PI / 4;
      root.add(roof);
      const finial = new Mesh(new SphereGeometry(0.07, 7, 5), stone);
      finial.position.y = 1.65;
      root.add(finial);
      // a cluster of small flowers at the base
      for (let f = 0; f < 3; f++) {
        const flower = new Mesh(new IcosahedronGeometry(0.07, 0), standard('#dfb0a5', { flat: true }));
        flower.position.set(Math.cos(f * 2.1) * 0.35, 0.15, Math.sin(f * 2.1) * 0.35);
        root.add(flower);
      }
      root.rotation.y = rng.range(-0.3, 0.3);
      this.group.add(root);
    }
  }

  private buildLookout(): void {
    const root = this.targetRoot(PLACES.lookout.dir, 0.01);
    const stone = standard('#9b9182', { roughness: 0.96 });
    const wood = standard('#75624e', { roughness: 0.9 });
    const platform = new Mesh(new CylinderGeometry(1.5, 1.7, 0.22, 12), stone);
    platform.position.y = 0.1;
    platform.receiveShadow = true;
    platform.castShadow = true;
    root.add(platform);
    const stand = new Mesh(new CylinderGeometry(0.05, 0.09, 1.0, 6), wood);
    stand.position.y = 0.72;
    root.add(stand);
    const scope = new Mesh(new CylinderGeometry(0.1, 0.14, 0.9, 8), standard('#5f6867', { roughness: 0.5, metalness: 0.3 }));
    scope.position.set(0, 1.35, 0.1);
    scope.rotation.x = -0.9;
    scope.rotation.z = 0.12;
    root.add(scope);
    const lens = new Mesh(new CircleGeometry(0.1, 10), standard('#91b6b3', { roughness: 0.15, metalness: 0.2 }));
    lens.position.set(0, 1.7, 0.45);
    lens.rotation.x = -0.9;
    root.add(lens);
    // low stone bench
    const bench = new Mesh(new BoxGeometry(0.9, 0.08, 0.36), stone);
    bench.position.set(-1.0, 0.4, 0.1);
    root.add(bench);
    for (const x of [-1.3, -0.7]) {
      const support = new Mesh(new BoxGeometry(0.12, 0.38, 0.3), stone);
      support.position.set(x, 0.18, 0.1);
      root.add(support);
    }
    // wind chimes
    const string = new Mesh(new CylinderGeometry(0.008, 0.008, 0.65, 4), wood);
    string.position.set(0.95, 1.15, -0.1);
    root.add(string);
    const bell = new Mesh(new ConeGeometry(0.09, 0.22, 6, 1, true), standard('#c9ad79', { roughness: 0.35, metalness: 0.25 }));
    bell.position.set(0.95, 0.82, -0.1);
    bell.rotation.x = Math.PI;
    root.add(bell);
  }

  setLampLit(lit: boolean): void {
    this.lampLit = lit;
  }

  getLampLit(): boolean {
    return this.lampLit;
  }

  getFoxPosition(out = new Vector3()): Vector3 {
    return this.foxGroup.getWorldPosition(out);
  }

  update(dt: number, time: number, progress: Progress, night: boolean): void {
    this.time = time;
    this.progress = progress;
    const water = clamp(progress.water / 3);
    const roseMemories = progress.roseMemories ?? [];
    const bloomTarget = 0.58 + water * 0.42 + (progress.finished ? 0.08 : 0) + roseMemories.length * 0.02;
    this.petalBaseScale += (bloomTarget - this.petalBaseScale) * (1 - Math.exp(-dt * 1.6));
    const breath = 1 + Math.sin(time * 1.1) * 0.012;
    this.roseBloom.scale.setScalar(this.petalBaseScale * breath * 1.32);
    this.roseBloom.rotation.y = Math.sin(time * 0.18) * 0.08;
    if (this.roseGlow) {
      const glowMaterial = this.roseGlow.material as SpriteMaterial;
      glowMaterial.opacity = (progress.finished ? 0.5 : 0.16 + water * 0.1) + Math.sin(time * 1.3) * 0.03;
      this.roseGlow.scale.setScalar((progress.finished ? 2.8 : 2.1) + Math.sin(time * 1.1) * 0.08);
    }
    this.waterPulse = Math.max(0, this.waterPulse - dt * 0.8);
    this.wateringCan.rotation.z = -Math.sin(this.waterPulse * Math.PI) * 0.55;
    this.wateringCan.rotation.y = -0.4;
    const finishedK = progress.finished ? 1 : 0;
    this.cloche.position.y += ((finishedK ? 0.7 : 0) - this.cloche.position.y) * (1 - Math.exp(-dt * 0.8));
    this.clocheMat.opacity += ((finishedK ? 0.015 : 0.1) - this.clocheMat.opacity) * (1 - Math.exp(-dt * 0.8));
    for (let i = 0; i < this.roseMemoryLights.length; i++) {
      const memory = this.roseMemoryLights[i];
      const has = i < roseMemories.length;
      memory.visible = has;
      if (!has) continue;
      const a = time * 0.22 + i * 2.1;
      memory.position.set(Math.cos(a) * 0.9, 1.35 + Math.sin(time * 0.8 + i) * 0.12, Math.sin(a) * 0.9);
      memory.scale.setScalar(0.5 + Math.sin(time * 1.4 + i) * 0.04);
      (memory.material as SpriteMaterial).opacity = 0.34 + Math.sin(time * 1.2 + i) * 0.05;
    }
    for (let i = 0; i < this.roses.length; i++) {
      const petal = this.roses[i];
      petal.rotation.z = Math.sin(time * 0.7 + i) * 0.02;
      const mat = petal.material as MeshStandardMaterial;
      mat.emissive.set('#e4a67e');
      mat.emissiveIntensity = progress.finished ? 0.18 + Math.sin(time * 1.2 + i) * 0.04 : 0.03 * water;
    }

    for (const glass of this.lanternGlass) {
      glass.emissiveIntensity = 0.04 + (night ? 0.75 : 0.06);
    }

    this.lampLit = progress.lamp;
    if (this.lampLit) {
      this.lampPulse += dt;
      const flicker = 0.88 + Math.sin(time * 8.4) * 0.06 + Math.sin(time * 13.1) * 0.04;
      this.lampLight.intensity += (2.4 * flicker - this.lampLight.intensity) * (1 - Math.exp(-dt * 8));
      this.lampGlass.emissiveIntensity = 1.2 + Math.sin(time * 2.3) * 0.1;
      (this.lampFlame.material as SpriteMaterial).opacity += (0.65 - (this.lampFlame.material as SpriteMaterial).opacity) * (1 - Math.exp(-dt * 7));
    } else {
      this.lampLight.intensity *= Math.exp(-dt * 6);
      this.lampGlass.emissiveIntensity *= Math.exp(-dt * 5);
      (this.lampFlame.material as SpriteMaterial).opacity *= Math.exp(-dt * 5);
    }
    this.lampFlame.scale.setScalar(0.7 + Math.sin(time * 4.8) * 0.05);

    for (let i = 0; i < this.volcanoSmoke.length; i++) {
      const clean = progress.vents > i;
      this.volcanoSmoke[i].update(dt, time);
      this.volcanoSmoke[i].setActive(!clean);
      const glow = this.volcanoGlow[i];
      const target = clean ? 0.85 : 0.1;
      glow.emissiveIntensity += (target + (clean ? Math.sin(time * 0.7 + i) * 0.1 : 0) - glow.emissiveIntensity) * (1 - Math.exp(-dt * 1.4));
      glow.emissive.set(clean ? '#d6a06d' : '#9a5d3e');
    }

    // update markers / visibility based on story state
    for (const target of this.targets) {
      let visible = false;
      if (target.kind === 'rose') visible = !progress.finished;
      else if (target.kind === 'baobab') visible = progress.baobabs < 5 && target.index === progress.baobabs;
      else if (target.kind === 'volcano') visible = progress.vents < 2 && target.index === progress.vents;
      else if (target.kind === 'lamp') visible = !progress.lamp;
      else if (target.kind === 'fox') visible = !progress.fox;
      if (progress.finished) visible = false;
      target.active = visible;
      target.marker.setVisible(visible && !(target.kind === 'lamp' && !night));
      target.marker.update(dt, time, target.kind === 'lamp' && !night);
    }
    this.foxMarker.setVisible(!progress.fox);
    this.fox.update(dt, time, progress.fox);
    this.foxMarker.update(dt, time);

    // gentle butterfly-like breaths around the rose
    for (const petal of this.roses) {
      petal.position.y += Math.sin(time * 0.6 + petal.id) * 0.00003;
    }
    void night;
    void this.time;
  }

  waterRose(): void {
    this.waterPulse = 1;
  }
}
