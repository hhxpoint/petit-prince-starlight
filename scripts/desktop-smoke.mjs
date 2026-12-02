import { _electron as electron } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';

const electronPath = path.resolve('node_modules/electron/dist/electron.exe');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({
  executablePath: electronPath,
  args: [path.resolve('desktop/main.cjs')],
  env,
  timeout: 120000,
});
const page = await app.firstWindow({ timeout: 120000 });
const logs = [];
page.on('console', (m) => {
  if (m.type() === 'error') logs.push(m.text());
});
page.on('pageerror', (e) => logs.push(String(e.stack || e.message)));
await page.waitForTimeout(8000);
const snapshot = await page.evaluate(() => (window.__STARLIGHT__ ? window.__STARLIGHT__.snapshot() : null));
fs.mkdirSync('artifacts', { recursive: true });
await page.screenshot({ path: 'artifacts/desktop.png' });
console.log(JSON.stringify({ title: await page.title(), snapshot, logs }, null, 2));
await app.close();
