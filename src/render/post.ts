import {
  Color,
  HalfFloatType,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { Scene, Camera } from 'three';

const gradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.28 },
    uGrain: { value: 0.018 },
    uSaturation: { value: 1.04 },
    uWarm: { value: 0.014 },
    uResolution: { value: new Vector2(1, 1) },
    uFade: { value: 0 },
    uNight: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uSaturation;
    uniform float uWarm;
    uniform vec2 uResolution;
    uniform float uFade;
    uniform float uNight;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime * 0.017) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;
      vec3 col = texture2D(tDiffuse, uv).rgb;
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, uSaturation);
      col = mix(col, smoothstep(0.0, 1.0, col), 0.14);
      vec3 shadowTint = vec3(0.92, 0.98, 1.07);
      vec3 lightTint = vec3(1.04, 1.0, 0.94);
      col *= mix(shadowTint, lightTint, smoothstep(0.18, 0.82, luma));
      col.r += uWarm * (0.6 + luma);
      col.g += uWarm * 0.3;
      col.b -= uWarm * 0.45;

      // a whisper of paint bleed at the frame edges
      vec2 dir = uv - 0.5;
      float edge = smoothstep(0.22, 0.78, length(dir));
      col += vec3(0.035, 0.04, 0.05) * edge * uNight * 0.28;

      float vignette = smoothstep(0.82, 0.28, length(dir));
      col *= mix(1.0 - uVignette, 1.0, vignette);

      float grain = hash(uv * uResolution) - 0.5;
      col += grain * uGrain * (0.65 + luma * 0.5);

      // fade to ink, used for transitions
      vec3 ink = vec3(0.035, 0.055, 0.078);
      col = mix(col, ink, uFade);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class PostPipeline {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: Camera;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private grade: ShaderPass | null = null;
  private width = 1;
  private height = 1;
  private enabled: boolean;
  private quality: 'high' | 'balanced' | 'low';
  private fade = 0;

  constructor(
    renderer: WebGLRenderer,
    scene: Scene,
    camera: Camera,
    width: number,
    height: number,
    quality: 'high' | 'balanced' | 'low',
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.width = width;
    this.height = height;
    this.quality = quality;
    this.enabled = quality !== 'low';
    this.build();
  }

  private build(): void {
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.bloom = null;
      this.grade = null;
    }
    if (!this.enabled) return;
    const target = new WebGLRenderTarget(this.width, this.height, {
      type: HalfFloatType,
      samples: this.quality === 'high' ? 4 : 2,
    });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(this.width, this.height);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(
      new Vector2(this.width, this.height),
      this.quality === 'high' ? 0.38 : 0.28,
      0.56,
      0.82,
    );
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(gradeShader);
    this.grade.material.uniforms.uResolution.value.set(this.width, this.height);
    this.grade.renderToScreen = true;
    this.composer.addPass(this.grade);
  }

  setQuality(quality: 'high' | 'balanced' | 'low'): void {
    if (quality === this.quality) return;
    this.quality = quality;
    this.enabled = quality !== 'low';
    this.build();
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.composer?.setSize(this.width, this.height);
    if (this.grade) this.grade.material.uniforms.uResolution.value.set(this.width, this.height);
    if (this.bloom) this.bloom.setSize(this.width, this.height);
  }

  updateState(time: number, night: number, grain: boolean): void {
    if (!this.grade) return;
    this.grade.material.uniforms.uTime.value = time;
    this.grade.material.uniforms.uNight.value = night;
    this.grade.material.uniforms.uGrain.value = grain ? 0.012 + night * 0.006 : 0;
    this.grade.material.uniforms.uWarm.value = 0.011 + night * 0.006;
    this.grade.material.uniforms.uVignette.value = 0.24 + night * 0.07;
    this.grade.material.uniforms.uFade.value = this.fade;
    if (this.bloom) this.bloom.strength = (this.quality === 'high' ? 0.36 : 0.25) + night * 0.1;
  }

  setFade(fade: number): void {
    this.fade = Math.max(0, Math.min(1, fade));
    if (this.grade) this.grade.material.uniforms.uFade.value = this.fade;
  }

  render(): void {
    if (!this.enabled || !this.composer) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.composer.render();
  }

  dispose(): void {
    this.composer?.dispose();
    this.composer = null;
  }
}

export const postUniforms = (pass: ShaderPass): Record<string, unknown> => pass.material.uniforms;
export type { Color };
