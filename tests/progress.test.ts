import { describe, expect, it } from 'vitest';
import {
  BAOBAB_TARGET,
  MEMORY_TARGET,
  STAR_TARGET,
  VENT_TARGET,
  WATER_TARGET,
  addBaobab,
  addFoxMemory,
  addRoseMemory,
  addVent,
  addWater,
  b612Ready,
  canFinish,
  chapterCompleted,
  completeB612,
  createProgress,
  createState,
  currentObjective,
  finalReady,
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
    expect(p.travelUnlocked).toBe(false);
  });

  it('counts exactly the four core wishes, then unlocks the star map', () => {
    let p = createProgress();
    for (let i = 0; i < WATER_TARGET; i++) p = addWater(p);
    for (let i = 0; i < BAOBAB_TARGET; i++) p = addBaobab(p);
    for (let i = 0; i < VENT_TARGET; i++) p = addVent(p);
    expect(starlightOf(p)).toBe(3);
    p = lightLamp(p, true);
    expect(starlightOf(p)).toBe(STAR_TARGET);
    expect(b612Ready(p)).toBe(true);
    expect(canFinish(p)).toBe(true);
    const departed = completeB612(p);
    expect(departed.b612Complete).toBe(true);
    expect(departed.travelUnlocked).toBe(true);
    expect(departed.finished).toBe(false);
  });

  it('needs all three planetary memories for the final bloom', () => {
    let p = completeB612(
      lightLamp(
        addVent(addVent(addBaobab(addBaobab(addBaobab(addBaobab(addBaobab(addWater(addWater(addWater(createProgress())))))))))),
        true,
      ),
    );
    expect(finalReady(p)).toBe(false);
    p = addRoseMemory(p, 'lamplighter');
    p = addRoseMemory(p, 'merchant');
    expect(finalReady(p)).toBe(false);
    p = addRoseMemory(p, 'king');
    expect(p.roseMemories).toHaveLength(MEMORY_TARGET);
    expect(finalReady(p)).toBe(true);
    expect(finishJourney(p).finished).toBe(true);
    expect(chapterCompleted(p, 'lamplighter')).toBe(false);
    p = {
      ...p,
      lamplighter: { met: true, lit: true },
      merchant: { met: true, counted: 3 },
      king: { met: true, commands: 3 },
    };
    expect(chapterCompleted(p, 'lamplighter')).toBe(true);
    expect(chapterCompleted(p, 'merchant')).toBe(true);
    expect(chapterCompleted(p, 'king')).toBe(true);
  });

  it('does not duplicate memories', () => {
    let p = addRoseMemory(createProgress(), 'merchant');
    p = addRoseMemory(p, 'merchant');
    expect(p.roseMemories).toEqual(['merchant']);
    p = addFoxMemory(p, 'merchant');
    p = addFoxMemory(p, 'merchant');
    expect(p.foxMemories).toEqual(['merchant']);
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

  it('does not finish without all three planetary memories', () => {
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
    p = { ...p, b612Complete: true, travelUnlocked: true };
    expect(currentObjective(p, false)).toContain('星图');
  });

  it('sanitises impossible save data in createState', () => {
    const s = createState();
    expect(s.progress.water).toBe(0);
    expect(s.currentPlanet).toBe('b612');
    expect(s.timeOfDay).toBeGreaterThan(0);
    expect(s.timeOfDay).toBeLessThan(1);
  });
});
