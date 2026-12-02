export type PlatformKind = 'web' | 'wechat' | 'desktop';

export interface Canvas2DLike {
  width: number;
  height: number;
  getContext(contextId: '2d', options?: CanvasRenderingContext2DSettings): CanvasRenderingContext2D | null;
  toDataURL?(type?: string): string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PointerInput {
  type: 'down' | 'move' | 'up' | 'cancel';
  x: number;
  y: number;
  id: number;
  button: number;
}

export interface KeyInput {
  type: 'down' | 'up';
  key: string;
  repeat: boolean;
}

export interface GamePlatform {
  readonly kind: PlatformKind;
  readonly isTouch: boolean;
  readonly pixelRatio: number;
  readonly storage: StorageLike;
  viewport(): { width: number; height: number };
  makeCanvas(width: number, height: number): Canvas2DLike;
  onPointer(handler: (event: PointerInput) => void): void;
  onKey(handler: (event: KeyInput) => void): void;
  onWheel(handler: (delta: number) => void): void;
  onResize(handler: (width: number, height: number) => void): void;
  onVisibility(handler: (hidden: boolean) => void): void;
  requestFrame(callback: (time: number) => void): number;
  cancelFrame(id: number): void;
  now(): number;
  setLoading?(visible: boolean): void;
  quit?(): void;
}
