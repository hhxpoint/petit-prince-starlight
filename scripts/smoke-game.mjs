import { chromium } from 'playwright-core';
import fs from 'node:fs';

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

const base = 'http://127.0.0.1:5179/';
const snapshot = () => page.evaluate(() => window.__STARLIGHT__.game.getSnapshot());

await page.goto(`${base}?play=1&fresh=1&quality=low&instant=1`, { waitUntil: 'networkidle' });
await page.waitForTimeout(4000);

const results = [];
const check = (name, condition, detail = '') => {
  results.push({ name, ok: Boolean(condition), detail });
  if (!condition) console.log('FAIL', name, detail);
};

let s = await snapshot();
check('starts in playing', s.phase === 'playing', JSON.stringify(s));
check('initial progress is empty', s.progress.water === 0);

await page.keyboard.press('e');
await page.waitForTimeout(700);
s = await snapshot();
check('first watering enters dialogue', s.progress.water === 1, JSON.stringify(s));
check('dialogue phase active', s.phase === 'dialogue', s.phase);

for (let i = 0; i < 2; i++) {
  await page.keyboard.press('Space');
  await page.waitForTimeout(250);
}
await page.waitForTimeout(400);
s = await snapshot();
check('dialogue can be advanced', s.phase === 'playing', s.phase);

await page.keyboard.press('e');
await page.waitForTimeout(500);
s = await snapshot();
check('second watering counts', s.progress.water === 2, JSON.stringify(s));

await page.keyboard.press('e');
await page.waitForTimeout(700);
s = await snapshot();
check('third watering completes the wish', s.progress.water === 3, JSON.stringify(s));
for (let i = 0; i < 2; i++) {
  await page.keyboard.press('Space');
  await page.waitForTimeout(250);
}

// Put the remaining wishes in place and face the final conversation.
const endingStart = await page.evaluate(() => {
  const g = window.__STARLIGHT__.game;
  g.state.progress = {
    ...g.state.progress,
    water: 3,
    baobabs: 5,
    vents: 2,
    lamp: true,
    fox: true,
    b612Complete: true,
    travelUnlocked: true,
    lamplighter: { met: true, lit: true },
    merchant: { met: true, counted: 3 },
    king: { met: true, commands: 3 },
    roseMemories: ['lamplighter', 'merchant', 'king'],
    foxMemories: ['lamplighter'],
    finished: false,
  };
  g.landmarks.update(0, g.time, g.state.progress, true);
  g.refreshHud(true);
  g.updatePromptHud(true);
  return { phase: g.phase, water: g.state.progress.water, memories: g.state.progress.roseMemories.length };
});
check('all wishes and memories can be assembled', endingStart.phase === 'playing' && endingStart.memories === 3, JSON.stringify(endingStart));

await page.keyboard.press('e');
await page.waitForTimeout(800);
s = await snapshot();
check('final rose interaction starts the ending dialogue', s.phase === 'dialogue', s.phase);

for (let i = 0; i < 14; i++) {
  if ((await snapshot()).phase === 'ending') break;
  await page.keyboard.press('Space');
  await page.waitForTimeout(220);
}
await page.waitForTimeout(800);
s = await snapshot();
check('ending phase reached', s.phase === 'ending', JSON.stringify(s));
check('journey marked finished', s.progress.finished === true, JSON.stringify(s.progress));

fs.mkdirSync('artifacts', { recursive: true });
await page.screenshot({ path: 'artifacts/ending.png' });
const saved = await page.evaluate(() => localStorage.getItem('petit-prince-starlight.save.v3'));
check('progress is saved', typeof saved === 'string' && saved.includes('"finished":true'), String(saved).slice(0, 120));

console.log(JSON.stringify({ results, errors, saved: Boolean(saved) }, null, 2));
await browser.close();
process.exit(results.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
