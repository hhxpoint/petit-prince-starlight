export const SAVE_VERSION = 2;
export const WATER_TARGET = 3;
export const BAOBAB_TARGET = 5;
export const VENT_TARGET = 2;
export const STAR_TARGET = 4;
export const DAY_LENGTH_SECONDS = 360;

export type QualityMode = 'auto' | 'high' | 'balanced' | 'low';

export interface Progress {
  water: number;
  baobabs: number;
  vents: number;
  lamp: boolean;
  fox: boolean;
  finished: boolean;
}

export interface Settings {
  quality: QualityMode;
  sound: boolean;
  grain: boolean;
}

export interface GameState {
  version: number;
  started: boolean;
  introSeen: boolean;
  progress: Progress;
  timeOfDay: number;
  playSeconds: number;
  visits: string[];
  settings: Settings;
}

export const createProgress = (): Progress => ({
  water: 0,
  baobabs: 0,
  vents: 0,
  lamp: false,
  fox: false,
  finished: false,
});

export const createState = (): GameState => ({
  version: SAVE_VERSION,
  started: false,
  introSeen: false,
  progress: createProgress(),
  timeOfDay: 0.71,
  playSeconds: 0,
  visits: [],
  settings: {
    quality: 'auto',
    sound: true,
    grain: true,
  },
});

export const starlightOf = (progress: Progress): number =>
  (progress.water >= WATER_TARGET ? 1 : 0) +
  (progress.baobabs >= BAOBAB_TARGET ? 1 : 0) +
  (progress.vents >= VENT_TARGET ? 1 : 0) +
  (progress.lamp ? 1 : 0);

export const canFinish = (progress: Progress): boolean =>
  !progress.finished && starlightOf(progress) >= STAR_TARGET;

export const isComplete = (progress: Progress): boolean => progress.finished;

export const addWater = (progress: Progress): Progress => ({
  ...progress,
  water: Math.min(WATER_TARGET, progress.water + 1),
});

export const addBaobab = (progress: Progress): Progress => ({
  ...progress,
  baobabs: Math.min(BAOBAB_TARGET, progress.baobabs + 1),
});

export const addVent = (progress: Progress): Progress => ({
  ...progress,
  vents: Math.min(VENT_TARGET, progress.vents + 1),
});

export const lightLamp = (progress: Progress, night: boolean): Progress =>
  night ? { ...progress, lamp: true } : progress;

export const meetFox = (progress: Progress): Progress => ({ ...progress, fox: true });

export const finishJourney = (progress: Progress): Progress =>
  canFinish(progress) ? { ...progress, finished: true } : progress;

/** 00:00 = 0, 24:00 = 1. Start at 16:27. */
export const hourOf = (timeOfDay: number): number => (((timeOfDay % 1) + 1) % 1) * 24;

export const formatClock = (timeOfDay: number): string => {
  const absolute = hourOf(timeOfDay);
  const h = Math.floor(absolute) % 24;
  const m = Math.floor((absolute - Math.floor(absolute)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

export const daySegment = (timeOfDay: number): string => {
  const h = hourOf(timeOfDay);
  if (h < 4.5) return '深夜';
  if (h < 6.2) return '黎明';
  if (h < 10.5) return '清晨';
  if (h < 15.5) return '午后';
  if (h < 18.4) return '黄昏';
  if (h < 21) return '入夜';
  return '星夜';
};

export const isNightTime = (timeOfDay: number): boolean => {
  const h = hourOf(timeOfDay);
  return h >= 18.55 || h < 5.1;
};

export const sunElevation = (timeOfDay: number): number => {
  const h = hourOf(timeOfDay);
  return Math.sin(((h - 6) / 24) * Math.PI * 2);
};

export interface TaskView {
  id: 'water' | 'baobabs' | 'vents' | 'lamp' | 'fox';
  label: string;
  detail: string;
  count: number;
  total: number;
  done: boolean;
  optional?: boolean;
  locked?: boolean;
}

export const tasksFor = (progress: Progress, night: boolean): TaskView[] => [
  {
    id: 'water',
    label: '给玫瑰浇水',
    detail: progress.water >= WATER_TARGET ? '花瓣上有了一小片天光' : '慢慢来，水会记住你的手',
    count: progress.water,
    total: WATER_TARGET,
    done: progress.water >= WATER_TARGET,
  },
  {
    id: 'baobabs',
    label: '拔掉猴面包树幼苗',
    detail: progress.baobabs >= BAOBAB_TARGET ? '星球的根，又安静了' : '趁它们还没把星球撑裂',
    count: progress.baobabs,
    total: BAOBAB_TARGET,
    done: progress.baobabs >= BAOBAB_TARGET,
  },
  {
    id: 'vents',
    label: '清理两座火山',
    detail: progress.vents >= VENT_TARGET ? '火山重新学会了呼吸' : '给睡着的火山一点耐心',
    count: progress.vents,
    total: VENT_TARGET,
    done: progress.vents >= VENT_TARGET,
  },
  {
    id: 'lamp',
    label: '替守灯人点灯',
    detail: progress.lamp ? '山脊上多了一颗不落的星' : night ? '夜色到了，灯在等你' : '等天色暗下来',
    count: progress.lamp ? 1 : 0,
    total: 1,
    done: progress.lamp,
    locked: !night && !progress.lamp,
  },
  {
    id: 'fox',
    label: '在麦田里停留',
    detail: progress.fox ? '从此，麦子的颜色有了意义' : '有一只狐狸，在等一个时刻',
    count: progress.fox ? 1 : 0,
    total: 1,
    done: progress.fox,
    optional: true,
  },
];

export const currentObjective = (progress: Progress, night: boolean): string => {
  if (canFinish(progress)) return '回到玫瑰身边，把星光交给她';
  if (progress.water < WATER_TARGET) return '去玫瑰园，照料那朵玫瑰';
  if (progress.baobabs < BAOBAB_TARGET) return '找到猴面包树的幼苗，把它们拔掉';
  if (progress.vents < VENT_TARGET) return '清理火山口，让星球好好呼吸';
  if (!progress.lamp) return night ? '沿山脊而上，替守灯人点灯' : '天还没黑。四处走走，等一场晚霞';
  return '回到玫瑰身边';
};

export const progressPercent = (progress: Progress): number =>
  Math.round(
    ((Math.min(progress.water, WATER_TARGET) / WATER_TARGET +
      Math.min(progress.baobabs, BAOBAB_TARGET) / BAOBAB_TARGET +
      Math.min(progress.vents, VENT_TARGET) / VENT_TARGET +
      (progress.lamp ? 1 : 0)) /
      STAR_TARGET) *
      100,
  );
