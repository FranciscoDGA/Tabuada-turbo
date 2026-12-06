import { defaultRng, shuffleArray } from '../../core/rng';
import type { Rng, TrainingModality } from '../../core/types';

export interface GeneratedOptionsResult {
  options: [number, number, number, number];
  correctIndex: number;
}

/**
 * Gera 4 alternativas inteiras positivas e distintas para factorA × factorB:
 * - 1 resposta correta
 * - até 2 distratores de tabuadas adjacentes (ou até 3 no modo Difícil)
 * - 1+ distrator próximo (C±1, C±2, C±10 ou vizinhos)
 * - embaralhamento via Fisher-Yates evitando repetição excessiva da mesma posição.
 */
export function generateMultiplicationOptions(
  factorA: number,
  factorB: number,
  rng: Rng = defaultRng,
  avoidPositionIndex?: number,
  modality: TrainingModality = 'normal',
): GeneratedOptionsResult {
  const correctAnswer = factorA * factorB;
  const chosen = new Set<number>([correctAnswer]);
  const maxAdjacentTarget = modality === 'hard' ? 4 : 3;

  const adjacentCandidates = shuffleArray(
    [
      (factorA - 1) * factorB,
      (factorA + 1) * factorB,
      factorA * (factorB - 1),
      factorA * (factorB + 1),
    ].filter((value) => value > 0 && value !== correctAnswer),
    rng,
  );

  for (const candidate of adjacentCandidates) {
    if (chosen.size >= maxAdjacentTarget) {
      break;
    }
    chosen.add(candidate);
  }

  const nearbyCandidates = shuffleArray(
    [
      correctAnswer + 1,
      correctAnswer - 1,
      correctAnswer + 2,
      correctAnswer - 2,
      correctAnswer + 10,
      correctAnswer - 10,
      (factorA - 2) * factorB,
      (factorA + 2) * factorB,
    ].filter((value) => value > 0 && value !== correctAnswer),
    rng,
  );

  for (const candidate of nearbyCandidates) {
    if (chosen.size >= 4) {
      break;
    }
    chosen.add(candidate);
  }

  // Garantia determinística para qualquer caso extremo
  let offset = 3;
  while (chosen.size < 4) {
    if (correctAnswer + offset > 0) {
      chosen.add(correctAnswer + offset);
    }
    if (chosen.size < 4 && correctAnswer - offset > 0) {
      chosen.add(correctAnswer - offset);
    }
    offset += 1;
  }

  const shuffled = shuffleArray(Array.from(chosen), rng);

  if (
    avoidPositionIndex !== undefined &&
    shuffled.indexOf(correctAnswer) === avoidPositionIndex
  ) {
    const shift = 1 + Math.floor(rng.next() * 3);
    const swapIndex = (avoidPositionIndex + shift) % 4;
    const temp = shuffled[avoidPositionIndex];
    shuffled[avoidPositionIndex] = shuffled[swapIndex];
    shuffled[swapIndex] = temp;
  }

  const options: [number, number, number, number] = [
    shuffled[0],
    shuffled[1],
    shuffled[2],
    shuffled[3],
  ];

  return {
    options,
    correctIndex: options.indexOf(correctAnswer),
  };
}
