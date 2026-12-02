import {
  BoxGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { COLORS, outline, standard } from './materials';

const mesh = (geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0): Mesh => {
  const m = new Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

/** A tall, thin keeper of the lamps. */
export class Lamplighter {
  readonly group = new Group();
  private body = new Group();
  private arm = new Group();
  private flame: Mesh;

  constructor() {
    const coat = standard('#4e6874', { flat: false, roughness: 0.88 });
    const coatDark = standard('#3d535d', { flat: false, roughness: 0.9 });
    const skin = standard('#d9b18d', { flat: false, roughness: 0.85 });
    const beard = standard('#e8dfcb', { flat: false, roughness: 0.95 });
    const leather = standard('#6b513a', { flat: true, roughness: 0.9 });
    const brass = standard('#b38e55', { flat: true, roughness: 0.45, metalness: 0.2 });

    const torso = mesh(new CylinderGeometry(0.2, 0.3, 0.8, 8), coat, 0, 0.9, 0);
    torso.scale.z = 0.78;
    outline(torso, COLORS.deepInk, 0.02, 0.45);
    const skirt = mesh(new ConeGeometry(0.32, 0.42, 8), coatDark, 0, 0.5, 0);
    skirt.rotation.x = Math.PI;
    const head = mesh(new SphereGeometry(0.21, 14, 10), skin, 0, 1.55, 0);
    head.scale.set(0.95, 1.05, 0.9);
    outline(head, COLORS.deepInk, 0.018, 0.4);
    const hatBrim = mesh(new CylinderGeometry(0.3, 0.3, 0.035, 12), coatDark, 0, 1.72, 0);
    const hatTop = mesh(new CylinderGeometry(0.18, 0.23, 0.25, 8), coatDark, 0, 1.86, 0);
    const nose = mesh(new SphereGeometry(0.045, 7, 5), skin, 0, 1.53, 0.2);
    const beardMesh = mesh(new ConeGeometry(0.16, 0.42, 6), beard, 0, 1.3, 0.11);
    beardMesh.rotation.x = 0.08;
    for (const side of [-1, 1]) {
      const eye = mesh(new SphereGeometry(0.018, 6, 5), standard('#2f3436', { flat: false }), side * 0.075, 1.58, 0.18);
      this.body.add(eye);
    }
    for (const side of [-1, 1]) {
      const leg = mesh(new CapsuleGeometry(0.055, 0.4, 4, 6), coatDark, side * 0.1, 0.28, 0);
      const boot = mesh(new BoxGeometry(0.13, 0.1, 0.22), leather, side * 0.1, 0.05, 0.04);
      this.body.add(leg, boot);
    }

    this.arm.position.set(0.29, 1.26, 0.03);
    const sleeve = mesh(new CapsuleGeometry(0.055, 0.42, 4, 6), coat, 0, -0.19, 0);
    const hand = mesh(new SphereGeometry(0.06, 7, 5), skin, 0, -0.45, 0);
    this.arm.add(sleeve, hand);
    this.arm.rotation.z = -0.22;

    const lantern = new Group();
    lantern.position.set(0, -0.62, 0.06);
    const cageTop = mesh(new CylinderGeometry(0.095, 0.075, 0.06, 6), brass, 0, 0.17, 0);
    const cageBottom = mesh(new CylinderGeometry(0.075, 0.1, 0.06, 6), brass, 0, -0.14, 0);
    const glass = mesh(
      new CylinderGeometry(0.075, 0.075, 0.25, 8),
      standard('#f6d9a2', { flat: false, transparent: true, opacity: 0.4, emissive: '#ffb85e', emissiveIntensity: 0.7 }),
      0,
      0.01,
      0,
    );
    this.flame = mesh(
      new IcosahedronGeometry(0.04, 0),
      standard('#ffd27b', { flat: true, emissive: '#ff9f46', emissiveIntensity: 1.8 }),
      0,
      0.01,
      0,
    );
    for (let i = 0; i < 3; i++) {
      const bar = mesh(
        new BoxGeometry(0.012, 0.3, 0.012),
        brass,
        Math.cos((i / 3) * Math.PI * 2) * 0.075,
        0.02,
        Math.sin((i / 3) * Math.PI * 2) * 0.075,
      );
      lantern.add(bar);
    }
    lantern.add(cageTop, cageBottom, glass, this.flame);
    this.arm.add(lantern);

    const otherArm = new Group();
    otherArm.position.set(-0.28, 1.26, 0);
    otherArm.add(mesh(new CapsuleGeometry(0.05, 0.4, 4, 6), coat, 0, -0.18, 0));
    otherArm.add(mesh(new SphereGeometry(0.055, 7, 5), skin, 0, -0.42, 0));
    otherArm.rotation.z = 0.15;

    this.body.add(torso, skirt, head, hatBrim, hatTop, nose, beardMesh, this.arm, otherArm);
    this.group.add(this.body);
    this.group.scale.setScalar(1.08);
    this.group.name = 'lamplighter';
  }

  setLit(lit: boolean): void {
    this.flame.visible = lit;
  }

  update(_dt: number, time: number, lit: boolean): void {
    this.flame.scale.setScalar(0.8 + Math.sin(time * 9) * 0.15);
    this.arm.rotation.x = lit ? -0.3 : 0.08 + Math.sin(time * 0.7) * 0.04;
    this.body.rotation.y = Math.sin(time * 0.25) * 0.08;
  }
}

/** Stocky, bespectacled, permanently counting. */
export class Merchant {
  readonly group = new Group();
  private arm = new Group();
  private pencil = new Group();
  private body = new Group();

  constructor() {
    const coat = standard('#6d4d3a', { flat: false, roughness: 0.88 });
    const apron = standard('#b88c57', { flat: false, roughness: 0.95 });
    const skin = standard('#d7aa82', { flat: false, roughness: 0.86 });
    const dark = standard('#332f2b', { flat: false, roughness: 0.8 });
    const brass = standard('#b78f4f', { flat: true, roughness: 0.45, metalness: 0.15 });

    const belly = mesh(new SphereGeometry(0.42, 12, 9), coat, 0, 0.82, 0);
    belly.scale.set(1, 0.95, 0.82);
    outline(belly, COLORS.deepInk, 0.018, 0.4);
    const apronMesh = mesh(new BoxGeometry(0.48, 0.55, 0.03), apron, 0, 0.65, 0.3);
    const head = mesh(new SphereGeometry(0.24, 14, 10), skin, 0, 1.45, 0.02);
    outline(head, COLORS.deepInk, 0.018, 0.4);
    const moustache = mesh(new BoxGeometry(0.22, 0.06, 0.04), dark, 0, 1.37, 0.22);
    const hat = mesh(new CylinderGeometry(0.26, 0.28, 0.12, 10), coat, 0, 1.67, 0);
    for (const side of [-1, 1]) {
      const glass = mesh(new TorusGeometry(0.07, 0.012, 4, 10), brass, side * 0.09, 1.49, 0.22);
      glass.rotation.y = Math.PI / 2;
      const eye = mesh(new SphereGeometry(0.018, 6, 5), dark, side * 0.09, 1.48, 0.225);
      this.body.add(glass, eye);
    }
    for (const side of [-1, 1]) {
      const leg = mesh(new CapsuleGeometry(0.075, 0.28, 4, 6), dark, side * 0.14, 0.27, 0);
      this.body.add(leg);
    }
    this.arm.position.set(0.4, 1.0, 0.1);
    this.arm.add(mesh(new CapsuleGeometry(0.065, 0.34, 4, 6), coat, 0, -0.16, 0));
    this.arm.add(mesh(new SphereGeometry(0.07, 7, 5), skin, 0, -0.36, 0));
    this.pencil.position.set(0.03, -0.42, 0.02);
    this.pencil.add(mesh(new CylinderGeometry(0.012, 0.012, 0.32, 5), brass, 0, 0.08, 0));
    this.pencil.add(mesh(new ConeGeometry(0.018, 0.06, 5), dark, 0, -0.11, 0));
    this.arm.add(this.pencil);

    const other = new Group();
    other.position.set(-0.4, 1.0, 0.05);
    other.add(mesh(new CapsuleGeometry(0.06, 0.32, 4, 6), coat, 0, -0.15, 0));
    other.rotation.z = 0.2;
    this.body.add(belly, apronMesh, head, moustache, hat, this.arm, other);
    this.group.add(this.body);
    this.group.name = 'merchant';
  }

  update(_dt: number, time: number, counting: boolean): void {
    this.body.position.y = Math.sin(time * 1.2) * 0.012;
    this.arm.rotation.x = -0.35 + Math.sin(time * 2.2) * 0.18;
    this.arm.rotation.z = -0.12;
    this.pencil.rotation.z = Math.sin(time * 2.2) * 0.1;
    this.group.rotation.y = counting ? Math.sin(time * 0.5) * 0.12 : 0;
  }
}

/** A very small king with a very large opinion of himself. */
export class King {
  readonly group = new Group();
  private body = new Group();
  private arm = new Group();

  constructor() {
    const robe = standard('#6f4050', { flat: false, roughness: 0.9 });
    const robeDark = standard('#563342', { flat: false, roughness: 0.92 });
    const skin = standard('#ddb18a', { flat: false, roughness: 0.86 });
    const gold = standard('#c7a15b', { flat: true, roughness: 0.4, metalness: 0.18 });
    const white = standard('#efe1c8', { flat: false, roughness: 0.95 });
    const parts = new Group();

    const torso = mesh(new CapsuleGeometry(0.38, 0.45, 5, 9), robe, 0, 0.85, 0);
    torso.scale.set(1.05, 0.95, 0.9);
    outline(torso, COLORS.deepInk, 0.02, 0.4);
    const cape = mesh(new ConeGeometry(0.42, 0.72, 9), robeDark, 0, 0.82, -0.18);
    cape.rotation.x = Math.PI;
    cape.scale.z = 0.32;
    for (const side of [-1, 1]) {
      const leg = mesh(new CapsuleGeometry(0.075, 0.24, 4, 6), robeDark, side * 0.13, 0.3, 0.02);
      const boot = mesh(new BoxGeometry(0.15, 0.1, 0.24), standard('#3c2c27', { flat: true, roughness: 0.9 }), side * 0.13, 0.07, 0.06);
      parts.add(leg, boot);
    }
    const collar = mesh(new TorusGeometry(0.3, 0.075, 5, 12), white, 0, 1.2, 0);
    collar.rotation.x = Math.PI / 2;
    const head = mesh(new SphereGeometry(0.24, 14, 10), skin, 0, 1.48, 0.03);
    head.scale.set(1, 1.02, 0.95);
    outline(head, COLORS.deepInk, 0.018, 0.4);
    const beard = mesh(new ConeGeometry(0.15, 0.34, 6), white, 0, 1.25, 0.15);
    beard.rotation.x = 0.12;
    const crownBase = mesh(new CylinderGeometry(0.22, 0.24, 0.1, 8), gold, 0, 1.73, 0.02);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = mesh(new ConeGeometry(0.045, 0.14, 4), gold, Math.cos(a) * 0.18, 1.87, 0.02 + Math.sin(a) * 0.18);
      parts.add(spike);
    }
    const nose = mesh(new SphereGeometry(0.04, 6, 5), skin, 0, 1.45, 0.25);
    for (const side of [-1, 1]) {
      parts.add(mesh(new SphereGeometry(0.018, 6, 5), standard('#2f3436', { flat: false }), side * 0.08, 1.52, 0.2));
    }
    this.arm.position.set(0.42, 1.12, 0.02);
    this.arm.add(mesh(new CapsuleGeometry(0.07, 0.36, 4, 6), robe, 0, -0.15, 0));
    const scepter = new Group();
    scepter.position.set(0, -0.35, 0.04);
    scepter.add(mesh(new CylinderGeometry(0.018, 0.024, 0.9, 6), gold, 0, 0, 0));
    scepter.add(mesh(new SphereGeometry(0.055, 8, 6), gold, 0, 0.48, 0));
    this.arm.add(scepter);
    const other = new Group();
    other.position.set(-0.42, 1.12, 0.02);
    other.add(mesh(new CapsuleGeometry(0.065, 0.3, 4, 6), robe, 0, -0.14, 0));
    other.rotation.z = 0.12;
    parts.add(torso, cape, collar, head, beard, crownBase, nose, this.arm, other);
    this.body.add(parts);
    this.group.add(this.body);
    this.group.name = 'king';
  }

  update(_dt: number, time: number): void {
    this.body.rotation.y = Math.sin(time * 0.25) * 0.06;
    this.arm.rotation.x = -0.35 + Math.sin(time * 0.9) * 0.04;
    this.arm.rotation.z = -0.3;
  }
}

export const npcOrient = (object: Group, position: Vector3, up: Vector3, forward: Vector3): void => {
  object.position.copy(position);
  const f = forward.clone().projectOnPlane(up).normalize();
  const right = new Vector3().crossVectors(up, f).normalize();
  const correctedUp = new Vector3().crossVectors(f, right).normalize();
  const m = new Matrix4();
  m.makeBasis(right, correctedUp, f);
  object.quaternion.setFromRotationMatrix(m);
};
