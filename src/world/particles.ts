import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Scene,
  ShaderMaterial,
  Vector3,
} from 'three';
import { Rng } from '../core/rng';
import { PLACES, PLANET_RADIUS } from './layout';
import { surfacePointAt } from './terrain';
import { softPuff, starSprite } from './textures';

const pointVertex = /* glsl */ `
  attribute float aPhase;
  attribute float aSize;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uOpacity;
  varying float vTwinkle;
  void main() {
    vec3 p = position;
    float drift = uTime * 0.06 + aPhase * 6.28318;
    p.x += sin(drift * 1.3) * 0.22;
    p.y += cos(drift * 0.9) * 0.16;
    p.z += sin(drift * 0.7 + 1.4) * 0.2;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = aSize * uPixelRatio * (180.0 / max(-mv.z, 1.0));
    gl_Position = projectionMatrix * mv;
    vTwinkle = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(uTime * 1.9 + aPhase * 12.0), 2.0);
    vTwinkle *= uOpacity;
  }
`;

const pointFragment = /* glsl */ `
  varying float vTwinkle;
  uniform vec3 uColor;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    float core = smoothstep(0.5, 0.03, d);
    float glow = smoothstep(0.5, 0.0, d) * 0.35;
    float a = (core + glow) * vTwinkle;
    if (a < 0.01) discard;
    gl_FragColor = vec4(uColor, a);
  }
`;

export class Fireflies {
  readonly points: Points;
  private material: ShaderMaterial;
  private base: Float32Array;
  private time = 0;

  constructor(scene: Scene, count = 96, seed = 61) {
    const rng = new Rng(seed);
    const positions: number[] = [];
    const phases: number[] = [];
    const sizes: number[] = [];
    const centers = [PLACES.fox.dir, PLACES.pond.dir, PLACES.rose.dir, PLACES.lamp.dir];
    for (let i = 0; i < count; i++) {
      const center = centers[i % centers.length];
      const offset = new Vector3(rng.range(-0.16, 0.16), rng.range(-0.06, 0.16), rng.range(-0.16, 0.16));
      const dir = center.clone().add(offset).normalize();
      const p = surfacePointAt(dir, rng.range(0.2, 1.4));
      positions.push(p.x, p.y, p.z);
      phases.push(rng.next());
      sizes.push(rng.range(0.6, 1.8));
    }
    this.base = new Float32Array(positions);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('aPhase', new BufferAttribute(new Float32Array(phases), 1));
    geometry.setAttribute('aSize', new BufferAttribute(new Float32Array(sizes), 1));
    this.material = new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1) },
        uColor: { value: new Color('#f5d889') },
        uOpacity: { value: 0 },
      },
      vertexShader: pointVertex,
      fragmentShader: pointFragment,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.points = new Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    scene.add(this.points);
  }

  update(dt: number, time: number, night: number): void {
    this.time = time;
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uOpacity.value = 0.25 + night * 0.75;
    this.points.visible = night > 0.06;
    void dt;
    void this.base;
  }
}

export class DriftingPetals {
  readonly points: Points;
  private material: ShaderMaterial;

  constructor(scene: Scene, count = 70) {
    const rng = new Rng(732);
    const positions: number[] = [];
    const phases: number[] = [];
    const sizes: number[] = [];
    for (let i = 0; i < count; i++) {
      const lat = Math.asin(rng.range(-0.6, 0.85));
      const lon = rng.range(0, Math.PI * 2);
      const r = PLANET_RADIUS + rng.range(1.2, 6.0);
      positions.push(Math.cos(lat) * Math.cos(lon) * r, Math.sin(lat) * r, Math.cos(lat) * Math.sin(lon) * r);
      phases.push(rng.next());
      sizes.push(rng.range(0.3, 1.1));
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('aPhase', new BufferAttribute(new Float32Array(phases), 1));
    geometry.setAttribute('aSize', new BufferAttribute(new Float32Array(sizes), 1));
    this.material = new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1) },
        uColor: { value: new Color('#e8b6a2') },
        uOpacity: { value: 0.55 },
      },
      vertexShader: pointVertex,
      fragmentShader: pointFragment,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.points = new Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }

  update(_dt: number, time: number): void {
    this.material.uniforms.uTime.value = time;
  }
}

interface BurstParticle {
  position: Vector3;
  velocity: Vector3;
  life: number;
  maxLife: number;
  size: number;
}

/** A small pool of golden sparks used for every completed little wish. */
export class SparkBurst {
  private readonly count: number;
  private particles: BurstParticle[] = [];
  private geometry: BufferGeometry;
  private material: PointsMaterial;
  readonly points: Points;

  constructor(scene: Scene, count = 140) {
    this.count = count;
    for (let i = 0; i < count; i++) {
      this.particles.push({
        position: new Vector3(0, -99, 0),
        velocity: new Vector3(),
        life: 0,
        maxLife: 1,
        size: 1,
      });
    }
    this.geometry = new BufferGeometry();
    const positions = new Float32Array(count * 3);
    positions.fill(-999);
    this.geometry.setAttribute('position', new BufferAttribute(positions, 3));
    this.material = new PointsMaterial({
      map: starSprite(),
      color: new Color('#ffe1a1'),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: AdditiveBlending,
      size: 0.25,
      sizeAttenuation: true,
    });
    this.points = new Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 9;
    scene.add(this.points);
  }

  emit(origin: Vector3, color = '#ffe1a1', amount = 34, power = 2.2): void {
    this.material.color.set(color);
    let emitted = 0;
    const up = origin.clone().normalize();
    for (const particle of this.particles) {
      if (particle.life > 0) continue;
      const tangent = new Vector3(1, 0, 0).cross(up).normalize();
      if (tangent.lengthSq() < 0.01) tangent.set(0, 0, 1);
      const bitangent = new Vector3().crossVectors(up, tangent).normalize();
      const angle = Math.random() * Math.PI * 2;
      const outward = Math.random() * 0.6;
      particle.position.copy(origin);
      particle.velocity
        .copy(up)
        .multiplyScalar(Math.random() * 1.8 + 0.6)
        .addScaledVector(tangent, Math.cos(angle) * (0.8 + Math.random() * power))
        .addScaledVector(bitangent, Math.sin(angle) * (0.8 + Math.random() * power))
        .addScaledVector(up, outward);
      particle.maxLife = 0.8 + Math.random() * 1.4;
      particle.life = particle.maxLife;
      particle.size = 0.4 + Math.random();
      emitted++;
      if (emitted >= amount) break;
    }
  }

  update(dt: number): void {
    const pos = this.geometry.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.life <= 0) {
        pos.setXYZ(i, -999, -999, -999);
        continue;
      }
      p.life -= dt;
      p.velocity.y -= dt * 0.8;
      p.velocity.multiplyScalar(1 - dt * 0.6);
      p.position.addScaledVector(p.velocity, dt);
      pos.setXYZ(i, p.position.x, p.position.y, p.position.z);
    }
    pos.needsUpdate = true;
    this.material.opacity = 0.9;
  }
}

/** Ground-hugging mist that catches the light near the pond. */
export class PondMist {
  readonly mesh: Mesh;
  private material: MeshBasicMaterial;
  constructor(scene: Scene) {
    const p = surfacePointAt(PLACES.pond.dir, 0.35);
    const geom = new PlaneGeometry(7, 7);
    this.material = new MeshBasicMaterial({
      map: softPuff(),
      color: new Color('#dfe8df'),
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    });
    this.mesh = new Mesh(geom, this.material);
    this.mesh.position.copy(p);
    this.mesh.lookAt(p.clone().multiplyScalar(2));
    this.mesh.renderOrder = 4;
    scene.add(this.mesh);
  }
  update(time: number, night: number): void {
    this.material.opacity = 0.08 + night * 0.05 + Math.sin(time * 0.2) * 0.015;
    this.mesh.rotation.z = time * 0.003;
  }
}
