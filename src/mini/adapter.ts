declare const wx: any;

export interface WechatEnv {
  platform: import('../platform/types').GamePlatform;
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext | WebGL2RenderingContext;
}

const win = globalThis as any;

if (typeof win.window === 'undefined') win.window = globalThis;
if (typeof win.self === 'undefined') win.self = globalThis;

const info = (() => {
  try {
    if (wx.getWindowInfo) return wx.getWindowInfo();
  } catch {
    /* older base library */
  }
  try {
    return wx.getSystemInfoSync();
  } catch {
    return { windowWidth: 667, windowHeight: 375, pixelRatio: 2 };
  }
})();

const width = Math.max(320, Number(info.windowWidth ?? info.screenWidth ?? 667));
const height = Math.max(240, Number(info.windowHeight ?? info.screenHeight ?? 375));
const dpr = Math.max(1, Math.min(2, Number(info.pixelRatio ?? 2)));

const rawCanvas: any = wx.createCanvas();
rawCanvas.width = Math.round(width * dpr);
rawCanvas.height = Math.round(height * dpr);

const gl =
  rawCanvas.getContext('webgl2', {
    alpha: false,
    antialias: true,
    depth: true,
    stencil: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  }) ??
  rawCanvas.getContext('webgl', {
    alpha: false,
    antialias: true,
    depth: true,
    stencil: false,
    preserveDrawingBuffer: true,
  });

if (!gl) {
  throw new Error('WebGL is not available in this WeChat runtime.');
}

// A DOM-like adapter around the on-screen WeChat canvas. Three only needs
// width/height/style/getContext/events; proxying width/height keeps the raw
// canvas (and its drawing buffer) in sync when the renderer resizes.
const canvasProxy = {
  get width() {
    return rawCanvas.width;
  },
  set width(v: number) {
    rawCanvas.width = v;
  },
  get height() {
    return rawCanvas.height;
  },
  set height(v: number) {
    rawCanvas.height = v;
  },
  clientWidth: width,
  clientHeight: height,
  style: {},
  classList: {
    add: () => undefined,
    remove: () => undefined,
    toggle: () => undefined,
  },
  getContext: (type: string, attrs?: unknown) => rawCanvas.getContext(type, attrs),
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  setAttribute: () => undefined,
  getBoundingClientRect: () => ({ left: 0, top: 0, width, height, right: width, bottom: height }),
} as unknown as HTMLCanvasElement;

if (typeof win.devicePixelRatio === 'undefined') win.devicePixelRatio = dpr;
if (typeof win.innerWidth === 'undefined') win.innerWidth = width;
if (typeof win.innerHeight === 'undefined') win.innerHeight = height;
if (typeof win.navigator === 'undefined') {
  win.navigator = { userAgent: 'wechat-minigame', maxTouchPoints: 5 };
}
if (typeof win.matchMedia === 'undefined') {
  win.matchMedia = () => ({ matches: true, addListener: () => undefined, removeListener: () => undefined });
}
if (typeof win.addEventListener === 'undefined') win.addEventListener = () => undefined;
if (typeof win.removeEventListener === 'undefined') win.removeEventListener = () => undefined;
if (typeof win.performance === 'undefined') win.performance = { now: () => Date.now() };

const offscreen = (w: number, h: number): any => {
  if (wx.createOffscreenCanvas) {
    return wx.createOffscreenCanvas({ type: '2d', width: w, height: h });
  }
  const c = wx.createCanvas();
  c.width = w;
  c.height = h;
  return c;
};

if (typeof win.document === 'undefined') {
  win.document = {
    hidden: false,
    visibilityState: 'visible',
    createElement: (tag: string) => (tag === 'canvas' ? offscreen(1, 1) : {}),
    createElementNS: (_ns: string, tag: string) => (tag === 'canvas' ? offscreen(1, 1) : {}),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    body: { appendChild: () => undefined, removeChild: () => undefined },
  };
}
if (typeof win.location === 'undefined') win.location = { search: '' };

if (!win.requestAnimationFrame) {
  win.requestAnimationFrame = (cb: (t: number) => void): number =>
    setTimeout(() => cb(Date.now()), 16) as unknown as number;
  win.cancelAnimationFrame = (id: number): void => clearTimeout(id as unknown as ReturnType<typeof setTimeout>);
}
if (typeof win.setTimeout === 'undefined') win.setTimeout = setTimeout;
if (typeof win.clearTimeout === 'undefined') win.clearTimeout = clearTimeout;

if (rawCanvas.requestAnimationFrame) {
  win.requestAnimationFrame = (cb: (t: number) => void): number => rawCanvas.requestAnimationFrame(cb);
  win.cancelAnimationFrame = (id: number): void => rawCanvas.cancelAnimationFrame(id);
}

const pointerHandlers: ((event: import('../platform/types').PointerInput) => void)[] = [];
const keyHandlers: ((event: import('../platform/types').KeyInput) => void)[] = [];
const wheelHandlers: ((delta: number) => void)[] = [];
const resizeHandlers: ((width: number, height: number) => void)[] = [];
const visibilityHandlers: ((hidden: boolean) => void)[] = [];

const emitTouches = (type: 'down' | 'move' | 'up' | 'cancel', event: any): void => {
  const touches = event.changedTouches ?? event.touches ?? [];
  for (let i = 0; i < touches.length; i++) {
    const touch = touches[i];
    const x = touch.clientX ?? touch.pageX ?? touch.x ?? 0;
    const y = touch.clientY ?? touch.pageY ?? touch.y ?? 0;
    const id = touch.identifier ?? i;
    for (const handler of pointerHandlers) handler({ type, x, y, id, button: 0 });
  }
};

if (wx.onTouchStart) wx.onTouchStart((event: any) => emitTouches('down', event));
if (wx.onTouchMove) wx.onTouchMove((event: any) => emitTouches('move', event));
if (wx.onTouchEnd) wx.onTouchEnd((event: any) => emitTouches('up', event));
if (wx.onTouchCancel) wx.onTouchCancel((event: any) => emitTouches('cancel', event));

const resize = (): void => {
  try {
    if (wx.getWindowInfo) {
      const w = wx.getWindowInfo();
      for (const handler of resizeHandlers) handler(w.windowWidth, w.windowHeight);
    }
  } catch {
    /* no-op */
  }
};
if (wx.onWindowResize) wx.onWindowResize(resize);
if (wx.onShow) wx.onShow(() => { for (const handler of visibilityHandlers) handler(false); });
if (wx.onHide) wx.onHide(() => { for (const handler of visibilityHandlers) handler(true); });

const storage = {
  getItem(key: string): string | null {
    try {
      const value = wx.getStorageSync(key);
      return typeof value === 'string' && value.length ? value : null;
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      wx.setStorageSync(key, value);
    } catch {
      /* ignore */
    }
  },
  removeItem(key: string): void {
    try {
      wx.removeStorageSync(key);
    } catch {
      /* ignore */
    }
  },
};

const platform: WechatEnv['platform'] = {
  kind: 'wechat',
  isTouch: true,
  pixelRatio: dpr,
  storage,
  viewport: () => ({ width, height }),
  makeCanvas: (w: number, h: number) => offscreen(w, h),
  onPointer: (handler) => pointerHandlers.push(handler),
  onKey: (handler) => keyHandlers.push(handler),
  onWheel: (handler) => wheelHandlers.push(handler),
  onResize: (handler) => resizeHandlers.push(handler),
  onVisibility: (handler) => visibilityHandlers.push(handler),
  requestFrame: (cb) => win.requestAnimationFrame(cb),
  cancelFrame: (id) => win.cancelAnimationFrame(id),
  now: () => (win.performance?.now ? win.performance.now() : Date.now()),
  setLoading: () => undefined,
  quit: () => wx.exitMiniProgram?.(),
};

export const env: WechatEnv = {
  platform,
  canvas: canvasProxy,
  gl: gl as WebGLRenderingContext,
};

