import {
  MEMORY_TARGET,
  MERCHANT_TARGET,
  KING_TARGET,
  STAR_TARGET,
  chapterCompleted,
  currentObjective,
  starlightOf,
  tasksFor,
  type GameState,
  type PlanetId,
  type Progress,
  type TaskView,
} from './progress';

export interface PlanetMeta {
  id: PlanetId;
  name: string;
  shortName: string;
  asteroid: string;
  epithet: string;
  description: string;
  color: string;
  accent: string;
  /** null means the living clock of B-612. */
  timeOfDay: number | null;
  orbitRadius: number;
  orbitAngle: number;
}

export const PLANETS: Record<PlanetId, PlanetMeta> = {
  b612: {
    id: 'b612',
    name: 'B-612 · 玫瑰园',
    shortName: 'B-612',
    asteroid: 'B-612',
    epithet: '一朵玫瑰，两座火山',
    description: '你出发的地方。四束星光点亮过它，三颗星球的故事还没有回来。',
    color: '#8fa977',
    accent: '#e8c78d',
    timeOfDay: null,
    orbitRadius: 1.35,
    orbitAngle: Math.PI * 0.5,
  },
  lamplighter: {
    id: 'lamplighter',
    name: 'B-329 · 点灯人',
    shortName: 'B-329',
    asteroid: 'B-329',
    epithet: '一分钟一次日出',
    description: '一颗转得太快的星球。守灯人每分钟点一次灯，又吹灭一次。',
    color: '#5d7d89',
    accent: '#ffc978',
    timeOfDay: 0.875,
    orbitRadius: 2.3,
    orbitAngle: Math.PI * 0.98,
  },
  merchant: {
    id: 'merchant',
    name: 'B-328 · 商人',
    shortName: 'B-328',
    asteroid: 'B-328',
    epithet: '星星可以装进瓶子',
    description: '一个什么都卖的人。他把星星数了又数，却从没有抬头看过一次。',
    color: '#b48e5d',
    accent: '#e7bf6b',
    timeOfDay: 0.62,
    orbitRadius: 2.55,
    orbitAngle: Math.PI * 0.02,
  },
  king: {
    id: 'king',
    name: 'B-325 · 国王',
    shortName: 'B-325',
    asteroid: 'B-325',
    epithet: '命令星星坐下',
    description: '一位拥有整颗星球的国王。他的王座很大，星球却小得只放得下一把椅子。',
    color: '#756078',
    accent: '#e4b96d',
    timeOfDay: 0.315,
    orbitRadius: 2.15,
    orbitAngle: Math.PI * 1.5,
  },
};

export const STAR_MAP_ORDER: PlanetId[] = ['lamplighter', 'merchant', 'king', 'b612'];

export const planetMeta = (id: PlanetId): PlanetMeta => PLANETS[id];

export const planetName = (id: PlanetId): string => PLANETS[id].name;

export const activeTime = (state: GameState): number => {
  const meta = PLANETS[state.currentPlanet];
  return meta.timeOfDay ?? state.timeOfDay;
};

export const resourceFor = (progress: Progress): { label: string; value: number; max: number } => ({
  label: '星忆',
  value: progress.roseMemories.length,
  max: MEMORY_TARGET,
});

export const b612Resource = (progress: Progress): { label: string; value: number; max: number } => ({
  label: '星光',
  value: starlightOf(progress),
  max: STAR_TARGET,
});

export const chapterTasks = (progress: Progress, planet: PlanetId, night: boolean): TaskView[] => {
  if (planet === 'b612') {
    if (!progress.b612Complete) return tasksFor(progress, night);
    const storyNames: [PlanetId, string][] = [
      ['lamplighter', '点灯人 · 守一次夜'],
      ['merchant', '商人 · 数清星星'],
      ['king', '国王 · 学会放手'],
    ];
    return storyNames.map(([id, label]) => ({
      id: `memory-${id}`,
      label,
      detail: progress.roseMemories.includes(id) ? '这段故事已经回到玫瑰身边' : '还在星图上等你',
      count: progress.roseMemories.includes(id) ? 1 : 0,
      total: 1,
      done: progress.roseMemories.includes(id),
    }));
  }
  if (planet === 'lamplighter') {
    return [
      {
        id: 'lamp-met',
        label: '听守灯人说话',
        detail: progress.lamplighter.met ? '他很久没有与人说过话了' : '山脊上有一盏没有熄的灯',
        count: progress.lamplighter.met ? 1 : 0,
        total: 1,
        done: progress.lamplighter.met,
      },
      {
        id: 'lamp-lit',
        label: '替他守一次夜',
        detail: progress.lamplighter.lit ? '大灯亮了，星星也没有迷路' : '把山顶的大灯点亮',
        count: progress.lamplighter.lit ? 1 : 0,
        total: 1,
        done: progress.lamplighter.lit,
        locked: !progress.lamplighter.met,
      },
    ];
  }
  if (planet === 'merchant') {
    return [
      {
        id: 'merchant-met',
        label: '听商人介绍他的商品',
        detail: progress.merchant.met ? '他卖星星，也卖装星星的瓶子' : '柜台后有人在打算盘',
        count: progress.merchant.met ? 1 : 0,
        total: 1,
        done: progress.merchant.met,
      },
      {
        id: 'merchant-count',
        label: '数清三罐星',
        detail:
          progress.merchant.counted >= MERCHANT_TARGET
            ? '每一罐都满了，只有一罐什么也没有'
            : '他坚持要你亲自数一遍',
        count: progress.merchant.counted,
        total: MERCHANT_TARGET,
        done: progress.merchant.counted >= MERCHANT_TARGET,
        locked: !progress.merchant.met,
      },
    ];
  }
  return [
    {
      id: 'king-met',
      label: '觐见国王',
      detail: progress.king.met ? '陛下正在练习发号施令' : '王座摆在星球最高的地方',
      count: Math.min(1, progress.king.commands),
      total: 1,
      done: progress.king.met,
    },
    {
      id: 'king-commands',
      label: '完成三次王家接见',
      detail:
        progress.king.commands >= KING_TARGET
          ? '国王终于下了一道温柔的命令'
          : `第 ${Math.min(progress.king.commands + 1, KING_TARGET)} 次接见`,
      count: progress.king.commands,
      total: KING_TARGET,
      done: progress.king.commands >= KING_TARGET,
      locked: !progress.king.met,
    },
  ];
};

export const chapterObjective = (progress: Progress, planet: PlanetId, night: boolean): string => {
  if (planet === 'b612') return currentObjective(progress, night);
  if (planet === 'lamplighter') {
    if (!progress.lamplighter.met) return '沿灯路往上，拜访守灯人';
    if (!progress.lamplighter.lit) return '替守灯人点亮山顶的大灯';
    return '和守灯人告别，回到星图';
  }
  if (planet === 'merchant') {
    if (!progress.merchant.met) return '走到柜台前，和商人说话';
    if (progress.merchant.counted < MERCHANT_TARGET) return `打开并数清星星罐 · ${progress.merchant.counted}/${MERCHANT_TARGET}`;
    return '告诉商人，你数完了';
  }
  if (!progress.king.met) return '走上红毯，向国王行礼';
  if (progress.king.commands < KING_TARGET) return '完成国王的接见';
  return '向国王告别，把故事带走';
};

export const chapterLabel = (progress: Progress, planet: PlanetId): string => {
  if (planet === 'b612') {
    if (progress.roseMemories.length >= MEMORY_TARGET) return '玫瑰在等一个完整的宇宙';
    if (progress.b612Complete) return '三颗星球，还差几段故事';
    return '四束光，一朵玫瑰';
  }
  if (chapterCompleted(progress, planet)) return '星忆已拾起';
  return PLANETS[planet].epithet;
};

export const allMemories = (progress: Progress): boolean =>
  progress.roseMemories.length >= MEMORY_TARGET;

export const merchantTarget = MERCHANT_TARGET;
export const kingTarget = KING_TARGET;
