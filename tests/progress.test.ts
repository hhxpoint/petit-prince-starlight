import { describe, expect, it } from 'vitest';
import {
  BAOBAB_TARGET,
  STAR_TARGET,
  VENT_TARGET,
  WATER_TARGET,
  addBaobab,
  addVent,
  addWater,
  canFinish,
  createProgress,
  createState,
  currentObjective,
  finishJourney,
  lightLamp,
  starlightOf,
  tasksFor,
} from '../src/game/progress';

describe('quest progression', () => {
  it('starts with no starlight', () => {
    const p = createProgress();
    expect(starlightOf(p)).toBe(0);
    expect(canFinish(p)).toBe(false);
  });

  it('counts exactly the four core wishes', () => {
    let p = createProgress();
    for (let i = 0; i < WATER_TARGET; i++) p = addWater(p);
    for (let i = 0; i < BAOBAB_TARGET; i++) p = addBaobab(p);
    for (let i = 0; i < VENT_TARGET; i++) p = addVent(p);
    expect(starlightOf(p)).toBe(3);
    p = lightLamp(p, true);
    expect(starlightOf(p)).toBe(STAR_TARGET);
    expect(canFinish(p)).toBe(true);
    expect(finishJourney(p).finished).toBe(true);
  });

  it('clamps counters and never requires the optional fox', () => {
    let p = createProgress();
    for (let i = 0; i < 9; i++) p = addWater(p);
    expect(p.water).toBe(WATER_TARGET);
    expect(starlightOf(p)).toBe(1);
    expect(tasksFor(p, true).find((t) => t.id === 'fox')?.optional).toBe(true);
  });

  it('does not light the lamp during the day', () => {
    const p = lightLamp(createProgress(), false);
    expect(p.lamp).toBe(false);
    expect(tasksFor(p, false).find((t) => t.id === 'lamp')?.locked).toBe(true);
    expect(tasksFor(p, true).find((t) => t.id === 'lamp')?.locked).toBe(false);
  });

  it('only finishes when four stars are present', () => {
    const p = createProgress();
    expect(finishJourney(p).finished).toBe(false);
    const allButLamp = addVent(addBaobab(addWater(createProgress())));
    expect(finishJourney(allButLamp).finished).toBe(false);
  });

  it('has a readable objective for every stage', () => {
    let p = createProgress();
    expect(currentObjective(p, false)).toContain('玫瑰');
    p = addWater(addWater(addWater(p)));
    expect(currentObjective(p, false)).toContain('猴面包树');
    p = { ...p, baobabs: BAOBAB_TARGET };
    expect(currentObjective(p, false)).toContain('火山');
    p = { ...p, vents: VENT_TARGET };
    expect(currentObjective(p, true)).toContain('守灯人');
  });

  it('sanitises impossible save data in createState', () => {
    const s = createState();
    expect(s.progress.water).toBe(0);
    expect(s.timeOfDay).toBeGreaterThan(0);
    expect(s.timeOfDay).toBeLessThan(1);
  });
});
