/**
 * WeChat mini-game entry.
 *
 * The adapter must be evaluated before any module that touches `window` or
 * `document` (notably three.js). Keep this file as the first import.
 */
import './adapter';
import { bootWechat } from './boot';

declare const wx: any;

try {
  bootWechat();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  // eslint-disable-next-line no-console
  console.error('[B-612] failed to boot WeChat mini game', error);
  try {
    wx.showModal({ title: '星球暂时藏进了云里', content: message, showCancel: false });
  } catch {
    /* ignore */
  }
}
