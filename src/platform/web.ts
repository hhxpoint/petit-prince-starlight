import type {
  Canvas2DLike,
  GamePlatform,
  KeyInput,
  PlatformKind,
  PointerInput,
  StorageLike,
} from './types';

class BrowserStorage implements StorageLike {
  getItem(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  setItem(key: string, value: string): void {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      /* private mode / storage full */
    }
  }

  removeItem(key: string): void {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}

export class WebPlatform implements GamePlatform {
  readonly kind: PlatformKind;
  readonly isTouch: boolean;
  readonly pixelRatio: number;
  readonly storage: StorageLike;
  private readonly canvas: HTMLCanvasElement;
  private pointerHandlers: ((event: PointerInput) => void)[] = [];
  private keyHandlers: ((event: KeyInput) => void)[] = [];
  private wheelHandlers: ((delta: number) => void)[] = [];
  private resizeHandlers: ((width: number, height: number) => void)[] = [];
  private visibilityHandlers: ((hidden: boolean) => void)[] = [];
  private activePointer: number | null = null;
  private bound = false;
  private loadingElement: HTMLElement | null = null;

  constructor(canvas: HTMLCanvasElement, kind: PlatformKind = 'web') {
    this.canvas = canvas;
    this.kind = kind;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.storage = new BrowserStorage();
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    this.isTouch = coarse || (navigator.maxTouchPoints ?? 0) > 1;
    this.loadingElement = document.getElementById('boot');
  }

  viewport(): { width: number; height: number } {
    return {
      width: Math.max(320, window.innerWidth),
      height: Math.max(240, window.innerHeight),
    };
  }

  makeCanvas(width: number, height: number): Canvas2DLike {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  onPointer(handler: (event: PointerInput) => void): void {
    this.pointerHandlers.push(handler);
    this.attach();
  }

  onKey(handler: (event: KeyInput) => void): void {
    this.keyHandlers.push(handler);
    this.attach();
  }

  onWheel(handler: (delta: number) => void): void {
    this.wheelHandlers.push(handler);
    this.attach();
  }

  onResize(handler: (width: number, height: number) => void): void {
    this.resizeHandlers.push(handler);
    this.attach();
  }

  onVisibility(handler: (hidden: boolean) => void): void {
    this.visibilityHandlers.push(handler);
    this.attach();
  }

  requestFrame(callback: (time: number) => void): number {
    return window.requestAnimationFrame(callback);
  }

  cancelFrame(id: number): void {
    window.cancelAnimationFrame(id);
  }

  now(): number {
    return performance.now();
  }

  setLoading(visible: boolean): void {
    if (!this.loadingElement) return;
    if (visible) {
      this.loadingElement.classList.remove('hidden');
      this.loadingElement.style.display = 'flex';
    } else {
      this.loadingElement.classList.add('hidden');
      // Some embedded browsers keep the transitioned overlay composited after
      // `visibility:hidden`; removing it from layout is deterministic and cheap.
      this.loadingElement.style.display = 'none';
    }
  }

  private attach(): void {
    if (this.bound) return;
    this.bound = true;

    const emitPointer = (type: PointerInput['type'], event: PointerEvent): void => {
      const x = event.clientX;
      const y = event.clientY;
      for (const handler of this.pointerHandlers) {
        handler({ type, x, y, id: event.pointerId, button: event.button });
      }
    };

    this.canvas.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.activePointer = event.pointerId;
      try {
        this.canvas.setPointerCapture(event.pointerId);
      } catch {
        /* ignore */
      }
      emitPointer('down', event);
    });

    this.canvas.addEventListener('pointermove', (event) => {
      if (this.activePointer !== null && event.pointerId !== this.activePointer) return;
      emitPointer('move', event);
    });

    const end = (event: PointerEvent): void => {
      if (this.activePointer !== null && event.pointerId !== this.activePointer) return;
      this.activePointer = null;
      emitPointer('up', event);
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', (event) => {
      this.activePointer = null;
      emitPointer('cancel', event);
    });
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());

    window.addEventListener('keydown', (event) => {
      const keys = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '];
      if (keys.includes(event.key.toLowerCase())) event.preventDefault();
      for (const handler of this.keyHandlers) {
        handler({ type: 'down', key: event.key.toLowerCase(), repeat: event.repeat });
      }
    });
    window.addEventListener('keyup', (event) => {
      for (const handler of this.keyHandlers) {
        handler({ type: 'up', key: event.key.toLowerCase(), repeat: false });
      }
    });

    window.addEventListener(
      'wheel',
      (event) => {
        for (const handler of this.wheelHandlers) handler(event.deltaY);
      },
      { passive: true },
    );

    const resize = (): void => {
      const { width, height } = this.viewport();
      for (const handler of this.resizeHandlers) handler(width, height);
    };
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', () => setTimeout(resize, 150));

    document.addEventListener('visibilitychange', () => {
      const hidden = document.hidden;
      for (const handler of this.visibilityHandlers) handler(hidden);
    });
  }
}
