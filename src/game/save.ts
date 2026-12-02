import type { StorageLike } from '../platform/types';
import {
  BAOBAB_TARGET,
  SAVE_VERSION,
  VENT_TARGET,
  WATER_TARGET,
  createState,
  type GameState,
  type QualityMode,
} from './progress';

export const SAVE_KEY = 'petit-prince-starlight.save.v2';

const clampInt = (value: unknown, min: number, max: number): number => {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : min;
  return Math.max(min, Math.min(max, n));
};

const qualityValues: QualityMode[] = ['auto', 'high', 'balanced', 'low'];

export const sanitizeState = (raw: unknown): GameState => {
  const fallback = createState();
  if (!raw || typeof raw !== 'object') return fallback;
  const input = raw as Partial<GameState> & { progress?: Record<string, unknown> };
  const progress = (input.progress ?? {}) as Record<string, unknown>;
  const settings = (input.settings ?? {}) as Record<string, unknown>;
  const quality = qualityValues.includes(settings.quality as QualityMode)
    ? (settings.quality as QualityMode)
    : 'auto';
  return {
    version: SAVE_VERSION,
    started: Boolean(input.started),
    introSeen: Boolean(input.introSeen),
    progress: {
      water: clampInt(progress.water, 0, WATER_TARGET),
      baobabs: clampInt(progress.baobabs, 0, BAOBAB_TARGET),
      vents: clampInt(progress.vents, 0, VENT_TARGET),
      lamp: Boolean(progress.lamp),
      fox: Boolean(progress.fox),
      finished: Boolean(progress.finished),
    },
    timeOfDay:
      typeof input.timeOfDay === 'number' && Number.isFinite(input.timeOfDay)
        ? ((input.timeOfDay % 1) + 1) % 1
        : fallback.timeOfDay,
    playSeconds:
      typeof input.playSeconds === 'number' && Number.isFinite(input.playSeconds)
        ? Math.max(0, input.playSeconds)
        : 0,
    visits: Array.isArray(input.visits)
      ? input.visits.filter((v): v is string => typeof v === 'string').slice(0, 32)
      : [],
    settings: {
      quality,
      sound: settings.sound !== false,
      grain: settings.grain !== false,
    },
  };
};

export const loadState = (storage: StorageLike): GameState | null => {
  try {
    const text = storage.getItem(SAVE_KEY);
    if (!text) return null;
    const parsed = JSON.parse(text) as { version?: number; state?: unknown } | unknown;
    if (parsed && typeof parsed === 'object' && 'state' in parsed) {
      return sanitizeState((parsed as { state: unknown }).state);
    }
    return sanitizeState(parsed);
  } catch {
    return null;
  }
};

export const saveState = (storage: StorageLike, state: GameState): void => {
  try {
    storage.setItem(
      SAVE_KEY,
      JSON.stringify({
        version: SAVE_VERSION,
        savedAt: Date.now(),
        state,
      }),
    );
  } catch {
    /* storage may be full or unavailable */
  }
};

export const clearSave = (storage: StorageLike): void => {
  try {
    storage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
};

export const hasProgress = (state: GameState | null): boolean => {
  if (!state) return false;
  const p = state.progress;
  return (
    state.started ||
    p.water > 0 ||
    p.baobabs > 0 ||
    p.vents > 0 ||
    p.lamp ||
    p.fox ||
    p.finished
  );
};
