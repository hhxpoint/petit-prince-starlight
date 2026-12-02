import {
  BufferAttribute,
  BoxGeometry,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { COLORS, outline, standard } from './materials';
import { softPuff } from './textures';

const UP = new Vector3(0, 1, 0);

const mesh = (geometry: BufferGeometry, material: MeshStandardMaterial, x = 0, y = 0, z = 0): Mesh => {
  const m = new Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

const orient = (
  object: Group,
  position: Vector3,
  up: Vector3,
  forward: Vector3,
): void => {
  object.position.copy(position);
  const f = forward.clone().projectOnPlane(up).normalize();
  if (f.lengthSq() < 1e-5) f.copy(up).cross(new Vector3(0, 0, 1)).normalize();
  const right = new Vector3().crossVectors(up, f).normalize();
  const correctedUp = new Vector3().crossVectors(f, right).normalize();
  const m = new Matrix4();
  m.makeBasis(right, correctedUp, f);
  object.quaternion.setFromRotationMatrix(m);
};

/** The little prince: a hand-built, 1.35m tall paper-cutout of a child. */
export class Prince {
  readonly group = new Group();
  readonly body = new Group();
  private legL = new Group();
  private legR = new Group();
  private armL = new Group();
  private armR = new Group();
  private head = new Group();
  private scarf: Mesh;
  private scarfCream: Mesh;
  private walkPhase = 0;
  private time = 0;
  private speed = 0;
  private airborne = 0;
  private scarfBase: Float32Array;
  private scarfCreamBase: Float32Array;

  constructor() {
    const skin = standard('#e7bd9d', { flat: false, roughness: 0.8 });
    const hair = standard('#e0b56d', { flat: false, roughness: 0.72 });
    const coat = standard('#6b8d94', { flat: false, roughness: 0.78 });
    const coatDark = standard('#4f6972', { flat: false, roughness: 0.82 });
    const scarfMat = standard('#d98f7d', { flat: false, roughness: 0.9 });
    const scarfCreamMat = standard('#efd8af', { flat: false, roughness: 0.9 });
    const boot = standard('#5a4a3b', { flat: false, roughness: 0.9 });
    const gold = standard('#c9a967', { flat: true, roughness: 0.55, metalness: 0.12 });
    const dark = standard('#2d3133', { flat: false, roughness: 0.55 });

    // legs, pivoting at the hip
    this.legL.position.set(-0.1, 0.48, 0);
    this.legR.position.set(0.1, 0.48, 0);
    for (const [leg, side] of [
      [this.legL, -1],
      [this.legR, 1],
    ] as const) {
      const shin = mesh(new CapsuleGeometry(0.06, 0.23, 4, 7), coatDark, 0, -0.15, 0);
      const bootMesh = mesh(new CapsuleGeometry(0.075, 0.1, 4, 7), boot, 0, -0.35, 0.035);
      bootMesh.scale.z = 1.35;
      leg.add(shin, bootMesh);
      void side;
    }
    this.body.add(this.legL, this.legR);

    // coat, little belt, tails
    const torso = mesh(new CylinderGeometry(0.18, 0.25, 0.48, 12), coat, 0, 0.76, 0);
    torso.scale.z = 0.78;
    const coatFlare = mesh(new ConeGeometry(0.28, 0.28, 12, 1, true), coat, 0, 0.55, -0.01);
    coatFlare.rotation.x = Math.PI;
    coatFlare.scale.z = 0.78;
    const belt = mesh(new TorusGeometry(0.195, 0.022, 5, 14), gold, 0, 0.69, 0);
    belt.rotation.x = Math.PI / 2;
    belt.scale.z = 0.78;
    this.body.add(torso, coatFlare, belt);
    outline(torso, COLORS.deepInk, 0.022, 0.52);
    outline(coatFlare, COLORS.deepInk, 0.022, 0.45);

    // arms
    this.armL.position.set(-0.23, 0.98, 0);
    this.armR.position.set(0.23, 0.98, 0);
    for (const [arm, side] of [
      [this.armL, -1],
      [this.armR, 1],
    ] as const) {
      const sleeve = mesh(new CapsuleGeometry(0.06, 0.24, 4, 7), coat, 0, -0.16, 0);
      const hand = mesh(new SphereGeometry(0.065, 8, 6), skin, 0, -0.34, 0);
      arm.add(sleeve, hand);
      arm.rotation.z = side * 0.16;
    }
    this.body.add(this.armL, this.armR);

    // head
    this.head.position.set(0, 1.22, 0);
    const face = mesh(new SphereGeometry(0.225, 20, 16), skin);
    face.scale.set(1, 1.08, 0.94);
    this.head.add(face);
    outline(face, COLORS.deepInk, 0.022, 0.4);

    const hairCap = mesh(new SphereGeometry(0.235, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hair, 0, 0.018, -0.015);
    hairCap.scale.set(1, 1.03, 1);
    this.head.add(hairCap);
    outline(hairCap, COLORS.deepInk, 0.018, 0.38);
    for (let i = 0; i < 7; i++) {
      const tuft = mesh(new ConeGeometry(0.055, 0.14, 5), hair, 0, 0.2, 0);
      const a = (i / 7) * Math.PI * 2;
      tuft.position.set(Math.cos(a) * 0.17, 0.16 + (i % 3) * 0.04, Math.sin(a) * 0.16 - 0.02);
      tuft.rotation.set(Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8);
      this.head.add(tuft);
    }

    const eyeGeo = new SphereGeometry(0.021, 7, 5);
    for (const side of [-1, 1]) {
      const eye = mesh(eyeGeo, dark, side * 0.072, 0.015, 0.205);
      this.head.add(eye);
      const glint = mesh(new SphereGeometry(0.006, 5, 4), standard('#f7eddb', { flat: false }), side * 0.079, 0.022, 0.224);
      this.head.add(glint);
      const cheek = mesh(
        new SphereGeometry(0.032, 8, 6),
        standard('#d99b91', { flat: false, transparent: true, opacity: 0.35 }),
        side * 0.13,
        -0.055,
        0.17,
      );
      cheek.scale.set(1, 0.55, 0.28);
      this.head.add(cheek);
    }
    const nose = mesh(new SphereGeometry(0.018, 6, 5), skin, 0, -0.02, 0.23);
    this.head.add(nose);

    // scarf ring and two trailing ribbons
    const collar = mesh(new TorusGeometry(0.155, 0.045, 7, 18), scarfMat, 0, 1.01, 0);
    collar.rotation.x = Math.PI / 2;
    this.body.add(collar);
    outline(collar, COLORS.deepInk, 0.014, 0.3);

    this.scarf = new Mesh(new BufferGeometry(), scarfMat);
    this.scarf.position.set(0, 1.0, 0);
    this.scarf.frustumCulled = false;
    this.scarf.castShadow = true;
    this.body.add(this.scarf);
    this.scarfCream = new Mesh(new BufferGeometry(), scarfCreamMat);
    this.scarfCream.position.set(0, 0.99, 0);
    this.scarfCream.frustumCulled = false;
    this.scarfCream.castShadow = true;
    this.body.add(this.scarfCream);
    const scarfGeo = this.buildRibbon(0.085, 0.035, 16);
    this.scarf.geometry = scarfGeo;
    this.scarfBase = Float32Array.from((scarfGeo.getAttribute('position') as BufferAttribute).array);
    const creamGeo = this.buildRibbon(0.04, 0.015, 13);
    this.scarfCream.geometry = creamGeo;
    this.scarfCreamBase = Float32Array.from((creamGeo.getAttribute('position') as BufferAttribute).array);

    const pin = mesh(new IcosahedronGeometry(0.028, 0), gold, 0.11, 0.86, 0.19);
    this.body.add(pin);

    // a small traveller's satchel and its strap: a little story on his back
    const leather = standard('#8a6748', { flat: true, roughness: 0.9 });
    const satchel = mesh(new BoxGeometry(0.2, 0.23, 0.08), leather, 0.16, 0.55, -0.19);
    satchel.rotation.z = 0.12;
    satchel.rotation.x = -0.06;
    const flap = mesh(new BoxGeometry(0.21, 0.07, 0.085), standard('#a47d55', { flat: true, roughness: 0.9 }), 0.16, 0.65, -0.19);
    flap.rotation.z = 0.12;
    const buckle = mesh(new BoxGeometry(0.035, 0.04, 0.015), gold, 0.16, 0.59, -0.235);
    const strap = mesh(new BoxGeometry(0.035, 0.6, 0.018), leather, 0.02, 0.79, -0.2);
    strap.rotation.z = 0.48;
    this.body.add(satchel, flap, buckle, strap);

    // cream cuffs, so the silhouette has a second bright note
    const cuff = standard('#ead9b8', { flat: false, roughness: 0.9 });
    for (const side of [-1, 1]) {
      const cuffMesh = mesh(new TorusGeometry(0.062, 0.018, 5, 10), cuff, side * 0.27, 0.73, 0);
      cuffMesh.rotation.x = Math.PI / 2;
      this.body.add(cuffMesh);
    }

    this.body.add(this.head);
    this.group.add(this.body);

    const shadowMat = new MeshBasicMaterial({
      map: softPuff(),
      color: new Color('#121a16'),
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: DoubleSide,
    });
    const shadow = new Mesh(new PlaneGeometry(1.15, 1.15), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    shadow.renderOrder = 1;
    this.group.add(shadow);
    this.group.name = 'little prince';
  }

  private buildRibbon(width: number, tipWidth: number, segments: number): BufferGeometry {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const w = width * (1 - t) + tipWidth * t;
      const y = -0.04 - t * 0.16 - t * t * 0.12;
      const z = -0.12 - t * 1.02;
      positions.push(-w, y, z, w, y, z);
      uvs.push(0, t, 1, t);
      if (i > 0) {
        const a = (i - 1) * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  update(dt: number, time: number, speed: number, airborne: number, moving: boolean): void {
    this.time = time;
    this.speed += (speed - this.speed) * (1 - Math.exp(-dt * 10));
    this.airborne += (airborne - this.airborne) * (1 - Math.exp(-dt * 12));
    const s = Math.min(1, this.speed / 4.5);
    this.walkPhase += dt * (2.2 + s * 8.2);
    const phase = this.walkPhase;
    const swing = Math.sin(phase) * 0.62 * s * (1 - this.airborne * 0.7);
    this.legL.rotation.x = swing;
    this.legR.rotation.x = -swing;
    this.armL.rotation.x = -swing * 0.75 + this.airborne * 0.55;
    this.armR.rotation.x = swing * 0.75 + this.airborne * 0.55;
    this.body.position.y = Math.abs(Math.sin(phase * 2)) * 0.018 * s - this.airborne * 0.03;
    this.body.rotation.z = Math.sin(phase) * 0.018 * s;
    this.body.rotation.x = -s * 0.035;
    this.head.rotation.y = Math.sin(time * 0.43) * 0.12 * (1 - s) + Math.sin(time * 0.17) * 0.04;
    this.head.rotation.z = Math.sin(time * 0.6) * 0.015;

    const motion = moving ? 1 : 0.35;
    this.updateRibbon(this.scarf, this.scarfBase, time, 1, motion);
    this.updateRibbon(this.scarfCream, this.scarfCreamBase, time * 1.2 + 2, 0.8, motion);
  }

  private updateRibbon(ribbon: Mesh, base: Float32Array, time: number, phase: number, motion: number): void {
    const pos = ribbon.geometry.getAttribute('position') as BufferAttribute;
    const segments = base.length / 6 - 1;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const wave = Math.sin(time * 1.7 + t * 4.2 + phase) * (0.035 + t * 0.08) * motion;
      const wave2 = Math.cos(time * 1.2 + t * 5.1 + phase) * 0.035 * t * motion;
      const flag = t * t * 0.08 * motion;
      const x = base[i * 6];
      const y = base[i * 6 + 1] + wave2 - flag;
      const z = base[i * 6 + 2] + flag + Math.sin(time * 0.7 + t * 2.2) * 0.015;
      pos.setXYZ(i * 2, x + wave, y, z);
      pos.setXYZ(i * 2 + 1, -x + wave * 0.9, y, z + 0.008);
    }
    pos.needsUpdate = true;
    ribbon.geometry.computeVertexNormals();
  }

  setTransform(position: Vector3, up: Vector3, forward: Vector3): void {
    orient(this.group, position, up, forward);
  }

  get height(): number {
    return 1.35;
  }
}

/** A small, half-wild fox with a very expressive tail. */
export class Fox {
  readonly group = new Group();
  private tail = new Group();
  private head = new Group();
  private bodyGroup = new Group();
  private phase = 0;
  private materialOrange = standard(COLORS.fox, { flat: true, roughness: 0.88 });
  private materialLight = standard(COLORS.foxLight, { flat: true, roughness: 0.9 });

  constructor() {
    const dark = standard('#413b34', { flat: true, roughness: 0.9 });
    const cream = standard('#e8d8ba', { flat: true, roughness: 0.9 });

    const torso = mesh(new SphereGeometry(0.26, 10, 8), this.materialOrange, 0, 0.34, 0);
    torso.scale.set(0.92, 0.72, 1.55);
    const chest = mesh(new SphereGeometry(0.17, 9, 7), cream, 0, 0.4, 0.23);
    chest.scale.set(0.85, 0.9, 0.7);
    this.bodyGroup.add(torso, chest);
    outline(torso, COLORS.deepInk, 0.025, 0.4);

    for (const [x, z] of [
      [-0.13, 0.26],
      [0.13, 0.26],
      [-0.13, -0.28],
      [0.13, -0.28],
    ]) {
      const leg = mesh(new CylinderGeometry(0.03, 0.038, 0.24, 5), dark, x, 0.14, z);
      this.bodyGroup.add(leg);
    }

    this.head.position.set(0, 0.5, 0.28);
    const head = mesh(new SphereGeometry(0.18, 10, 8), this.materialOrange, 0, 0, 0);
    head.scale.set(1, 0.9, 0.95);
    const muzzle = mesh(new ConeGeometry(0.08, 0.2, 6), cream, 0, -0.035, 0.18);
    muzzle.rotation.x = Math.PI / 2;
    const nose = mesh(new SphereGeometry(0.028, 6, 5), dark, 0, -0.03, 0.29);
    const eyeGeo = new SphereGeometry(0.018, 6, 5);
    for (const side of [-1, 1]) {
      const eye = mesh(eyeGeo, dark, side * 0.075, 0.045, 0.155);
      this.head.add(eye);
      const ear = mesh(new ConeGeometry(0.075, 0.2, 4), this.materialOrange, side * 0.105, 0.18, -0.01);
      ear.rotation.z = side * -0.2;
      this.head.add(ear);
    }
    this.head.add(head, muzzle, nose);
    this.bodyGroup.add(this.head);

    this.tail.position.set(0, 0.4, -0.32);
    let parent: Group = this.tail;
    for (let i = 0; i < 3; i++) {
      const segment = new Group();
      segment.position.z = i === 0 ? 0 : -0.19;
      const meshPart = mesh(
        new SphereGeometry(0.12 - i * 0.02, 8, 6),
        i === 2 ? cream : this.materialLight,
        0,
        0,
        -0.1,
      );
      meshPart.scale.set(0.8, 0.8, 1.7);
      segment.add(meshPart);
      parent.add(segment);
      parent = segment;
    }
    this.bodyGroup.add(this.tail);
    this.group.add(this.bodyGroup);
    const shadowMat = new MeshBasicMaterial({
      map: softPuff(),
      color: new Color('#121a16'),
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      side: DoubleSide,
    });
    const shadow = new Mesh(new PlaneGeometry(0.8, 0.8), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    this.group.add(shadow);
    this.group.name = 'fox';
  }

  update(dt: number, time: number, moving: boolean): void {
    this.phase += dt * (moving ? 8 : 2);
    this.bodyGroup.position.y = moving ? Math.abs(Math.sin(this.phase)) * 0.025 : Math.sin(time * 1.2) * 0.008;
    this.tail.rotation.y = Math.sin(time * 2.4) * 0.28;
    this.tail.rotation.x = -0.35 + Math.sin(time * 1.8) * 0.1;
    this.head.rotation.y = Math.sin(time * 0.5) * 0.16;
    this.head.rotation.x = Math.sin(time * 0.8) * 0.05;
    for (let i = 0; i < this.tail.children.length; i++) {
      const child = this.tail.children[i];
      child.rotation.y = Math.sin(time * 2.4 - i * 0.5) * 0.15;
    }
  }

  setTransform(position: Vector3, up: Vector3, forward: Vector3): void {
    orient(this.group, position, up, forward);
  }
}

export const characterOrient = orient;
export { UP as CHARACTER_UP };
export type { Quaternion };
