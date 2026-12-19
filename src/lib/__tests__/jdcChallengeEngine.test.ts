import { describe, it, expect } from 'vitest';
import {
  JDC_DOUBLES_TARGETS,
  JDC_PHASE1_TARGETS,
  JDC_PHASE3_TARGETS,
  JDC_TOTAL_DARTS,
  appendJdcHistory,
  applyJdcDart,
  createInitialJdcState,
  getJdcCurrentTarget,
  getJdcGrade,
  undoJdcAction,
} from '../jdcChallengeEngine';

describe('JDC Challenge Engine', () => {
  it('initializes with 3 phases totaling exactly 57 darts (18 + 21 + 18)', () => {
    expect(JDC_PHASE1_TARGETS).toEqual([10, 11, 12, 13, 14, 15]);
    expect(JDC_DOUBLES_TARGETS).toHaveLength(21);
    expect(JDC_PHASE3_TARGETS).toEqual([15, 16, 17, 18, 19, 20]);
    expect(JDC_TOTAL_DARTS).toBe(57);

    const state = createInitialJdcState();
    expect(state.phase).toBe(1);
    expect(state.status).toBe('active');
    expect(state.totalDartsThrown).toBe(0);
    expect(state.totalScore).toBe(0);
    expect(getJdcCurrentTarget(state)?.target).toBe(10);
    expect(getJdcCurrentTarget(state)?.dartsPerTarget).toBe(3);
  });

  it('scores Shanghai bonus (+100) only when S+D+T of the current target are hit in one visit', () => {
    let state = createInitialJdcState();

    // Target 10: S10 (10) + D10 (20) + T10 (30) = 60 + 100 Shanghai bonus = 160!
    state = applyJdcDart(state, 10, 'S');
    state = applyJdcDart(state, 10, 'D');
    state = applyJdcDart(state, 10, 'T');
    expect(state.phase1Score).toBe(160);
    expect(state.totalScore).toBe(160);
    expect(state.shanghaiCount).toBe(1);
    expect(state.targetIndex).toBe(1); // advanced to 11

    // Target 11: T11 + T11 + T11 = 99 (NO Shanghai bonus because missing S and D!)
    state = applyJdcDart(state, 11, 'T');
    state = applyJdcDart(state, 11, 'T');
    state = applyJdcDart(state, 11, 'T');
    expect(state.phase1Score).toBe(259);
    expect(state.shanghaiCount).toBe(1);
    expect(state.targetIndex).toBe(2); // advanced to 12

    // Target 12: hitting wrong number (T20) scores 0
    state = applyJdcDart(state, 20, 'T');
    state = applyJdcDart(state, 12, 'S');
    state = applyJdcDart(state, 12, 'D');
    expect(state.phase1Score).toBe(259 + 36);
    expect(state.shanghaiCount).toBe(1);
  });

  it('runs all 3 phases accurately (18 -> 21 -> 18 darts) with +50 doubles and +100 bull', () => {
    let state = createInitialJdcState();

    // Phase 1: 6 targets x 3 darts = 18 darts (all misses -> 0 points)
    for (let i = 0; i < 18; i++) {
      state = applyJdcDart(state, 0, 'S');
    }
    expect(state.phase).toBe(2);
    expect(state.targetIndex).toBe(0);
    expect(state.totalDartsThrown).toBe(18);
    expect(getJdcCurrentTarget(state)?.target).toBe(1);
    expect(getJdcCurrentTarget(state)?.dartsPerTarget).toBe(1);

    // Phase 2: 21 darts (1 per double D1..D20, BULL)
    // Hit D1 (+50), miss D2 (S2 -> 0), miss D3..D20, hit BULL (D25 -> +100)
    state = applyJdcDart(state, 1, 'D'); // +50
    expect(state.phase2Score).toBe(50);
    expect(state.doublesHit).toBe(1);
    state = applyJdcDart(state, 2, 'S'); // wrong multiplier -> 0
    expect(state.phase2Score).toBe(50);
    for (let t = 3; t <= 20; t++) {
      state = applyJdcDart(state, 0, 'S');
    }
    expect(getJdcCurrentTarget(state)?.target).toBe(25);
    state = applyJdcDart(state, 25, 'D'); // +100
    expect(state.phase2Score).toBe(150);
    expect(state.doublesHit).toBe(2);
    expect(state.phase).toBe(3);
    expect(state.targetIndex).toBe(0);
    expect(state.totalDartsThrown).toBe(39); // 18 + 21

    // Phase 3: 6 targets x 3 darts = 18 darts (Shanghai on 15 -> +190; rest misses)
    state = applyJdcDart(state, 15, 'S'); // 15
    state = applyJdcDart(state, 15, 'D'); // 30
    state = applyJdcDart(state, 15, 'T'); // 45 + 100 = 190
    for (let i = 0; i < 15; i++) {
      state = applyJdcDart(state, 0, 'S');
    }
    expect(state.status).toBe('completed');
    expect(state.totalDartsThrown).toBe(57);
    expect(state.phase1Score).toBe(0);
    expect(state.phase2Score).toBe(150);
    expect(state.phase3Score).toBe(190);
    expect(state.totalScore).toBe(340);
    expect(state.shanghaiCount).toBe(1);
    expect(getJdcGrade(state.totalScore)).toBe('purple');
  });

  it('supports multi-step Undo across darts, Shanghai bonus, and phase boundaries', () => {
    let state = createInitialJdcState();

    // Complete Phase 1: Shanghai on 10 (+160), then 15 misses
    state = applyJdcDart(state, 10, 'S');
    state = applyJdcDart(state, 10, 'D');
    state = applyJdcDart(state, 10, 'T');
    for (let i = 0; i < 15; i++) {
      state = applyJdcDart(state, 0, 'S');
    }
    expect(state.phase).toBe(2);
    expect(state.totalDartsThrown).toBe(18);

    // Hit D1 in Phase 2
    state = applyJdcDart(state, 1, 'D');
    expect(state.phase2Score).toBe(50);
    expect(state.totalScore).toBe(210);

    // Undo D1 hit
    state = undoJdcAction(state);
    expect(state.phase2Score).toBe(0);
    expect(state.doublesHit).toBe(0);
    expect(state.totalScore).toBe(160);
    expect(state.phase).toBe(2);

    // Undo last dart of Phase 1 -> back to Phase 1, target 15!
    state = undoJdcAction(state);
    expect(state.phase).toBe(1);
    expect(state.targetIndex).toBe(5);
    expect(state.totalDartsThrown).toBe(17);
  });

  it('maps scores to JDC grades and caps history at 20 entries', () => {
    expect(getJdcGrade(120)).toBe('green');
    expect(getJdcGrade(250)).toBe('purple');
    expect(getJdcGrade(350)).toBe('yellow');
    expect(getJdcGrade(450)).toBe('white');
    expect(getJdcGrade(550)).toBe('red');
    expect(getJdcGrade(700)).toBe('blue');
    expect(getJdcGrade(850)).toBe('brown');
    expect(getJdcGrade(1000)).toBe('black');

    const full = Array.from({ length: 22 }, (_, i) => i * 10);
    const trimmed = appendJdcHistory(full.slice(0, 20), 999);
    expect(trimmed).toHaveLength(20);
    expect(trimmed[19]).toBe(999);
  });
});
