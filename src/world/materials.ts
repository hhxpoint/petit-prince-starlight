import {
  BackSide,
  Color,
  DataTexture,
  FloatType,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  RedFormat,
  type Material,
  type Side,
  type Object3D,
} from 'three';
import type { QualityMode } from '../game/progress';

export const COLORS = {
  ink: '#243138',
  deepInk: '#16222b',
  cream: '#f2e2c4',
  gold: '#e8c78d',
  goldLight: '#f6e1b5',
  rose: '#d98591',
  roseLight: '#efb5b7',
  leaf: '#89a36e',
  leafLight: '#b0bf83',
  leafDeep: '#5f785d',
  trunk: '#715f4e',
  earth: '#a58e73',
  stone: '#a79a88',
  water: '#79a8a6',
  coat: '#577783',
  coatLight: '#71929b',
  hair: '#e7c88f',
  fox: '#c9794f',
  foxLight: '#e5a272',
  smoke: '#a1a49a',
} as const;

let toonGradient: DataTexture | null = null;

export const getToonGradient = (): DataTexture => {
  if (toonGradient) return toonGradient;
  const data = new Uint8Array([22, 60, 118, 178, 255]);
  toonGradient = new DataTexture(data, data.length, 1, RedFormat);
  toonGradient.minFilter = NearestFilter;
  toonGradient.magFilter = NearestFilter;
  toonGradient.generateMipmaps = false;
  toonGradient.needsUpdate = true;
  return toonGradient;
};

export interface MaterialOptions {
  flat?: boolean;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  side?: Side;
  depthWrite?: boolean;
}

export const standard = (color: string | Color, options: MaterialOptions = {}): MeshStandardMaterial =>
  new MeshStandardMaterial({
    color: color instanceof Color ? color : new Color(color),
    roughness: options.roughness ?? 0.88,
    metalness: options.metalness ?? 0,
    flatShading: options.flat ?? true,
    emissive: new Color(options.emissive ?? '#000000'),
    emissiveIntensity: options.emissiveIntensity ?? 0,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    depthWrite: options.depthWrite ?? true,
    ...(options.side !== undefined ? { side: options.side } : {}),
  });

/** Add a cheap inverted hull outline to a mesh. Only use on hero objects. */
export const outline = (
  mesh: Mesh,
  color = COLORS.deepInk,
  thickness = 0.028,
  opacity = 0.72,
): Mesh => {
  const shell = new Mesh(
    mesh.geometry,
    new MeshBasicMaterial({
      color: new Color(color),
      side: BackSide,
      transparent: opacity < 1,
      opacity,
      depthWrite: false,
    }),
  );
  shell.scale.setScalar(1 + thickness);
  shell.renderOrder = (mesh.renderOrder ?? 0) - 1;
  shell.castShadow = false;
  shell.receiveShadow = false;
  mesh.add(shell);
  return shell;
};

export const setShadows = (object: Object3D, cast = true, receive = true): void => {
  object.traverse((child) => {
    if (child instanceof Mesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
};

export const disposeObject = (object: Object3D): void => {
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    child.geometry.dispose();
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) disposeMaterial(material);
  });
};

export const disposeMaterial = (material: Material): void => {
  material.dispose();
};

export const qualityTier = (mode: QualityMode, isTouch: boolean, dpr: number): 'high' | 'balanced' | 'low' => {
  if (mode === 'high' || mode === 'balanced' || mode === 'low') return mode;
  if (isTouch) return 'balanced';
  return dpr > 2 ? 'balanced' : 'high';
};

export const isWebGL2 = (gl: WebGLRenderingContext | WebGL2RenderingContext): boolean =>
  typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
