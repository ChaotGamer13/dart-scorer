/**
 * Pure, immutable helpers for lobby player ordering and rematch starter rotation.
 */

export function movePlayerOrder<T>(
  list: readonly T[],
  index: number,
  direction: 'up' | 'down'
): T[] {
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || index >= list.length || targetIndex < 0 || targetIndex >= list.length) {
    return [...list];
  }
  const next = [...list];
  const temp = next[index];
  next[index] = next[targetIndex];
  next[targetIndex] = temp;
  return next;
}

export function shufflePlayers<T>(
  list: readonly T[],
  rng: () => number = Math.random
): T[] {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const temp = next[i];
    next[i] = next[j];
    next[j] = temp;
  }
  return next;
}

export function rotatePlayers<T>(list: readonly T[], steps: number = 1): T[] {
  if (list.length <= 1) return [...list];
  const offset = ((steps % list.length) + list.length) % list.length;
  if (offset === 0) return [...list];
  return [...list.slice(offset), ...list.slice(0, offset)];
}
