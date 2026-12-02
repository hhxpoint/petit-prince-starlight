import { describe, expect, it } from 'vitest';
import {
  LEGACY_SAVE_KEYS,
  SAVE_KEY,
  clearSave,
  hasProgress,
  loadState,
  sanitizeState,
  saveState,
} from '../src/game/save';
import { SAVE_VERSION, addRoseMemory, addWater, createProgress, createState } from '../src/game/progress';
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
  it('round-trips a state including the current planet', () => {
    const storage = memoryStorage();
    const state = createState();
    state.progress = addWater(createProgress());
    state.progress = addRoseMemory(state.progress, 'merchant');
    state.started = true;
    state.progress.fox = true;
    state.currentPlanet = 'merchant';
    saveState(storage, state);
    const loaded = loadState(storage);
    expect(loaded?.progress.water).toBe(1);
    expect(loaded?.progress.roseMemories).toEqual(['merchant']);
    expect(loaded?.progress.fox).toBe(true);
    expect(loaded?.currentPlanet).toBe('merchant');
    expect(loaded?.started).toBe(true);
    expect(loaded?.version).toBe(SAVE_VERSION);
    expect(hasProgress(loaded)).toBe(true);
  });

  it('migrates a 0.1 B-612 save into the star map era', () => {
    const storage = memoryStorage();
    storage.setItem(
      LEGACY_SAVE_KEYS[0],
      JSON.stringify({
        version: 2,
        state: {
          started: true,
          introSeen: true,
          progress: { water: 3, baobabs: 5, vents: 2, lamp: true, fox: true, finished: true },
          timeOfDay: 0.71,
          playSeconds: 120,
          visits: [],
          settings: { quality: 'low', sound: true, grain: true },
        },
      }),
    );
    const loaded = loadState(storage);
    expect(loaded?.version).toBe(SAVE_VERSION);
    expect(loaded?.progress.b612Complete).toBe(true);
    expect(loaded?.progress.travelUnlocked).toBe(true);
    expect(loaded?.progress.finished).toBe(false);
    expect(loaded?.progress.roseMemories).toEqual([]);
    expect(loaded?.currentPlanet).toBe('b612');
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
      currentPlanet: 'moon',
      progress: {
        water: 999,
        baobabs: -1,
        vents: 2.6,
        lamp: 1,
        fox: 'yes',
        finished: true,
        roseMemories: ['merchant', 'merchant', 'moon', 'king'],
        foxMemories: ['lamplighter', 'moon'],
        lamplighter: { met: 1, lit: 0 },
        merchant: { met: 1, counted: 99 },
        king: { met: 1, commands: -4 },
      },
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
    expect(state.progress.roseMemories).toEqual(['merchant', 'king']);
    expect(state.progress.foxMemories).toEqual(['lamplighter']);
    expect(state.progress.merchant.counted).toBe(3);
    expect(state.progress.king.commands).toBe(0);
    expect(state.currentPlanet).toBe('b612');
    expect(state.timeOfDay).toBeCloseTo(0.2, 5);
    expect(state.playSeconds).toBe(0);
    expect(state.visits).toEqual(['rose', 'pond']);
    expect(state.settings.quality).toBe('auto');
    expect(state.settings.sound).toBe(true);
  });

  it('clears all generations idempotently', () => {
    const storage = memoryStorage();
    storage.setItem(SAVE_KEY, 'x');
    storage.setItem(LEGACY_SAVE_KEYS[0], 'y');
    clearSave(storage);
    clearSave(storage);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
    expect(storage.getItem(LEGACY_SAVE_KEYS[0])).toBeNull();
  });
});
