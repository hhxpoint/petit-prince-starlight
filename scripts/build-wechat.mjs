import { build } from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const out = path.join(root, 'dist-wechat');

await fs.rm(out, { recursive: true, force: true });
await fs.mkdir(out, { recursive: true });

const result = await build({
  entryPoints: [path.join(root, 'src/mini/entry.ts')],
  outfile: path.join(out, 'game.js'),
  bundle: true,
  minify: true,
  sourcemap: false,
  format: 'iife',
  target: ['es2018'],
  platform: 'browser',
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  logLevel: 'info',
  metafile: true,
});

await fs.copyFile(path.join(root, 'wechat/game.json'), path.join(out, 'game.json'));
await fs.copyFile(path.join(root, 'wechat/project.config.json'), path.join(out, 'project.config.json'));

const gameSize = (await fs.stat(path.join(out, 'game.js'))).size;
const total = gameSize + (await fs.stat(path.join(out, 'game.json'))).size;
if (gameSize > 4 * 1024 * 1024) {
  throw new Error(`WeChat main package is too large: ${(gameSize / 1024 / 1024).toFixed(2)} MB`);
}

console.log(
  JSON.stringify(
    {
      out,
      gameSize,
      mainPackageBytes: total,
      mainPackageLimit: 4 * 1024 * 1024,
      inputs: Object.keys(result.metafile?.inputs ?? {}).length,
    },
    null,
    2,
  ),
);
