import { describe, it, expect } from 'vitest';
import {
  DARTBOARD_GEOMETRY_ORDER,
  DARTBOARD_RADII,
  getDartboardHit,
  getSegmentCenterCoords,
} from '../dartboardGeometry';
import {
  applyDartThrow,
  createInitialX01State,
  redoLastX01Action,
  undoLastX01Action,
} from '../x01Engine';
import { createEmptyStats } from '../storage';
import { translate } from '../../i18n';
import { SpielerProfil, X01Config } from '../../types';

const makePlayer = (id: number, name: string): SpielerProfil => ({
  id,
  name,
  statistiken: createEmptyStats(),
});

describe('dartboardGeometry hit-testing engine', () => {
  it('uses the exact standard clockwise segment order starting at 12 o clock (20)', () => {
    expect(DARTBOARD_GEOMETRY_ORDER).toEqual([
      20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
    ]);
    expect(DARTBOARD_GEOMETRY_ORDER[0]).toBe(20); // 12 o'clock
    expect(DARTBOARD_GEOMETRY_ORDER[5]).toBe(6); // 3 o'clock
    expect(DARTBOARD_GEOMETRY_ORDER[10]).toBe(3); // 6 o'clock
    expect(DARTBOARD_GEOMETRY_ORDER[15]).toBe(11); // 9 o'clock
  });

  it('detects Bullseye (50), Single Bull (25), and Miss (0)', () => {
    const dbull = getDartboardHit(0, 0);
    expect(dbull.ring).toBe('dbull');
    expect(dbull.value).toBe(25);
    expect(dbull.multiplier).toBe('D');
    expect(dbull.points).toBe(50);
    expect(dbull.label).toBe('DBULL');

    const sbull = getDartboardHit(0, (DARTBOARD_RADII.dbull + DARTBOARD_RADII.bull) / 2);
    expect(sbull.ring).toBe('bull');
    expect(sbull.value).toBe(25);
    expect(sbull.multiplier).toBe('S');
    expect(sbull.points).toBe(25);
    expect(sbull.label).toBe('SBULL');

    const miss = getDartboardHit(0, -1.05);
    expect(miss.ring).toBe('miss');
    expect(miss.value).toBe(0);
    expect(miss.multiplier).toBe('S');
    expect(miss.points).toBe(0);
    expect(miss.label).toBe('MISS');
  });

  it('detects all 20 segments across Single Inner, Triple, Single Outer, and Double', () => {
    for (const seg of DARTBOARD_GEOMETRY_ORDER) {
      const inner = getSegmentCenterCoords(seg, 'inner_single');
      const innerHit = getDartboardHit(inner.x, inner.y);
      expect(innerHit.value).toBe(seg);
      expect(innerHit.multiplier).toBe('S');
      expect(innerHit.ring).toBe('inner_single');
      expect(innerHit.points).toBe(seg);

      const triple = getSegmentCenterCoords(seg, 'triple');
      const tripleHit = getDartboardHit(triple.x, triple.y);
      expect(tripleHit.value).toBe(seg);
      expect(tripleHit.multiplier).toBe('T');
      expect(tripleHit.ring).toBe('triple');
      expect(tripleHit.points).toBe(seg * 3);
      expect(tripleHit.label).toBe(`T${seg}`);

      const outer = getSegmentCenterCoords(seg, 'outer_single');
      const outerHit = getDartboardHit(outer.x, outer.y);
      expect(outerHit.value).toBe(seg);
      expect(outerHit.multiplier).toBe('S');
      expect(outerHit.ring).toBe('outer_single');
      expect(outerHit.points).toBe(seg);

      const dbl = getSegmentCenterCoords(seg, 'double');
      const dblHit = getDartboardHit(dbl.x, dbl.y);
      expect(dblHit.value).toBe(seg);
      expect(dblHit.multiplier).toBe('D');
      expect(dblHit.ring).toBe('double');
      expect(dblHit.points).toBe(seg * 2);
      expect(dblHit.label).toBe(`D${seg}`);
    }
  });

  it('handles ring radius boundaries and non-finite coordinates cleanly', () => {
    expect(getDartboardHit(0, -DARTBOARD_RADII.dbull).ring).toBe('dbull');
    expect(getDartboardHit(0, -DARTBOARD_RADII.bull).ring).toBe('bull');
    expect(getDartboardHit(0, -DARTBOARD_RADII.tripleIn).ring).toBe('inner_single');
    expect(getDartboardHit(0, -DARTBOARD_RADII.tripleOut).ring).toBe('triple');
    expect(getDartboardHit(0, -DARTBOARD_RADII.doubleIn).ring).toBe('outer_single');
    expect(getDartboardHit(0, -DARTBOARD_RADII.doubleOut).ring).toBe('double');
    expect(getDartboardHit(0, -(DARTBOARD_RADII.doubleOut + 0.001)).ring).toBe('miss');

    expect(getDartboardHit(Number.NaN, 0).ring).toBe('miss');
    expect(getDartboardHit(0, Number.POSITIVE_INFINITY).ring).toBe('miss');
  });

  it('records a complete 3-dart visit from dartboard coordinates with Undo/Redo', () => {
    const config: X01Config = {
      mode: 501,
      legsToWin: 1,
      outMode: 'double',
      inMode: 'straight',
    };
    let state = createInitialX01State([makePlayer(1, 'Alice'), makePlayer(2, 'Bob')], config);
    const t20 = getSegmentCenterCoords(20, 'triple');
    const hit1 = getDartboardHit(t20.x, t20.y);
    const hit2 = getDartboardHit(t20.x, t20.y);
    const hit3 = getDartboardHit(t20.x, t20.y);

    state = applyDartThrow(state, hit1.value, hit1.multiplier, true);
    state = applyDartThrow(state, hit2.value, hit2.multiplier, true);
    state = applyDartThrow(state, hit3.value, hit3.multiplier, true);

    expect(state.players[0].score).toBe(321); // 501 - 180
    expect(state.players[0].count180).toBe(1);
    expect(state.currentPlayerIndex).toBe(1);

    // Undo last dart -> back to Alice with 2 darts thrown
    state = undoLastX01Action(state);
    expect(state.currentPlayerIndex).toBe(0);
    expect(state.currentThrows.length).toBe(2);
    expect(state.players[0].score).toBe(501);

    // Redo -> back to Bob with Alice on 321
    state = redoLastX01Action(state);
    expect(state.currentPlayerIndex).toBe(1);
    expect(state.players[0].score).toBe(321);
  });

  it('provides EN and DE translations for Dartboard input mode keys', () => {
    const keys = [
      'input.dartboard',
      'input.dartboardHint',
      'input.dartboardTouchHint',
    ] as const;
    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }
  });
});
