import {
  AdditiveBlending,
  type Camera,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Points,
  PointsMaterial,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three';
import { clamp, smoothstep } from '../core/math';
import { Rng } from '../core/rng';
import { cloudSprite, starSprite } from './textures';
import { PLACES, tangentBasis } from './layout';
import { surfacePointAt } from './terrain';

const skyVertex = /* glsl */ `
  varying vec3 vWorldPosition;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldPosition = world.xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const skyFragment = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uBottom;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uNebulaA;
  uniform vec3 uNebulaB;
  uniform float uNight;
  uniform float uTime;

  varying vec3 vWorldPosition;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.03 + vec3(1.7, 9.2, 3.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldPosition - cameraPosition);
    float h = dir.y;

    vec3 col = mix(uHorizon, uTop, smoothstep(-0.02, 0.34, h));
    col = mix(uBottom, col, smoothstep(-0.62, -0.02, h));

    float sd = max(dot(dir, uSunDir), 0.0);
    float disc = smoothstep(0.99955, 0.99986, sd);
    float halo = pow(sd, 28.0) * 0.26 + pow(sd, 5.0) * 0.055;
    float horizonGlow = pow(max(1.0 - abs(h) * 2.8, 0.0), 3.0) * pow(max(sd, 0.0), 2.0) * 0.045;
    col += uSunColor * (disc * 1.6 + halo + horizonGlow);

    vec3 np = normalize(dir) * 2.4 + vec3(uTime * 0.003, 0.0, 0.0);
    float n = fbm(np);
    float band = pow(max(0.0, 1.0 - abs(h + 0.12) * 2.0), 2.5);
    vec3 nebula = mix(uNebulaA, uNebulaB, fbm(np * 1.7 + 4.2));
    col += nebula * smoothstep(0.42, 0.86, n) * band * uNight * 0.34;

    float grain = hash(vec3(gl_FragCoord.xy, uTime * 0.3)) - 0.5;
    col += grain * 0.008;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

interface SkyPalette {
  top: Color;
  horizon: Color;
  bottom: Color;
  sun: Color;
  nebulaA: Color;
  nebulaB: Color;
  fog: Color;
  hemiSky: Color;
  hemiGround: Color;
}

const palette = (values: [string, string, string, string, string, string, string, string, string]): SkyPalette => ({
  top: new Color(values[0]),
  horizon: new Color(values[1]),
  bottom: new Color(values[2]),
  sun: new Color(values[3]),
  nebulaA: new Color(values[4]),
  nebulaB: new Color(values[5]),
  fog: new Color(values[6]),
  hemiSky: new Color(values[7]),
  hemiGround: new Color(values[8]),
});

const DAY = palette(['#5f8fae', '#c7d3ce', '#9aadaa', '#ffe4b4', '#c9beb8', '#a9bdca', '#b3c3ba', '#accbd0', '#606b55']);
const GOLDEN = palette(['#4d6888', '#d8ab91', '#7f7474', '#ffd09a', '#bc8b80', '#8e7997', '#a9958b', '#a8a8ad', '#4f584a']);
const NIGHT = palette(['#0a1226', '#283048', '#151824', '#dce6ef', '#40395f', '#283a5b', '#1a2437', '#4d5b76', '#1c2428']);

export interface SkySnapshot {
  night: boolean;
  daylight: number;
  sunElevation: number;
  label: string;
}

export class Sky {
  readonly group = new Group();
  readonly sunLight: DirectionalLight;
  readonly hemi: HemisphereLight;
  fog: FogExp2;
  private material: ShaderMaterial;
  private dome: Mesh;
  private stars: Points;
  private brightStars: Points;
  private clouds: Sprite[] = [];
  private skyClouds: Sprite[] = [];
  private skyAnchors: { az: number; elevation: number; size: number }[] = [];
  private distantPlanet: Mesh;
  private distantRing: Mesh;
  private moon: Mesh;
  private sunDir = new Vector3(0.4, 0.5, 0.3).normalize();
  private palettes: SkyPalette = palette([
    '#6d99ae', '#f2d9ba', '#c8ad9a', '#fff1cc', '#d8c8ba', '#b8c4d2', '#d7c6b4', '#b6d2d2', '#6d775e',
  ]);
  readonly sunDirection = new Vector3();
  currentNight = 0;
  currentDaylight = 1;

  constructor(scene: Scene, quality: 'high' | 'balanced' | 'low') {
    this.material = new ShaderMaterial({
      uniforms: {
        uTop: { value: new Color('#6d99ae') },
        uHorizon: { value: new Color('#f2d9ba') },
        uBottom: { value: new Color('#c8ad9a') },
        uSunColor: { value: new Color('#fff1cc') },
        uSunDir: { value: this.sunDir },
        uNebulaA: { value: new Color('#40395f') },
        uNebulaB: { value: new Color('#283a5b') },
        uNight: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
      side: BackSide,
      depthWrite: false,
      fog: false,
    });
    this.dome = new Mesh(new SphereGeometry(420, 40, 24), this.material);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -100;
    this.group.add(this.dome);

    this.stars = this.makeStars(42, 780, 1.0, 245);
    this.brightStars = this.makeStars(84, 84, 2.5, 250);
    this.group.add(this.stars, this.brightStars);

    this.sunLight = new DirectionalLight(new Color('#ffdbb2'), 2.6);
    this.sunLight.castShadow = quality !== 'low';
    const shadowSize = quality === 'high' ? 2048 : 1024;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 0.5;
    this.sunLight.shadow.camera.far = 90;
    this.sunLight.shadow.camera.left = -26;
    this.sunLight.shadow.camera.right = 26;
    this.sunLight.shadow.camera.top = 26;
    this.sunLight.shadow.camera.bottom = -26;
    this.sunLight.shadow.bias = -0.0007;
    this.sunLight.shadow.normalBias = 0.035;
    this.sunLight.target.position.set(0, 0, 0);
    scene.add(this.sunLight, this.sunLight.target);

    this.hemi = new HemisphereLight(new Color('#b6d2d2'), new Color('#6d775e'), 1.15);
    scene.add(this.hemi);
    scene.add(this.group);

    this.fog = new FogExp2(new Color('#d7c6b4').getHex(), 0.0095);
    scene.fog = this.fog;

    const cloudTex = cloudSprite();
    // A painterly sky layer that stays just above the visible horizon.
    {
      const anchors: [number, number, number, number][] = [
        [-1.25, 0.1, 164, 0.34],
        [-0.92, 0.18, 118, 0.38],
        [-0.58, 0.27, 132, 0.42],
        [-0.2, 0.12, 72, 0.24],
        [0.2, 0.24, 148, 0.42],
        [0.58, 0.16, 104, 0.36],
        [0.92, 0.31, 154, 0.34],
        [1.28, 0.14, 92, 0.28],
      ];
      for (const [az, elevation, size, opacity] of anchors) {
        const material = new SpriteMaterial({
          map: cloudTex,
          transparent: true,
          opacity,
          depthWrite: false,
          color: new Color('#f8e4cf'),
          fog: false,
        });
        const sprite = new Sprite(material);
        sprite.scale.set(size, size * 0.32, 1);
        sprite.renderOrder = 3;
        this.skyClouds.push(sprite);
        this.group.add(sprite);
        this.skyAnchors.push({ az, elevation, size });
      }
    }

    this.distantPlanet = new Mesh(
      new SphereGeometry(7, 32, 24),
      new MeshBasicMaterial({
        color: new Color('#cab6cd'),
        transparent: true,
        opacity: 0.62,
        fog: false,
        depthWrite: false,
      }),
    );
    {
      const up = PLACES.start.dir;
      const { north, east } = tangentBasis(up);
      const towardRose = PLACES.rose.dir.clone().sub(up).projectOnPlane(up).normalize();
      const skyDirection = up
        .clone()
        .multiplyScalar(0.45)
        .addScaledVector(towardRose, 0.9)
        .addScaledVector(east, -0.62)
        .addScaledVector(north, 0.34)
        .normalize();
      this.distantPlanet.position.copy(skyDirection).multiplyScalar(250);
      this.distantPlanet.scale.setScalar(1.1);
    }
    this.group.add(this.distantPlanet);

    this.distantRing = new Mesh(
      new RingGeometry(10, 15, 64),
      new MeshBasicMaterial({ color: new Color('#d9bfae'), transparent: true, opacity: 0.24, side: 2, fog: false, depthWrite: false }),
    );
    this.distantRing.visible = false;
    this.distantRing.position.copy(this.distantPlanet.position);
    this.distantRing.rotation.set(Math.PI * 0.64, 0.35, 0.2);
    this.group.add(this.distantRing);

    this.moon = new Mesh(
      new SphereGeometry(3.2, 16, 12),
      new MeshBasicMaterial({ color: new Color('#f3e4cf'), transparent: true, opacity: 0.9, fog: false }),
    );
    this.moon.position.set(-150, 60, 90);
    this.group.add(this.moon);

    this.update(0, 0.686, 0, quality);
  }

  private makeStars(seed: number, count: number, size: number, radius: number): Points {
    const rng = new Rng(seed);
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const z = rng.range(-1, 1);
      const theta = rng.range(0, Math.PI * 2);
      const r = Math.sqrt(1 - z * z);
      positions[i * 3] = Math.cos(theta) * r * radius;
      positions[i * 3 + 1] = z * radius;
      positions[i * 3 + 2] = Math.sin(theta) * r * radius;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    const material = new PointsMaterial({
      map: starSprite(),
      color: new Color('#fff2cf'),
      transparent: true,
      opacity: 0,
      size,
      sizeAttenuation: false,
      depthWrite: false,
      blending: AdditiveBlending,
      alphaTest: 0.01,
      fog: false,
    });
    const points = new Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = -90;
    return points;
  }

  update(dt: number, timeOfDay: number, time: number, quality: string): void {
    const hour = (((timeOfDay % 1) + 1) % 1) * 24;
    const elevation = Math.sin(((hour - 6) / 24) * Math.PI * 2);
    const azimuth = ((hour + 7) / 24) * Math.PI * 2;
    this.sunDirection
      .set(
        Math.cos(azimuth) * Math.sqrt(Math.max(0, 1 - elevation * elevation)),
        elevation,
        Math.sin(azimuth) * Math.sqrt(Math.max(0, 1 - elevation * elevation)),
      )
      .normalize();
    this.sunDir.copy(this.sunDirection);
    const day = smoothstep(-0.12, 0.32, elevation);
    const warm = 1 - smoothstep(0.0, 0.38, Math.abs(elevation));
    const nightTarget = 1 - smoothstep(-0.18, 0.06, elevation);
    this.currentNight = nightTarget;
    this.currentDaylight = day;

    const goldenMix = clamp(warm * 0.86);
    const p = this.palettes;
    p.top.copy(DAY.top).lerp(NIGHT.top, nightTarget).lerp(GOLDEN.top, goldenMix * 0.58);
    p.horizon.copy(DAY.horizon).lerp(NIGHT.horizon, nightTarget).lerp(GOLDEN.horizon, goldenMix * 0.48);
    p.bottom.copy(DAY.bottom).lerp(NIGHT.bottom, nightTarget).lerp(GOLDEN.bottom, goldenMix * 0.72);
    p.sun.copy(DAY.sun).lerp(NIGHT.sun, nightTarget).lerp(GOLDEN.sun, goldenMix * 0.7);
    p.nebulaA.copy(DAY.nebulaA).lerp(NIGHT.nebulaA, nightTarget);
    p.nebulaB.copy(DAY.nebulaB).lerp(NIGHT.nebulaB, nightTarget);
    p.fog.copy(DAY.fog).lerp(NIGHT.fog, nightTarget).lerp(GOLDEN.fog, goldenMix * 0.5);
    p.hemiSky.copy(DAY.hemiSky).lerp(NIGHT.hemiSky, nightTarget);
    p.hemiGround.copy(DAY.hemiGround).lerp(NIGHT.hemiGround, nightTarget);

    this.material.uniforms.uTop.value.copy(p.top);
    this.material.uniforms.uHorizon.value.copy(p.horizon);
    this.material.uniforms.uBottom.value.copy(p.bottom);
    this.material.uniforms.uSunColor.value.copy(p.sun);
    this.material.uniforms.uNebulaA.value.copy(p.nebulaA);
    this.material.uniforms.uNebulaB.value.copy(p.nebulaB);
    this.material.uniforms.uNight.value = nightTarget;
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uSunDir.value.copy(this.sunDirection);

    this.fog.color.copy(p.fog);
    this.fog.density = 0.0078 + nightTarget * 0.0022;
    this.hemi.color.copy(p.hemiSky);
    this.hemi.groundColor.copy(p.hemiGround);
    this.hemi.intensity = 0.34 + day * 0.75;

    const lightDir = elevation >= 0 ? this.sunDirection : this.sunDirection.clone().negate();
    this.sunLight.position.copy(lightDir).multiplyScalar(46);
    this.sunLight.intensity = elevation >= 0 ? 1.9 + day * 1.9 : 0.38 + nightTarget * 0.2;
    this.sunLight.color.set(elevation > 0.15 ? '#ffe3bc' : '#efb190');
    if (nightTarget > 0.6) this.sunLight.color.set('#93a9ce');

    const starOpacity = smoothstep(0.2, 0.9, nightTarget);
    (this.stars.material as PointsMaterial).opacity = starOpacity * 0.75;
    (this.brightStars.material as PointsMaterial).opacity = starOpacity;
    this.stars.rotation.y += dt * 0.004;
    this.brightStars.rotation.y += dt * 0.005;

    for (let i = 0; i < this.clouds.length; i++) {
      const cloud = this.clouds[i];
      const mat = cloud.material as SpriteMaterial;
      mat.opacity = (0.24 + day * 0.2) * (0.72 + (i % 5) * 0.08);
      mat.color.copy(DAY.horizon).lerp(NIGHT.horizon, nightTarget * 0.7);
      mat.rotation += dt * 0.0012;
      cloud.position.applyAxisAngle(new Vector3(0, 1, 0), dt * 0.0018);
    }
    for (const cloud of this.skyClouds) {
      const mat = cloud.material as SpriteMaterial;
      mat.opacity = 0.15 + day * 0.28;
      mat.color.copy(DAY.horizon).lerp(NIGHT.horizon, nightTarget * 0.6);
    }
    this.distantPlanet.rotation.y += dt * 0.008;
    this.distantRing.rotation.z += dt * 0.002;
    this.moon.position.copy(this.sunDirection).multiplyScalar(-1).multiplyScalar(260);
    this.moon.visible = nightTarget > 0.15;
    (this.moon.material as MeshBasicMaterial).opacity = nightTarget * 0.8;
    this.sunLight.castShadow = quality !== 'low' && (day > 0.15 || nightTarget > 0.6);
  }

  /**
   * The clouds live on a large celestial dome, but in screen terms they sit
   * just above the horizon. Follow the camera's translation/orientation so the
   * opening vista always has a composed sky.
   */
  updateSkyClouds(camera: Camera): void {
    const forward = new Vector3();
    camera.getWorldDirection(forward);
    const up = camera.up.clone().normalize();
    const right = new Vector3().crossVectors(forward, up).normalize();
    for (let i = 0; i < this.skyClouds.length; i++) {
      const cloud = this.skyClouds[i];
      const anchor = this.skyAnchors[i];
      if (!anchor) continue;
      const dir = forward
        .clone()
        .addScaledVector(right, Math.tan(anchor.az))
        .addScaledVector(up, anchor.elevation)
        .normalize();
      cloud.position.copy(camera.position).addScaledVector(dir, 300);
    }
  }

  get horizonColor(): Color {
    return this.palettes.horizon;
  }

  get fogColor(): Color {
    return this.fog.color;
  }

  setQuality(quality: 'high' | 'balanced' | 'low'): void {
    const enabled = quality !== 'low';
    this.sunLight.castShadow = enabled;
    this.sunLight.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }
  }
}
