import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const url = process.argv[2] ?? 'http://127.0.0.1:5179/';
const out = process.argv[3] ?? 'artifacts/check.png';
const width = Number(process.argv[4] ?? 1600);
const height = Number(process.argv[5] ?? 900);
const wait = Number(process.argv[6] ?? 7000);

fs.mkdirSync(path.dirname(out), { recursive: true });
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: [
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--disable-gpu-sandbox',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--hide-scrollbars',
  ],
});
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (msg) => logs.push(`[${msg.type()}] ${msg.text()}`));
page.on('pageerror', (err) => logs.push(`[pageerror] ${err.stack || err.message}`));
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(wait);
let snapshot = null;
try {
  snapshot = await page.evaluate(() => (window.__STARLIGHT__ ? window.__STARLIGHT__.snapshot() : null));
} catch (err) {
  logs.push(`[eval] ${err.message}`);
}
await page.screenshot({ path: out });
console.log(JSON.stringify({ url, out, snapshot, logs }, null, 2));
await browser.close();
