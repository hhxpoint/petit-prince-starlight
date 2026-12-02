import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-gpu-sandbox'],
});
const configs = [
  { label: 'B612 auto', planet: 'b612', quality: 'auto' },
  { label: 'B612 high', planet: 'b612', quality: 'high' },
  { label: 'B329 auto', planet: 'lamplighter', quality: 'auto' },
  { label: 'B329 high', planet: 'lamplighter', quality: 'high' },
  { label: 'B328 auto', planet: 'merchant', quality: 'auto' },
  { label: 'B325 auto', planet: 'king', quality: 'auto' },
];
for (const c of configs) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(`http://127.0.0.1:5179/?play=1&fresh=1&quality=${c.quality}&instant=1`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1600);
  if (c.planet !== 'b612') {
    await page.evaluate((planet) => {
      const g = window.__STARLIGHT__.game;
      g.state.progress.b612Complete = true;
      g.state.progress.travelUnlocked = true;
      g.state.progress.fox = true;
      g.enterPlanet(planet);
    }, c.planet);
  }
  await page.waitForTimeout(2800);
  const info = await page.evaluate(async () => {
    const g = window.__STARLIGHT__.game;
    const start = performance.now();
    let frames = 0;
    await new Promise((resolve) => {
      const tick = () => {
        frames++;
        if (performance.now() - start >= 3500) resolve(undefined);
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    return {
      measured: Number((frames / ((performance.now() - start) / 1000)).toFixed(1)),
      quality: g.quality,
      planet: g.activePlanet,
      fps: Number(g.fps.toFixed(1)),
      drawCalls: g.renderer.info.render.calls,
      triangles: g.renderer.info.render.triangles,
    };
  });
  console.log(c.label, JSON.stringify(info));
  await page.close();
}
await browser.close();
