import type { StorageLike } from '../platform/types';
import {
  BAOBAB_TARGET,
  KING_TARGET,
  MEMORY_TARGET,
  MERCHANT_TARGET,
  SAVE_VERSION,
  VENT_TARGET,
  WATER_TARGET,
  createState,
  isPlanetId,
  type GameState,
  type PlanetId,
  type QualityMode,
} from './progress';

export const SAVE_KEY = 'petit-prince-starlight.save.v3';
export const LEGACY_SAVE_KEYS = ['petit-prince-starlight.save.v2'];

const clampInt = (value: unknown, min: number, max: number): number => {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : min;
  return Math.max(min, Math.min(max, n));
};

const qualityValues: QualityMode[] = ['auto', 'high', 'balanced', 'low'];

const memoryIds = (value: unknown): PlanetId[] => {
  if (!Array.isArray(value)) return [];
  const out: PlanetId[] = [];
  for (const item of value) {
    if (isPlanetId(item) && item !== 'b612' && !out.includes(item)) out.push(item);
    if (out.length >= MEMORY_TARGET) break;
  }
  return out;
};

export const sanitizeState = (raw: unknown): GameState => {
  const fallback = createState();
  if (!raw || typeof raw !== 'object') return fallback;
  const input = raw as Partial<GameState> & {
    version?: number;
    progress?: Record<string, unknown>;
    currentPlanet?: unknown;
  };
  const progress = (input.progress ?? {}) as Record<string, unknown>;
  const settings = (input.settings ?? {}) as Record<string, unknown>;
  const quality = qualityValues.includes(settings.quality as QualityMode)
    ? (settings.quality as QualityMode)
    : 'auto';
  const sourceVersion = typeof input.version === 'number' ? input.version : 2;
  const legacyFinished = Boolean(progress.finished);

  const b612Complete = progress.b612Complete === true || (sourceVersion < SAVE_VERSION && legacyFinished);
  const roseMemories = memoryIds(progress.roseMemories);
  const foxMemories = memoryIds(progress.foxMemories);
  const travelUnlocked = progress.travelUnlocked === true || b612Complete || roseMemories.length > 0;
  const finished = sourceVersion >= SAVE_VERSION && progress.finished === true;

  const currentPlanet: PlanetId =
    isPlanetId(input.currentPlanet) && travelUnlocked ? input.currentPlanet : 'b612';

  return {
    version: SAVE_VERSION,
    started: Boolean(input.started),
    introSeen: Boolean(input.introSeen),
    currentPlanet,
    progress: {
      water: clampInt(progress.water, 0, WATER_TARGET),
      baobabs: clampInt(progress.baobabs, 0, BAOBAB_TARGET),
      vents: clampInt(progress.vents, 0, VENT_TARGET),
      lamp: Boolean(progress.lamp),
      fox: Boolean(progress.fox),
      b612Complete,
      lamplighter: {
        met: Boolean((progress.lamplighter as Record<string, unknown> | undefined)?.met),
        lit: Boolean((progress.lamplighter as Record<string, unknown> | undefined)?.lit),
      },
      merchant: {
        met: Boolean((progress.merchant as Record<string, unknown> | undefined)?.met),
        counted: clampInt((progress.merchant as Record<string, unknown> | undefined)?.counted, 0, MERCHANT_TARGET),
      },
      king: {
        met: Boolean((progress.king as Record<string, unknown> | undefined)?.met),
        commands: clampInt((progress.king as Record<string, unknown> | undefined)?.commands, 0, KING_TARGET),
      },
      roseMemories,
      foxMemories,
      travelUnlocked,
      finished,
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

const parseStored = (text: string | null): GameState | null => {
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as { state?: unknown } | unknown;
    if (parsed && typeof parsed === 'object' && 'state' in parsed) {
      return sanitizeState((parsed as { state: unknown }).state);
    }
    return sanitizeState(parsed);
  } catch {
    return null;
  }
};

export const loadState = (storage: StorageLike): GameState | null => {
  const current = parseStored(storage.getItem(SAVE_KEY));
  if (current) return current;
  for (const key of LEGACY_SAVE_KEYS) {
    const legacy = parseStored(storage.getItem(key));
    if (legacy) return legacy;
  }
  return null;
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
    for (const key of LEGACY_SAVE_KEYS) storage.removeItem(key);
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
    p.b612Complete ||
    p.travelUnlocked ||
    p.finished ||
    p.lamplighter.met ||
    p.lamplighter.lit ||
    p.merchant.met ||
    p.merchant.counted > 0 ||
    p.king.met ||
    p.king.commands > 0 ||
    p.roseMemories.length > 0 ||
    p.foxMemories.length > 0
  );
};
