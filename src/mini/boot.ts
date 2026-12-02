import { installCanvasFactory } from '../core/canvas';
import { Game } from '../game/game';
import { Hud } from '../ui/hud';
import { env } from './adapter';

export const bootWechat = (): void => {
  installCanvasFactory((width, height) => env.platform.makeCanvas(width, height));
  const hud = new Hud(env.platform);
  const game = new Game({
    canvas: env.canvas,
    platform: env.platform,
    hud,
    context: env.gl,
  });
  game.start();
  (globalThis as any).__STARLIGHT__ = {
    game,
    hud,
    platform: env.platform,
    snapshot: () => game.getSnapshot(),
  };
};
