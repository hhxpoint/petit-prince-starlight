import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox', '--ignore-gpu-blocklist'],
});

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  if (!ok) console.log('FAIL', name, detail);
};

const regionCenter = async (page, id) =>
  page.evaluate((regionId) => {
    const hud = window.__STARLIGHT__.hud;
    const r = hud.regions.find((item) => item.id === regionId);
    if (!r) return null;
    return { x: r.x + r.w / 2, y: r.y + r.h / 2, w: r.w, h: r.h };
  }, id);

// Desktop: title -> intro -> playing -> reload -> continue
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e.message)));
  await page.goto('http://127.0.0.1:5179/?fresh=1&quality=low&instant=1', { waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);
  let snap = await page.evaluate(() => window.__STARLIGHT__.game.getSnapshot());
  check('title screen shows after boot', snap.phase === 'title', JSON.stringify(snap));
  const start = await regionCenter(page, 'start');
  check('title has a start button', Boolean(start), JSON.stringify(start));
  if (start) {
    await page.mouse.click(start.x, start.y);
    await page.waitForTimeout(1200);
    snap = await page.evaluate(() => window.__STARLIGHT__.game.getSnapshot());
    check('start opens the intro dialogue', snap.phase === 'dialogue', snap.phase);
    const intro = await page.evaluate(() => ({
      lines: window.__STARLIGHT__.game.dialogueLines.length,
      speaker: window.__STARLIGHT__.game.dialogueLines[0]?.speaker,
    }));
    check('intro has original lines', intro.lines >= 3, JSON.stringify(intro));

    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Space');
      await page.waitForTimeout(250);
    }
    await page.waitForTimeout(400);
    snap = await page.evaluate(() => window.__STARLIGHT__.game.getSnapshot());
    check('intro ends in playable state', snap.phase === 'playing', snap.phase);
    await page.keyboard.press('e');
    await page.waitForTimeout(600);
    const water = await page.evaluate(() => window.__STARLIGHT__.game.state.progress.water);
    check('rose interaction works after intro', water === 1, String(water));
    await page.waitForTimeout(800);
    await page.screenshot({ path: 'artifacts/ui-desktop.png' });
  }

  await page.goto('http://127.0.0.1:5179/?quality=low&instant=1', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  const titleState = await page.evaluate(() => ({
    phase: window.__STARLIGHT__.game.getSnapshot().phase,
    hasSave: window.__STARLIGHT__.hud.state.hasSave,
    continueRegion: Boolean(window.__STARLIGHT__.hud.regions.find((r) => r.id === 'continue')),
  }));
  check('reload returns to title with a save', titleState.phase === 'title' && titleState.hasSave, JSON.stringify(titleState));
  if (titleState.continueRegion) {
    const cont = await regionCenter(page, 'continue');
    await page.mouse.click(cont.x, cont.y);
    await page.waitForTimeout(1200);
    snap = await page.evaluate(() => window.__STARLIGHT__.game.getSnapshot());
    check('continue resumes the journey', snap.phase === 'playing' && snap.progress.water === 1, JSON.stringify(snap));
  } else {
    check('continue button appears for a save', false);
  }
  check('no desktop page errors', errors.length === 0, errors.join('\n'));
  await page.screenshot({ path: 'artifacts/ui-continued.png' });
  await context.close();
}

// Mobile: title, touch start, intro, HUD layout
{
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e.message)));
  await page.goto('http://127.0.0.1:5179/?fresh=1&quality=low&instant=1', { waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);
  const touchState = await page.evaluate(() => ({
    isTouch: window.__STARLIGHT__.hud.state.touch,
    phase: window.__STARLIGHT__.game.getSnapshot().phase,
    regions: window.__STARLIGHT__.hud.regions.map((r) => r.id),
  }));
  check('mobile activates touch UI', touchState.isTouch === true, JSON.stringify(touchState));
  const start = await regionCenter(page, 'start');
  if (start) {
    await page.touchscreen.tap(start.x, start.y);
    await page.waitForTimeout(1200);
    const phase = await page.evaluate(() => window.__STARLIGHT__.game.getSnapshot().phase);
    check('touch start begins the intro', phase === 'dialogue', phase);
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Space');
      await page.waitForTimeout(250);
    }
    await page.waitForTimeout(500);
    await page.screenshot({ path: 'artifacts/ui-mobile.png' });
    const play = await page.evaluate(() => ({
      phase: window.__STARLIGHT__.game.getSnapshot().phase,
      regions: window.__STARLIGHT__.hud.regions.map((r) => r.id),
    }));
    check('mobile reaches playable state', play.phase === 'playing', JSON.stringify(play));
  } else {
    check('mobile has a start button', false);
  }
  check('no mobile page errors', errors.length === 0, errors.join('\n'));
  await context.close();
}

console.log(JSON.stringify({ results }, null, 2));
await browser.close();
process.exit(results.every((r) => r.ok) ? 0 : 1);
