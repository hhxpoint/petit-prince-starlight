import { chromium } from 'playwright-core';
import fs from 'node:fs';

const bundle = fs.readFileSync('dist-wechat/game.js', 'utf8');
const width = Number(process.env.MINI_W ?? 960);
const height = Number(process.env.MINI_H ?? 540);
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width, height } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.stack || e.message)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
await page.setContent(`<!doctype html><html><body style="margin:0;background:#0b1220;overflow:hidden"><div id="stage" style="position:fixed;inset:0"></div></body></html>`);
await page.evaluate(({ width, height }) => {
  const listeners = {};
  window.__wxTouch = (type, id, x, y) => {
    const cb = listeners[type];
    if (!cb) return;
    const touch = { identifier: id, clientX: x, clientY: y };
    cb({ changedTouches: [touch], touches: type === 'touchend' ? [] : [touch] });
  };
  window.__wxStorage = new Map();
  window.wx = {
    getWindowInfo: () => ({ windowWidth: width, windowHeight: height, pixelRatio: 1 }),
    getSystemInfoSync: () => ({ windowWidth: width, windowHeight: height, pixelRatio: 1 }),
    createCanvas: () => {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      c.style.cssText = `position:fixed;inset:0;width:${width}px;height:${height}px;display:block`;
      document.getElementById('stage').appendChild(c);
      window.__wxMainCanvas = c;
      return c;
    },
    createOffscreenCanvas: ({ width: w, height: h }) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    },
    onTouchStart: (cb) => (listeners.touchstart = cb),
    onTouchMove: (cb) => (listeners.touchmove = cb),
    onTouchEnd: (cb) => (listeners.touchend = cb),
    onTouchCancel: (cb) => (listeners.touchcancel = cb),
    onWindowResize: () => undefined,
    onShow: () => undefined,
    onHide: () => undefined,
    getStorageSync: (k) => window.__wxStorage.get(k) ?? '',
    setStorageSync: (k, v) => window.__wxStorage.set(k, v),
    removeStorageSync: (k) => window.__wxStorage.delete(k),
    showModal: () => undefined,
    exitMiniProgram: () => undefined,
  };
}, { width, height });
await page.addScriptTag({ content: bundle });
await page.waitForTimeout(6000);
await page.evaluate(() => {
  const g = window.__STARLIGHT__.game;
  g.beginSession(false, true, true);
  g.state.progress.b612Complete = true;
  g.state.progress.travelUnlocked = true;
  g.state.progress.fox = true;
  g.state.progress.roseMemories = ['lamplighter'];
  g.enterPlanet('lamplighter');
  g.refreshHud(true);
  g.openStarMap();
});
await page.waitForTimeout(1600);
const snapshot = await page.evaluate(() => ({
  game: window.__STARLIGHT__?.snapshot?.() ?? null,
  hud: window.__STARLIGHT__?.hud?.getState() ?? null,
}));
await page.screenshot({ path: `artifacts/mini-map-${width}x${height}.png` });
console.log(JSON.stringify({ width, height, snapshot, errors }, null, 2));
await browser.close();
