import { describe, it, expect } from 'vitest';
import { movePlayerOrder, rotatePlayers, shufflePlayers } from '../playerOrder';

describe('playerOrder helpers', () => {
  it('moves players up and down without mutating the original list', () => {
    const input = ['Alice', 'Bob', 'Charlie'];
    expect(movePlayerOrder(input, 1, 'up')).toEqual(['Bob', 'Alice', 'Charlie']);
    expect(movePlayerOrder(input, 1, 'down')).toEqual(['Alice', 'Charlie', 'Bob']);
    expect(movePlayerOrder(input, 0, 'up')).toEqual(['Alice', 'Bob', 'Charlie']);
    expect(movePlayerOrder(input, 2, 'down')).toEqual(['Alice', 'Bob', 'Charlie']);
    expect(input).toEqual(['Alice', 'Bob', 'Charlie']);
  });

  it('shuffles players via Fisher-Yates deterministically while preserving elements', () => {
    const input = [1, 2, 3, 4];
    const seq = [0.1, 0.8, 0.2];
    let idx = 0;
    const rng = () => seq[idx++] ?? 0.5;

    const shuffled = shufflePlayers(input, rng);
    expect(shuffled).toHaveLength(4);
    expect([...shuffled].sort()).toEqual([1, 2, 3, 4]);
    expect(input).toEqual([1, 2, 3, 4]);
  });

  it('rotates starter order cleanly for rematches', () => {
    const players = ['A', 'B', 'C'];
    expect(rotatePlayers(players, 1)).toEqual(['B', 'C', 'A']);
    expect(rotatePlayers(players, 2)).toEqual(['C', 'A', 'B']);
    expect(rotatePlayers(players, 3)).toEqual(['A', 'B', 'C']);
    expect(rotatePlayers(['Solo'], 1)).toEqual(['Solo']);
  });
});
