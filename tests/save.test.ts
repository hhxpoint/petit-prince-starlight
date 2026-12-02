import { describe, expect, it } from 'vitest';
import {
  SAVE_KEY,
  clearSave,
  hasProgress,
  loadState,
  sanitizeState,
  saveState,
} from '../src/game/save';
import { SAVE_VERSION, addWater, createProgress, createState } from '../src/game/progress';
import type { StorageLike } from '../src/platform/types';

const memoryStorage = (): StorageLike & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
};

describe('save format', () => {
  it('round-trips a state', () => {
    const storage = memoryStorage();
    const state = createState();
    state.progress = addWater(createProgress());
    state.started = true;
    state.progress.fox = true;
    saveState(storage, state);
    const loaded = loadState(storage);
    expect(loaded?.progress.water).toBe(1);
    expect(loaded?.progress.fox).toBe(true);
    expect(loaded?.started).toBe(true);
    expect(loaded?.version).toBe(SAVE_VERSION);
    expect(hasProgress(loaded)).toBe(true);
  });

  it('returns null for absent or broken data', () => {
    const storage = memoryStorage();
    expect(loadState(storage)).toBeNull();
    storage.setItem(SAVE_KEY, '{not json');
    expect(loadState(storage)).toBeNull();
  });

  it('clamps hostile values and keeps the world safe', () => {
    const state = sanitizeState({
      version: 999,
      started: true,
      progress: { water: 999, baobabs: -1, vents: 2.6, lamp: 1, fox: 'yes', finished: true },
      timeOfDay: 4.2,
      playSeconds: -20,
      visits: ['rose', 4, 'pond'],
      settings: { quality: 'ultra', sound: 0, grain: 'no' },
    });
    expect(state.progress.water).toBe(3);
    expect(state.progress.baobabs).toBe(0);
    expect(state.progress.vents).toBe(2);
    expect(state.progress.lamp).toBe(true);
    expect(state.progress.fox).toBe(true);
    expect(state.timeOfDay).toBeCloseTo(0.2, 5);
    expect(state.playSeconds).toBe(0);
    expect(state.visits).toEqual(['rose', 'pond']);
    expect(state.settings.quality).toBe('auto');
    expect(state.settings.sound).toBe(true);
  });

  it('clears a save idempotently', () => {
    const storage = memoryStorage();
    storage.setItem(SAVE_KEY, 'x');
    clearSave(storage);
    clearSave(storage);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
  });
});
