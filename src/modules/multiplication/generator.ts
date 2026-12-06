import { computeAdaptiveWeight } from '../../core/adaptiveIntelligence';
import { defaultRng, pickWeightedItem, shuffleArray } from '../../core/rng';
import type {
  FactStatRecord,
  QuestionGenerationContext,
  Rng,
  TrainingModality,
  TrainingQuestion,
} from '../../core/types';
import { generateMultiplicationOptions } from './distractors';

export const MULTIPLICATION_TABLES = [2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export const MULTIPLICATION_QUESTIONS_PER_ROUND = 30;

const MAX_SAME_CANONICAL_IN_ROUND = 2;
const MIN_CANONICAL_SPACING = 5;

interface ModalityGenerationProfile {
  minQuotaPerTable: number;
  maxPerTable: number;
  agilePairBoost: number;
  hardPairBoost: number;
}

const MODALITY_GENERATION_PROFILES: Record<TrainingModality, ModalityGenerationProfile> = {
  normal: {
    minQuotaPerTable: 3,
    maxPerTable: 5,
    agilePairBoost: 1.0,
    hardPairBoost: 1.0,
  },
  intermediate: {
    minQuotaPerTable: 3,
    maxPerTable: 5,
    agilePairBoost: 1.28,
    hardPairBoost: 1.15,
  },
  hard: {
    minQuotaPerTable: 2,
    maxPerTable: 6,
    agilePairBoost: 1.2,
    hardPairBoost: 1.55,
  },
};

interface FactCandidate {
  factorA: number;
  factorB: number;
  factKey: string;
  categoryKey: string;
  product: number;
  weight: number;
}

export function getCanonicalMultiplicationKey(factorA: number, factorB: number): string {
  const min = Math.min(factorA, factorB);
  const max = Math.max(factorA, factorB);
  return `${min}x${max}`;
}

export function formatMultiplicationCategoryLabel(categoryKey: string): string {
  const suffix = categoryKey.replace('table_', '');
  return `Tabuada do ${suffix}`;
}

function getFactWeight(
  factorA: number,
  factorB: number,
  factKey: string,
  factStats: Record<string, FactStatRecord>,
  modality: TrainingModality,
): number {
  const profile = MODALITY_GENERATION_PROFILES[modality];
  let weight = computeAdaptiveWeight(factStats[factKey], undefined, modality);

  const isAgileCombination =
    factorA !== factorB &&
    factorA >= 3 &&
    factorA <= 9 &&
    factorB >= 3 &&
    factorB <= 9 &&
    factorA !== 5 &&
    factorB !== 5;

  const isChallengingPair =
    (factorA >= 6 && factorA <= 9 && factorB >= 4 && factorB <= 9) ||
    (factorB >= 6 && factorB <= 9 && factorA >= 4 && factorA <= 9);
  const isCoreHardPair =
    factorA >= 6 && factorA <= 9 && factorB >= 6 && factorB <= 9;

  if (isAgileCombination) {
    weight *= profile.agilePairBoost;
  }
  if (isChallengingPair) {
    weight *= profile.hardPairBoost;
  }
  if (modality === 'hard' && isCoreHardPair) {
    weight *= 1.35;
  }

  return Number(weight.toFixed(3));
}

function buildAllCandidates(
  factStats: Record<string, FactStatRecord>,
  modality: TrainingModality,
): FactCandidate[] {
  const list: FactCandidate[] = [];
  for (const factorA of MULTIPLICATION_TABLES) {
    for (const factorB of MULTIPLICATION_TABLES) {
      const factKey = getCanonicalMultiplicationKey(factorA, factorB);
      list.push({
        factorA,
        factorB,
        factKey,
        categoryKey: `table_${factorA}`,
        product: factorA * factorB,
        weight: getFactWeight(factorA, factorB, factKey, factStats, modality),
      });
    }
  }
  return list;
}

function scheduleCandidates(
  selected: readonly FactCandidate[],
  rng: Rng,
): FactCandidate[] {
  const count = selected.length;

  for (let minSpacing = MIN_CANONICAL_SPACING; minSpacing >= 1; minSpacing--) {
    for (let attempt = 0; attempt < 24; attempt++) {
      const pool = shuffleArray(selected, rng);
      const ordered: FactCandidate[] = [];
      const lastCanonicalPos = new Map<string, number>();

      while (pool.length > 0) {
        const pos = ordered.length;
        const prev = pos > 0 ? ordered[pos - 1] : null;

        const validIndices: number[] = [];
        const preferredIndices: number[] = [];

        for (let i = 0; i < pool.length; i++) {
          const cand = pool[i];
          if (prev && cand.factorA === prev.factorA) {
            continue;
          }
          const lastPos = lastCanonicalPos.get(cand.factKey);
          if (lastPos !== undefined && pos - lastPos < minSpacing) {
            continue;
          }
          validIndices.push(i);
          if (!prev || cand.product !== prev.product) {
            preferredIndices.push(i);
          }
        }

        const candidatePool = preferredIndices.length > 0 ? preferredIndices : validIndices;
        if (candidatePool.length === 0) {
          break;
        }

        const pickIdx = candidatePool[Math.floor(rng.next() * candidatePool.length)];
        const [picked] = pool.splice(pickIdx, 1);
        lastCanonicalPos.set(picked.factKey, pos);
        ordered.push(picked);
      }

      if (ordered.length === count) {
        return ordered;
      }
    }
  }

  // Fallback determinístico garantindo ao menos ausência de tabuada consecutiva igual
  const fallback = shuffleArray(selected, rng);
  for (let i = 1; i < fallback.length; i++) {
    if (fallback[i].factorA === fallback[i - 1].factorA) {
      const swapTarget = fallback.findIndex(
        (cand, idx) =>
          idx > i &&
          cand.factorA !== fallback[i - 1].factorA &&
          (i + 1 >= fallback.length || cand.factorA !== fallback[i + 1].factorA),
      );
      if (swapTarget !== -1) {
        const tmp = fallback[i];
        fallback[i] = fallback[swapTarget];
        fallback[swapTarget] = tmp;
      }
    }
  }
  return fallback;
}

export function generateMultiplicationQuestions(
  context: QuestionGenerationContext,
): TrainingQuestion[] {
  const { count, factStats } = context;
  const modality: TrainingModality = context.modality ?? 'normal';
  const profile = MODALITY_GENERATION_PROFILES[modality];
  const rng = context.rng ?? defaultRng;

  if (count <= 0) {
    return [];
  }

  const allCandidates = buildAllCandidates(factStats, modality);
  const selected: FactCandidate[] = [];
  const selectedOrderedKeys = new Set<string>();
  const canonicalCount = new Map<string, number>();
  const tableCount = new Map<number, number>();

  const registerSelection = (cand: FactCandidate) => {
    selected.push(cand);
    selectedOrderedKeys.add(`${cand.factorA}x${cand.factorB}`);
    canonicalCount.set(cand.factKey, (canonicalCount.get(cand.factKey) ?? 0) + 1);
    tableCount.set(cand.factorA, (tableCount.get(cand.factorA) ?? 0) + 1);
  };

  // Passo 1: cota base garantida para equilibrar todas as tabuadas (2..10) conforme a modalidade
  const baseQuotaPerTable = Math.min(
    profile.minQuotaPerTable,
    Math.floor(count / MULTIPLICATION_TABLES.length),
  );
  const shuffledTables = shuffleArray(MULTIPLICATION_TABLES, rng);

  for (const table of shuffledTables) {
    for (let slot = 0; slot < baseQuotaPerTable; slot++) {
      const availableForTable = allCandidates.filter(
        (cand) =>
          cand.factorA === table &&
          !selectedOrderedKeys.has(`${cand.factorA}x${cand.factorB}`) &&
          (canonicalCount.get(cand.factKey) ?? 0) < MAX_SAME_CANONICAL_IN_ROUND,
      );
      if (availableForTable.length === 0) {
        break;
      }
      const picked = pickWeightedItem(availableForTable, (c) => c.weight, rng);
      registerSelection(picked);
    }
  }

  // Passo 2: slots restantes priorizam fatos conforme o perfil da modalidade e o adaptativo
  while (selected.length < count) {
    const remainingPool = allCandidates.filter(
      (cand) =>
        !selectedOrderedKeys.has(`${cand.factorA}x${cand.factorB}`) &&
        (tableCount.get(cand.factorA) ?? 0) < profile.maxPerTable &&
        (canonicalCount.get(cand.factKey) ?? 0) < MAX_SAME_CANONICAL_IN_ROUND,
    );

    const fallbackPool =
      remainingPool.length > 0
        ? remainingPool
        : allCandidates.filter((cand) => !selectedOrderedKeys.has(`${cand.factorA}x${cand.factorB}`));

    if (fallbackPool.length === 0) {
      break;
    }

    const picked = pickWeightedItem(fallbackPool, (c) => c.weight, rng);
    registerSelection(picked);
  }

  // Passo 3: escalonamento anti-repetição
  const ordered = scheduleCandidates(selected, rng);

  // Passo 4: construção das questões e embaralhamento das 4 alternativas
  let streakSameOptionIndex = 0;
  let lastCorrectIndex: number | undefined;

  return ordered.map((cand, index) => {
    const avoidIndex = streakSameOptionIndex >= 2 ? lastCorrectIndex : undefined;
    const { options, correctIndex } = generateMultiplicationOptions(
      cand.factorA,
      cand.factorB,
      rng,
      avoidIndex,
      modality,
    );

    if (correctIndex === lastCorrectIndex) {
      streakSameOptionIndex += 1;
    } else {
      streakSameOptionIndex = 1;
      lastCorrectIndex = correctIndex;
    }

    return {
      id: `mul:${index}:${cand.factorA}x${cand.factorB}`,
      moduleId: 'multiplication',
      prompt: `${cand.factorA} × ${cand.factorB}`,
      factKey: cand.factKey,
      categoryKey: cand.categoryKey,
      options,
      correctAnswer: cand.product,
      metadata: {
        factorA: cand.factorA,
        factorB: cand.factorB,
      },
    };
  });
}

export function validateMultiplicationAnswer(
  question: TrainingQuestion,
  selectedAnswer: number,
): boolean {
  const factorA = Number(question.metadata.factorA);
  const factorB = Number(question.metadata.factorB);
  if (!Number.isInteger(factorA) || !Number.isInteger(factorB)) {
    return false;
  }
  const expected = factorA * factorB;
  return expected === question.correctAnswer && selectedAnswer === expected;
}
