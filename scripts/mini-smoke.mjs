import { chromium } from 'playwright-core';
import fs from 'node:fs';

const bundle = fs.readFileSync('dist-wechat/game.js', 'utf8');

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.stack || e.message)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});

await page.setContent(`<!doctype html><html><body style="margin:0;background:#0b1220;overflow:hidden">
<div id="stage" style="position:fixed;inset:0"></div></body></html>`);

await page.evaluate(() => {
  const listeners = {};
  window.__wxTouch = (type, id, x, y) => {
    const cb = listeners[type];
    if (!cb) return;
    const touch = { identifier: id, clientX: x, clientY: y };
    cb({ changedTouches: [touch], touches: type === 'touchend' ? [] : [touch] });
  };
  window.__wxStorage = new Map();
  window.wx = {
    getWindowInfo: () => ({ windowWidth: 960, windowHeight: 540, pixelRatio: 1 }),
    getSystemInfoSync: () => ({ windowWidth: 960, windowHeight: 540, pixelRatio: 1 }),
    createCanvas: () => {
      const c = document.createElement('canvas');
      c.width = 960;
      c.height = 540;
      c.style.cssText = 'position:fixed;inset:0;width:960px;height:540px;display:block';
      document.getElementById('stage').appendChild(c);
      window.__wxMainCanvas = c;
      return c;
    },
    createOffscreenCanvas: ({ width, height }) => {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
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
    showModal: (opts) => console.log('WX MODAL', opts.title, opts.content),
    exitMiniProgram: () => undefined,
  };
});

await page.addScriptTag({ content: bundle });
await page.waitForTimeout(9000);
const snapshot = await page.evaluate(() => {
  try {
    return {
      hasGame: Boolean(window.__STARLIGHT__),
      snapshot: window.__STARLIGHT__?.snapshot?.() ?? null,
      canvas: window.__wxMainCanvas ? { width: window.__wxMainCanvas.width, height: window.__wxMainCanvas.height } : null,
    };
  } catch (e) {
    return { error: String(e) };
  }
});
await page.screenshot({ path: 'artifacts/mini-smoke.png' });
console.log(JSON.stringify({ snapshot, errors }, null, 2));
await browser.close();

