import './style.css';
import { installCanvasFactory } from './core/canvas';
import { clearSave } from './game/save';
import { Game } from './game/game';
import { WebPlatform } from './platform/web';
import { Hud } from './ui/hud';

const canvas = document.getElementById('game') as HTMLCanvasElement | null;
const boot = document.getElementById('boot');

const fatal = (message: string): void => {
  boot?.classList.add('hidden');
  if (!canvas) return;
  const panel = document.createElement('div');
  panel.style.cssText = [
    'position:fixed',
    'inset:0',
    'display:flex',
    'flex-direction:column',
    'align-items:center',
    'justify-content:center',
    'gap:18px',
    'padding:32px',
    'background:#0d1624',
    'color:#f3e8d2',
    'text-align:center',
    'font-family:"Songti SC","STSong",serif',
    'z-index:50',
  ].join(';');
  panel.innerHTML = `
    <div style="font-size:11px;letter-spacing:.36em;opacity:.45">B-612 · SIGNAL LOST</div>
    <div style="font-size:30px;letter-spacing:.12em">星球暂时藏进了云里</div>
    <div style="font-size:13px;line-height:2;opacity:.62;max-width:560px">${message}<br/>请使用支持 WebGL 2 的现代浏览器，或更新显卡驱动后再试。</div>
  `;
  document.body.appendChild(panel);
};

if (!canvas) {
  fatal('找不到游戏画布。');
} else {
  try {
    const query = new URLSearchParams(window.location.search);
    if (query.get('fresh') === '1') {
      const platform = new WebPlatform(canvas, navigator.userAgent.includes('Electron') ? 'desktop' : 'web');
      clearSave(platform.storage);
    }
    const platform = new WebPlatform(canvas, navigator.userAgent.includes('Electron') ? 'desktop' : 'web');
    installCanvasFactory((width, height) => platform.makeCanvas(width, height));
    const hud = new Hud(platform);
    const game = new Game({
      canvas,
      platform,
      hud,
      autoStart: query.get('play') === '1',
      query,
    });
    game.start();

    Object.defineProperty(window, '__STARLIGHT__', {
      value: {
        game,
        hud,
        platform,
        snapshot: () => game.getSnapshot(),
      },
      configurable: true,
    });

    window.addEventListener('beforeunload', () => {
      // The game autosaves every few seconds; this is only a safety net.
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[B-612]', error);
    fatal(message || '未知错误');
  }
}
