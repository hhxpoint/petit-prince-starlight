import type { Canvas2DLike } from '../platform/types';

let canvasFactory: ((width: number, height: number) => Canvas2DLike) | null = null;

export const installCanvasFactory = (factory: (width: number, height: number) => Canvas2DLike): void => {
  canvasFactory = factory;
};

export const makeCanvas = (width: number, height: number): Canvas2DLike => {
  if (canvasFactory) return canvasFactory(width, height);
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c;
  }
  throw new Error('No canvas factory installed for this platform.');
};

export const get2D = (canvas: Canvas2DLike): CanvasRenderingContext2D => {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available.');
  return ctx;
};
