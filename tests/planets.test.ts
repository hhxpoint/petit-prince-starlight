import { describe, expect, it } from 'vitest';
import {
  PLANETS,
  activeTime,
  b612Resource,
  chapterObjective,
  chapterTasks,
  resourceFor,
} from '../src/game/planets';
import { createProgress, createState } from '../src/game/progress';

describe('planet chapter presentation', () => {
  it('gives every planet a distinct orbit and signature light', () => {
    expect(new Set(Object.values(PLANETS).map((p) => p.color)).size).toBe(4);
    expect(PLANETS.lamplighter.timeOfDay).toBeCloseTo(0.875, 3);
    expect(PLANETS.merchant.timeOfDay).toBeCloseTo(0.62, 3);
    expect(PLANETS.king.timeOfDay).toBeCloseTo(0.315, 3);
    expect(PLANETS.b612.timeOfDay).toBeNull();
  });

  it('uses the living B-612 clock, and fixed art-directed clocks elsewhere', () => {
    const state = createState();
    state.timeOfDay = 0.5;
    expect(activeTime(state)).toBe(0.5);
    state.currentPlanet = 'king';
    expect(activeTime(state)).toBeCloseTo(0.315, 3);
  });

  it('turns the B-612 card into a memory checklist after departure', () => {
    const progress = createProgress();
    const before = chapterTasks(progress, 'b612', false);
    expect(before.map((t) => t.id)).toContain('water');
    const after = chapterTasks({ ...progress, b612Complete: true, travelUnlocked: true }, 'b612', false);
    expect(after).toHaveLength(3);
    expect(after.map((t) => t.id)).toContain('memory-lamplighter');
    expect(after.every((t) => !t.done)).toBe(true);
  });

  it('tracks each chapter task and objective', () => {
    const p = createProgress();
    expect(chapterTasks(p, 'lamplighter', true)[0].done).toBe(false);
    expect(chapterObjective(p, 'lamplighter', true)).toContain('守灯人');
    const merchant = { ...p, merchant: { met: true, counted: 2 } };
    expect(chapterTasks(merchant, 'merchant', false)[1].count).toBe(2);
    expect(chapterObjective(merchant, 'merchant', false)).toContain('2/3');
    const king = { ...p, king: { met: true, commands: 2 } };
    expect(chapterObjective(king, 'king', false)).toContain('接见');
  });

  it('switches the resource label from four lights to three memories', () => {
    const p = createProgress();
    expect(b612Resource(p).label).toBe('星光');
    expect(b612Resource(p).max).toBe(4);
    expect(resourceFor(p).label).toBe('星忆');
    expect(resourceFor(p).max).toBe(3);
  });
});
