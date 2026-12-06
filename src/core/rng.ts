import type { Rng } from './types';

export const defaultRng: Rng = {
  next: () => Math.random(),
};

/**
 * Gerador determinístico (Mulberry32) útil para testes reproduzíveis.
 */
export function createSeededRng(seed: number): Rng {
  let state = seed >>> 0;
  return {
    next: () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

export function randomInt(minInclusive: number, maxInclusive: number, rng: Rng = defaultRng): number {
  const span = maxInclusive - minInclusive + 1;
  return minInclusive + Math.floor(rng.next() * span);
}

export function shuffleArray<T>(items: readonly T[], rng: Rng = defaultRng): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    const current = copy[i];
    copy[i] = copy[j];
    copy[j] = current;
  }
  return copy;
}

export function pickWeightedItem<T>(
  items: readonly T[],
  getWeight: (item: T) => number,
  rng: Rng = defaultRng,
): T {
  if (items.length === 0) {
    throw new Error('Cannot pick weighted item from empty array');
  }

  let totalWeight = 0;
  for (const item of items) {
    totalWeight += Math.max(0.0001, getWeight(item));
  }

  let threshold = rng.next() * totalWeight;
  for (const item of items) {
    threshold -= Math.max(0.0001, getWeight(item));
    if (threshold <= 0) {
      return item;
    }
  }

  return items[items.length - 1];
}
