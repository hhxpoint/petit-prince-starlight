import { chromium } from 'playwright-core';

const base = process.env.BASE ?? 'http://127.0.0.1:5179';
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-gpu-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.stack || e.message)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});

await page.goto(`${base}?play=1&fresh=1&quality=low&instant=1`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1800);

const result = await page.evaluate(async () => {
  const g = window.__STARLIGHT__.game;
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const advance = async () => {
    let count = 0;
    while (g.phase === 'dialogue' && count < 40) {
      g.advanceDialogue();
      count++;
      await wait(150);
    }
    return count;
  };
  const target = (id) => g.storyPlanet.targets.find((t) => t.id === id);
  const log = [];

  g.state.progress = {
    ...g.state.progress,
    b612Complete: true,
    travelUnlocked: true,
    fox: true,
  };

  // B-329
  g.enterPlanet('lamplighter');
  await wait(300);
  g.interactWith(target('lamplighter'));
  await advance();
  await wait(250);
  g.interactWith(target('great-lamp'));
  await advance();
  await wait(350);
  const lampOverlay = g.overlay;
  g.toggleOverlay(null);
  await wait(200);
  const fox = g.activeTargets().find((t) => t.id === 'fox-memory');
  if (fox) {
    g.interactWith(fox);
    await advance();
  }
  log.push({
    planet: 'lamplighter',
    lit: g.state.progress.lamplighter.lit,
    memory: g.state.progress.roseMemories.includes('lamplighter'),
    fox: g.state.progress.foxMemories.includes('lamplighter'),
    mapOpened: lampOverlay === 'map',
  });

  // B-328
  g.enterPlanet('merchant');
  await wait(300);
  g.interactWith(target('merchant'));
  await advance();
  for (let i = 0; i < 3; i++) {
    await wait(220);
    g.interactWith(target(`jar-${i}`));
    await advance();
  }
  await wait(250);
  g.interactWith(target('merchant'));
  await advance();
  await wait(300);
  log.push({
    planet: 'merchant',
    counted: g.state.progress.merchant.counted,
    memory: g.state.progress.roseMemories.includes('merchant'),
  });

  // B-325
  g.enterPlanet('king');
  await wait(300);
  g.interactWith(target('king'));
  await advance();
  await wait(220);
  g.interactWith(target('sundial'));
  await advance();
  await wait(220);
  g.interactWith(target('king'));
  await advance();
  await wait(300);
  log.push({
    planet: 'king',
    commands: g.state.progress.king.commands,
    memory: g.state.progress.roseMemories.includes('king'),
  });

  // return and finish
  g.enterPlanet('b612');
  await wait(300);
  const rose = g.landmarks.targets.find((t) => t.kind === 'rose');
  g.interactWith(rose);
  await advance();
  await wait(500);
  log.push({ planet: 'b612', phase: g.phase, finished: g.state.progress.finished, memories: g.state.progress.roseMemories.length });
  return { log, snapshot: g.getSnapshot() };
});

await page.screenshot({ path: 'artifacts/chapter-smoke.png' });
console.log(JSON.stringify({ result, errors }, null, 2));
await browser.close();
if (errors.length || result.snapshot.phase !== 'ending' || !result.snapshot.progress.finished) process.exit(1);
