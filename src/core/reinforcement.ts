import {
  SLOW_ANSWER_RATIO_THRESHOLD,
  classifyFactMastery,
} from './adaptiveIntelligence';
import { evaluateFactKnowledge } from './mathCoach';
import { defaultRng, shuffleArray } from './rng';
import type {
  AnswerRecord,
  FactCoachMemoryRecord,
  FactMasteryStatus,
  FactStatRecord,
  InterventionLevel,
  Rng,
  TrainingModality,
} from './types';
import { generateMultiplicationOptions } from '../modules/multiplication/distractors';
import { getCanonicalMultiplicationKey } from '../modules/multiplication/generator';

export type ReinforcementReason =
  | 'round_error'
  | 'round_timeout'
  | 'slow_response'
  | 'recurring_difficulty'
  | 'low_accuracy'
  | 'needs_reinforcement';

export interface ReinforcementTarget {
  factKey: string;
  factorA: number;
  factorB: number;
  product: number;
  prompt: string;
  categoryKey: string;
  priorityScore: number;
  reasons: ReinforcementReason[];
  reasonLabel: string;
  masteryStatus: FactMasteryStatus;
  recommendedLevel?: InterventionLevel;
  accuracyPercent: number | null;
  avgResponseMs: number | null;
  roundMistakes: number;
  roundTimeouts: number;
}

export interface AlternativeStrategy {
  strategyTitle: string;
  strategySteps: string[];
  helperText: string;
  hintText: string;
}

export interface FactPedagogicalExample {
  factKey: string;
  factorA: number;
  factorB: number;
  product: number;
  title: string;
  repeatedAdditionText: string;
  commutativeHint: string;
  strategyTitle: string;
  strategySteps: string[];
  alternativeStrategy: AlternativeStrategy;
  visualGroups: {
    groupCount: number;
    itemsPerGroup: number;
  };
}

export interface PrerequisiteQuestion {
  id: string;
  kind: 'grouping' | 'addition' | 'repeated_addition';
  prompt: string;
  visualGroups?: {
    groupCount: number;
    itemsPerGroup: number;
  };
  options: [number, number, number, number];
  correctAnswer: number;
  hintText: string;
  reconstructionTitle: string;
  reconstructionSteps: string[];
}

export type ReinforcementQuestionFormat =
  | 'direct'
  | 'commutative'
  | 'missing_factor'
  | 'decomposition';

export interface ReinforcementQuestion {
  id: string;
  stage: 'practice' | 'verification';
  format: ReinforcementQuestionFormat;
  factKey: string;
  isTargetFact: boolean;
  factorA: number;
  factorB: number;
  product: number;
  prompt: string;
  helperText?: string;
  options: [number, number, number, number];
  correctAnswer: number;
  hintText: string;
}

export interface ReinforcementPlan {
  id: string;
  moduleId: 'multiplication';
  modality: TrainingModality;
  sourceRoundId: string | null;
  interventionLevel: InterventionLevel;
  levelTitle: string;
  levelDescription: string;
  strategiesUsed: string[];
  prerequisiteQuestions: PrerequisiteQuestion[];
  targets: ReinforcementTarget[];
  examples: FactPedagogicalExample[];
  practiceQuestions: ReinforcementQuestion[];
  verificationQuestions: ReinforcementQuestion[];
}

export function parseFactKey(factKey: string): { factorA: number; factorB: number } | null {
  const parts = factKey.split('x');
  if (parts.length !== 2) {
    return null;
  }
  const a = Number(parts[0]);
  const b = Number(parts[1]);
  if (
    !Number.isInteger(a) ||
    !Number.isInteger(b) ||
    a < 2 ||
    a > 10 ||
    b < 2 ||
    b > 10
  ) {
    return null;
  }
  return { factorA: a, factorB: b };
}

interface RoundFactSignal {
  mistakes: number;
  timeouts: number;
  slowCount: number;
  maxRatio: number;
  totalTimeMs: number;
  attempts: number;
  correctCount: number;
  categoryKey: string;
}

function selectReasonLabel(reasons: readonly ReinforcementReason[]): string {
  if (reasons.includes('recurring_difficulty')) {
    return 'Vamos fortalecer essa multiplicação!';
  }
  if (reasons.includes('round_error')) {
    return 'Essa conta merece um pouco mais de atenção.';
  }
  if (reasons.includes('round_timeout') || reasons.includes('slow_response')) {
    return 'Vamos praticar com calma para lembrar com segurança!';
  }
  return 'Você está evoluindo! Vamos consolidar essa conta.';
}

/**
 * Identifica e prioriza as multiplicações que merecem reforço direcionado
 * considerando erros, timeouts, tempo de resposta, precisão, reincidência
 * e desempenho recente, preservando integralmente o `masteryStatus` adaptativo.
 */
export function identifyReinforcementTargets(params: {
  roundAnswers?: readonly AnswerRecord[];
  factStats: readonly FactStatRecord[];
  coachMemories?: readonly FactCoachMemoryRecord[];
  maxTargets?: number;
}): ReinforcementTarget[] {
  const maxTargets = Math.max(1, params.maxTargets ?? 4);
  const roundSignals = new Map<string, RoundFactSignal>();

  if (params.roundAnswers) {
    for (const answer of params.roundAnswers) {
      const existing = roundSignals.get(answer.factKey) ?? {
        mistakes: 0,
        timeouts: 0,
        slowCount: 0,
        maxRatio: 0,
        totalTimeMs: 0,
        attempts: 0,
        correctCount: 0,
        categoryKey: answer.categoryKey,
      };

      const ratio =
        answer.timeLimitMs > 0
          ? Math.max(0, Math.min(1, answer.responseTimeMs / answer.timeLimitMs))
          : 0;

      existing.attempts += 1;
      existing.totalTimeMs += answer.responseTimeMs;
      existing.maxRatio = Math.max(existing.maxRatio, ratio);

      if (answer.outcome === 'wrong') {
        existing.mistakes += 1;
      } else if (answer.outcome === 'timeout') {
        existing.timeouts += 1;
      } else {
        existing.correctCount += 1;
        if (ratio > SLOW_ANSWER_RATIO_THRESHOLD) {
          existing.slowCount += 1;
        }
      }

      roundSignals.set(answer.factKey, existing);
    }
  }

  const statByKey = new Map<string, FactStatRecord>();
  for (const stat of params.factStats) {
    const prev = statByKey.get(stat.factKey);
    if (!prev || stat.updatedAt >= prev.updatedAt) {
      statByKey.set(stat.factKey, stat);
    }
  }

  const memoryByKey = new Map<string, FactCoachMemoryRecord>();
  for (const mem of params.coachMemories ?? []) {
    const prev = memoryByKey.get(mem.factKey);
    if (!prev || mem.updatedAt >= prev.updatedAt) {
      memoryByKey.set(mem.factKey, mem);
    }
  }

  const allFactKeys = new Set<string>([
    ...roundSignals.keys(),
    ...statByKey.keys(),
  ]);

  const targets: ReinforcementTarget[] = [];

  for (const factKey of allFactKeys) {
    const parsed = parseFactKey(factKey);
    if (!parsed) {
      continue;
    }

    const roundSig = roundSignals.get(factKey);
    const stat = statByKey.get(factKey);

    const hasRoundIssue =
      roundSig !== undefined &&
      (roundSig.mistakes > 0 || roundSig.timeouts > 0 || roundSig.slowCount > 0);
    const hasStatIssue =
      stat !== undefined &&
      stat.attempts > 0 &&
      (stat.masteryStatus === 'needs_reinforcement' ||
        stat.wrongCount + stat.timeoutCount > 0 ||
        stat.difficultyScore >= 0.3);

    if (!hasRoundIssue && !hasStatIssue) {
      continue;
    }

    const reasons = new Set<ReinforcementReason>();
    let priorityScore = 0;

    if (roundSig) {
      if (roundSig.mistakes > 0) {
        reasons.add('round_error');
        priorityScore += roundSig.mistakes * 5.0;
      }
      if (roundSig.timeouts > 0) {
        reasons.add('round_timeout');
        priorityScore += roundSig.timeouts * 4.2;
      }
      if (roundSig.slowCount > 0) {
        reasons.add('slow_response');
        priorityScore += roundSig.slowCount * 1.8;
      }
    }

    // Preserva classificação adaptativa existente quando disponível
    let masteryStatus: FactMasteryStatus;
    if (stat) {
      masteryStatus = stat.masteryStatus;
    } else if (params.roundAnswers) {
      const roundAttemptsForFact = params.roundAnswers
        .filter((a) => a.factKey === factKey)
        .map((a) => ({
          outcome: a.outcome,
          responseTimeMs: a.responseTimeMs,
          timeLimitMs: a.timeLimitMs,
          answeredAt: a.answeredAt,
        }));
      masteryStatus = classifyFactMastery(roundAttemptsForFact);
    } else {
      masteryStatus = 'developing';
    }

    if (masteryStatus === 'needs_reinforcement') {
      reasons.add('needs_reinforcement');
      priorityScore += 2.8;
    } else if (masteryStatus === 'developing') {
      priorityScore += 0.8;
    }

    if (stat && stat.attempts > 0) {
      const accuracyRate = stat.correctCount / stat.attempts;
      priorityScore += (1 - accuracyRate) * 2.2;
      priorityScore += stat.difficultyFrequency * 2.0;

      if (stat.attempts >= 2 && accuracyRate < 0.75) {
        reasons.add('low_accuracy');
      }

      const recentNonCorrect = stat.recentResults.filter(
        (entry) => entry.outcome !== 'correct',
      ).length;
      const isRecurring =
        stat.wrongCount + stat.timeoutCount >= 2 ||
        recentNonCorrect >= 2 ||
        ((roundSig?.mistakes ?? 0) + (roundSig?.timeouts ?? 0) > 0 &&
          stat.wrongCount + stat.timeoutCount >= 2);

      if (isRecurring) {
        reasons.add('recurring_difficulty');
        if ((roundSig?.mistakes ?? 0) + (roundSig?.timeouts ?? 0) > 0) {
          priorityScore += 1.5;
        }
      }

      const lastThree = stat.recentResults.slice(-3);
      if (lastThree.length > 0) {
        const recentFailures = lastThree.filter((entry) => entry.outcome !== 'correct').length;
        priorityScore += recentFailures * 0.6;

        const avgRecentLimit =
          lastThree.reduce((sum, entry) => sum + entry.timeLimitMs, 0) / lastThree.length;
        if (
          avgRecentLimit > 0 &&
          stat.avgRecentResponseMs / avgRecentLimit > SLOW_ANSWER_RATIO_THRESHOLD
        ) {
          reasons.add('slow_response');
          priorityScore += 0.9;
        }
      }

      const referenceLimit =
        lastThree.length > 0
          ? lastThree.reduce((sum, entry) => sum + entry.timeLimitMs, 0) / lastThree.length
          : 10_000;
      const effectiveAvgMs =
        stat.avgResponseMs > 0 ? stat.avgResponseMs : stat.avgRecentResponseMs;
      if (referenceLimit > 0 && effectiveAvgMs > 0) {
        priorityScore += Math.min(1, effectiveAvgMs / referenceLimit) * 0.8;
      }
    } else if (roundSig) {
      priorityScore += roundSig.maxRatio * 0.8;
    }

    const reasonList = Array.from(reasons);
    const accuracyPercent =
      stat && stat.attempts > 0
        ? Math.round((stat.correctCount / stat.attempts) * 100)
        : roundSig && roundSig.attempts > 0
          ? Math.round((roundSig.correctCount / roundSig.attempts) * 100)
          : null;

    const avgResponseMs =
      stat && stat.avgResponseMs > 0
        ? stat.avgResponseMs
        : roundSig && roundSig.attempts > 0
          ? Math.round(roundSig.totalTimeMs / roundSig.attempts)
          : null;

    const memory = memoryByKey.get(factKey) ?? null;
    const coachEval = evaluateFactKnowledge({
      factKey,
      stat,
      memory,
      roundAnswers: params.roundAnswers,
    });

    targets.push({
      factKey,
      factorA: parsed.factorA,
      factorB: parsed.factorB,
      product: parsed.factorA * parsed.factorB,
      prompt: `${parsed.factorA} × ${parsed.factorB}`,
      categoryKey: stat?.categoryKey ?? roundSig?.categoryKey ?? `table_${parsed.factorA}`,
      priorityScore: Number(priorityScore.toFixed(3)),
      reasons: reasonList,
      reasonLabel: selectReasonLabel(reasonList),
      masteryStatus,
      recommendedLevel: coachEval.recommendedInterventionLevel ?? 1,
      accuracyPercent,
      avgResponseMs,
      roundMistakes: roundSig?.mistakes ?? 0,
      roundTimeouts: roundSig?.timeouts ?? 0,
    });
  }

  return targets
    .sort((a, b) => {
      if (b.priorityScore !== a.priorityScore) {
        return b.priorityScore - a.priorityScore;
      }
      return a.factKey.localeCompare(b.factKey);
    })
    .slice(0, maxTargets);
}

function getStrategyDetails(
  factorA: number,
  factorB: number,
): {
  strategyTitle: string;
  strategySteps: string[];
  helperText: string;
  hintText: string;
} {
  const product = factorA * factorB;
  const pickAnchor = (): { anchor: number; other: number } => {
    const priorityOrder = [10, 2, 5, 9, 4, 3, 6, 7, 8];
    const rankA = priorityOrder.indexOf(factorA);
    const rankB = priorityOrder.indexOf(factorB);
    if (rankA <= rankB) {
      return { anchor: factorA, other: factorB };
    }
    return { anchor: factorB, other: factorA };
  };

  const { anchor, other } = pickAnchor();

  switch (anchor) {
    case 10:
      return {
        strategyTitle: 'Truque da tabuada do 10',
        strategySteps: [
          `Em ${other} × 10, pense em ${other} dezenas.`,
          `Contando de 10 em 10, ${other} vezes, chegamos a ${product}.`,
        ],
        helperText: `Dica: pense em ${other} dezenas (10 repetido ${other} vezes).`,
        hintText: `${other} × 10 são ${other} dezenas, que dão ${product}.`,
      };
    case 2:
      return {
        strategyTitle: 'Estratégia do dobro',
        strategySteps: [
          'Multiplicar por 2 é somar o número com ele mesmo.',
          `${other} + ${other} = ${product}.`,
        ],
        helperText: `Dica: some ${other} + ${other}.`,
        hintText: `2 × ${other} é o dobro de ${other}: ${other} + ${other} = ${product}.`,
      };
    case 5:
      return {
        strategyTitle: 'Metade de 10 vezes',
        strategySteps: [
          `Primeiro pense em 10 × ${other} = ${10 * other}.`,
          `Como 5 é a metade de 10, a metade de ${10 * other} é ${product}.`,
        ],
        helperText: `Dica: pense na metade de 10 × ${other} (${10 * other}).`,
        hintText: `10 × ${other} = ${10 * other}; a metade dá ${product}.`,
      };
    case 9:
      return {
        strategyTitle: 'Vizinho do 10',
        strategySteps: [
          `Comece por 10 × ${other} = ${10 * other}.`,
          `Tire 1 grupo de ${other}: ${10 * other} − ${other} = ${product}.`,
        ],
        helperText: `Dica: 10 × ${other} = ${10 * other}, depois tire ${other}.`,
        hintText: `9 × ${other} é (10 × ${other}) − ${other} = ${10 * other} − ${other} = ${product}.`,
      };
    case 4:
      return {
        strategyTitle: 'Dobro do dobro',
        strategySteps: [
          `Primeiro dobre ${other}: 2 × ${other} = ${2 * other}.`,
          `Depois dobre de novo: ${2 * other} + ${2 * other} = ${product}.`,
        ],
        helperText: `Dica: 2 × ${other} = ${2 * other}; dobre esse valor.`,
        hintText: `4 × ${other} é o dobro de ${2 * other}: ${2 * other} + ${2 * other} = ${product}.`,
      };
    case 3:
      return {
        strategyTitle: 'Dobro mais um grupo',
        strategySteps: [
          `Calcule primeiro 2 × ${other} = ${2 * other}.`,
          `Some mais um ${other}: ${2 * other} + ${other} = ${product}.`,
        ],
        helperText: `Dica: 2 × ${other} = ${2 * other}, depois some mais ${other}.`,
        hintText: `3 × ${other} = ${2 * other} + ${other} = ${product}.`,
      };
    case 6:
      return {
        strategyTitle: 'Separe em 5 + 1',
        strategySteps: [
          `Quebre o 6 em 5 + 1: faça 5 × ${other} = ${5 * other}.`,
          `Some 1 × ${other} = ${other}: ${5 * other} + ${other} = ${product}.`,
        ],
        helperText: `Dica: 5 × ${other} = ${5 * other} e 1 × ${other} = ${other}.`,
        hintText: `6 × ${other} = (5 × ${other}) + ${other} = ${5 * other} + ${other} = ${product}.`,
      };
    case 7:
      return {
        strategyTitle: 'Separe em 5 + 2',
        strategySteps: [
          `Quebre o 7 em 5 + 2: faça 5 × ${other} = ${5 * other}.`,
          `Some 2 × ${other} = ${2 * other}: ${5 * other} + ${2 * other} = ${product}.`,
        ],
        helperText: `Dica: 5 × ${other} = ${5 * other} e 2 × ${other} = ${2 * other}.`,
        hintText: `7 × ${other} = (5 × ${other}) + (2 × ${other}) = ${5 * other} + ${2 * other} = ${product}.`,
      };
    default:
      return {
        strategyTitle: 'Separe em 4 + 4',
        strategySteps: [
          `Calcule 4 × ${other} = ${4 * other} (dobro do dobro).`,
          `Some ${4 * other} + ${4 * other} = ${product}.`,
        ],
        helperText: `Dica: 4 × ${other} = ${4 * other}; some ${4 * other} + ${4 * other}.`,
        hintText: `8 × ${other} = (4 × ${other}) + (4 × ${other}) = ${4 * other} + ${4 * other} = ${product}.`,
      };
  }
}

function getAlternativeStrategyDetails(
  factorA: number,
  factorB: number,
): AlternativeStrategy {
  const product = factorA * factorB;
  const priorityOrder = [10, 2, 5, 9, 4, 3, 6, 7, 8];
  const rankA = priorityOrder.indexOf(factorA);
  const rankB = priorityOrder.indexOf(factorB);
  const { anchor, other } =
    rankA <= rankB ? { anchor: factorA, other: factorB } : { anchor: factorB, other: factorA };

  if (other % 2 === 0 && anchor >= 6 && anchor <= 9 && other >= 4) {
    const half = other / 2;
    const halfProduct = anchor * half;
    return {
      strategyTitle: `Quebre o ${other} ao meio (${half} + ${half})`,
      strategySteps: [
        `Calcule primeiro a metade: ${anchor} × ${half} = ${halfProduct}.`,
        `Agora dobre o resultado: ${halfProduct} + ${halfProduct} = ${product}.`,
      ],
      helperText: `Outro caminho: faça ${anchor} × ${half} = ${halfProduct} e depois dobre.`,
      hintText: `${anchor} × ${half} = ${halfProduct}; dobrando, ${halfProduct} + ${halfProduct} = ${product}.`,
    };
  }

  switch (anchor) {
    case 10:
      return {
        strategyTitle: 'Metade + Metade (5 + 5)',
        strategySteps: [
          `Calcule 5 × ${other} = ${5 * other}.`,
          `Some duas metades: ${5 * other} + ${5 * other} = ${product}.`,
        ],
        helperText: `Outro caminho: faça 5 × ${other} = ${5 * other} e dobre.`,
        hintText: `10 × ${other} = ${5 * other} + ${5 * other} = ${product}.`,
      };
    case 2:
      return {
        strategyTitle: 'Contagem de 2 em 2',
        strategySteps: [
          `Conte ${other} passos de 2 em 2 (2, 4, 6...).`,
          `Ao completar ${other} grupos de 2, você chega a ${product}.`,
        ],
        helperText: `Outro caminho: dê ${other} saltos de 2 em 2.`,
        hintText: `${other} grupos de 2 somam ${product}.`,
      };
    case 5:
      return {
        strategyTitle: 'Contando de 5 em 5',
        strategySteps: [
          `Conte de 5 em 5 por ${other} vezes (5, 10, 15...).`,
          `No ${other}º salto você chega exatamente a ${product}.`,
        ],
        helperText: `Outro caminho: conte de 5 em 5 até ${other} passos.`,
        hintText: `${other} grupos de 5 somam ${product}.`,
      };
    case 9:
      return {
        strategyTitle: 'Separe em 5 + 4',
        strategySteps: [
          `Faça 5 × ${other} = ${5 * other}.`,
          `Some 4 × ${other} = ${4 * other}: ${5 * other} + ${4 * other} = ${product}.`,
        ],
        helperText: `Outro caminho: ${5 * other} (5×${other}) mais ${4 * other} (4×${other}).`,
        hintText: `9 × ${other} = (5 × ${other}) + (4 × ${other}) = ${5 * other} + ${4 * other} = ${product}.`,
      };
    case 4:
      return {
        strategyTitle: 'Vizinho do 5 (5 − 1)',
        strategySteps: [
          `Comece por 5 × ${other} = ${5 * other}.`,
          `Tire 1 grupo de ${other}: ${5 * other} − ${other} = ${product}.`,
        ],
        helperText: `Outro caminho: comece em 5 × ${other} = ${5 * other} e tire ${other}.`,
        hintText: `4 × ${other} = (5 × ${other}) − ${other} = ${5 * other} − ${other} = ${product}.`,
      };
    case 3:
      return {
        strategyTitle: 'Soma de 3 grupos iguais',
        strategySteps: [
          `Junte 3 grupos de ${other}: ${other} + ${other} + ${other}.`,
          `Somando passo a passo, você obtém ${product}.`,
        ],
        helperText: `Outro caminho: some ${other} + ${other} + ${other}.`,
        hintText: `3 × ${other} = ${other} + ${other} + ${other} = ${product}.`,
      };
    case 6:
      return {
        strategyTitle: 'Dobro da tabuada do 3',
        strategySteps: [
          `Calcule 3 × ${other} = ${3 * other}.`,
          `Como 6 é o dobro de 3, dobre: ${3 * other} + ${3 * other} = ${product}.`,
        ],
        helperText: `Outro caminho: faça 3 × ${other} = ${3 * other} e dobre.`,
        hintText: `6 × ${other} é o dobro de 3 × ${other}: ${3 * other} + ${3 * other} = ${product}.`,
      };
    case 7:
      return {
        strategyTitle: 'Separe em 4 + 3',
        strategySteps: [
          `Faça 4 × ${other} = ${4 * other} e 3 × ${other} = ${3 * other}.`,
          `Junte os dois resultados: ${4 * other} + ${3 * other} = ${product}.`,
        ],
        helperText: `Outro caminho: ${4 * other} (4×${other}) + ${3 * other} (3×${other}).`,
        hintText: `7 × ${other} = ${4 * other} + ${3 * other} = ${product}.`,
      };
    default:
      return {
        strategyTitle: 'Vizinho do 10 (10 − 2)',
        strategySteps: [
          `Comece por 10 × ${other} = ${10 * other}.`,
          `Tire 2 × ${other} = ${2 * other}: ${10 * other} − ${2 * other} = ${product}.`,
        ],
        helperText: `Outro caminho: ${10 * other} (10×${other}) menos ${2 * other} (2×${other}).`,
        hintText: `8 × ${other} = (10 × ${other}) − (2 × ${other}) = ${10 * other} − ${2 * other} = ${product}.`,
      };
  }
}

export function buildFactExplanation(factorA: number, factorB: number): FactPedagogicalExample {
  const groupCount = Math.min(factorA, factorB);
  const itemsPerGroup = Math.max(factorA, factorB);
  const product = factorA * factorB;
  const repeatedTerms = Array.from({ length: groupCount }, () => String(itemsPerGroup));
  const repeatedAdditionText = `${groupCount} grupos de ${itemsPerGroup}: ${repeatedTerms.join(' + ')} = ${product}`;
  const commutativeHint =
    factorA !== factorB
      ? `A ordem dos números não muda o resultado: ${factorA} × ${factorB} = ${factorB} × ${factorA} = ${product}.`
      : `Multiplicação em quadrado: ${factorA} grupos de ${factorA} formam ${product}.`;

  const strategy = getStrategyDetails(factorA, factorB);
  const alternativeStrategy = getAlternativeStrategyDetails(factorA, factorB);

  return {
    factKey: getCanonicalMultiplicationKey(factorA, factorB),
    factorA,
    factorB,
    product,
    title: `${factorA} × ${factorB} = ${product}`,
    repeatedAdditionText,
    commutativeHint,
    strategyTitle: strategy.strategyTitle,
    strategySteps: strategy.strategySteps,
    alternativeStrategy,
    visualGroups: {
      groupCount,
      itemsPerGroup,
    },
  };
}

function generateMissingFactorOptions(
  correctFactor: number,
  rng: Rng,
): [number, number, number, number] {
  const chosen = new Set<number>([correctFactor]);
  const candidates = shuffleArray(
    [
      correctFactor - 1,
      correctFactor + 1,
      correctFactor - 2,
      correctFactor + 2,
      correctFactor - 3,
      correctFactor + 3,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      9,
      10,
    ].filter((n) => n >= 2 && n <= 10 && n !== correctFactor),
    rng,
  );

  for (const cand of candidates) {
    if (chosen.size >= 4) {
      break;
    }
    chosen.add(cand);
  }

  const arr = shuffleArray(Array.from(chosen), rng);
  return [arr[0], arr[1], arr[2], arr[3]];
}

function buildQuestionByFormat(params: {
  id: string;
  stage: 'practice' | 'verification';
  format: ReinforcementQuestionFormat;
  factorA: number;
  factorB: number;
  isTargetFact: boolean;
  includeHelper: boolean;
  missingSlot?: 'left' | 'right';
  rng: Rng;
}): ReinforcementQuestion {
  const {
    id,
    stage,
    format,
    factorA,
    factorB,
    isTargetFact,
    includeHelper,
    missingSlot = 'right',
    rng,
  } = params;
  const product = factorA * factorB;
  const factKey = getCanonicalMultiplicationKey(factorA, factorB);
  const strategy = getStrategyDetails(factorA, factorB);

  if (format === 'missing_factor') {
    const correctAnswer = missingSlot === 'right' ? factorB : factorA;
    const prompt =
      missingSlot === 'right'
        ? `${factorA} × ? = ${product}`
        : `? × ${factorB} = ${product}`;

    return {
      id,
      stage,
      format,
      factKey,
      isTargetFact,
      factorA,
      factorB,
      product,
      prompt,
      helperText: includeHelper
        ? `Pense: qual número multiplicado por ${missingSlot === 'right' ? factorA : factorB} dá ${product}?`
        : undefined,
      options: generateMissingFactorOptions(correctAnswer, rng),
      correctAnswer,
      hintText: `${factorA} × ${factorB} = ${product}, então o número que falta é ${correctAnswer}.`,
    };
  }

  if (format === 'commutative') {
    const swappedA = factorB;
    const swappedB = factorA;
    const { options } = generateMultiplicationOptions(swappedA, swappedB, rng);
    return {
      id,
      stage,
      format,
      factKey,
      isTargetFact,
      factorA: swappedA,
      factorB: swappedB,
      product,
      prompt: `${swappedA} × ${swappedB} = ?`,
      helperText: includeHelper
        ? `Lembre: ${factorA} × ${factorB} tem o mesmo resultado que ${swappedA} × ${swappedB}.`
        : undefined,
      options,
      correctAnswer: product,
      hintText: `${swappedA} × ${swappedB} é igual a ${factorA} × ${factorB} = ${product}.`,
    };
  }

  if (format === 'decomposition') {
    const { options } = generateMultiplicationOptions(factorA, factorB, rng);
    return {
      id,
      stage,
      format,
      factKey,
      isTargetFact,
      factorA,
      factorB,
      product,
      prompt: `Quanto é ${factorA} × ${factorB}?`,
      helperText: includeHelper ? strategy.helperText : undefined,
      options,
      correctAnswer: product,
      hintText: strategy.hintText,
    };
  }

  const { options } = generateMultiplicationOptions(factorA, factorB, rng);
  return {
    id,
    stage,
    format: 'direct',
    factKey,
    isTargetFact,
    factorA,
    factorB,
    product,
    prompt: `${factorA} × ${factorB} = ?`,
    helperText: includeHelper ? strategy.helperText : undefined,
    options,
    correctAnswer: product,
    hintText: strategy.hintText,
  };
}

function buildDistinctPositiveOptions(
  correctValue: number,
  rng: Rng,
): [number, number, number, number] {
  const chosen = new Set<number>([correctValue]);
  const deltas = shuffleArray([1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 10, -10], rng);
  for (const delta of deltas) {
    if (chosen.size >= 4) break;
    const cand = correctValue + delta;
    if (cand > 0) {
      chosen.add(cand);
    }
  }
  let extra = 6;
  while (chosen.size < 4) {
    chosen.add(correctValue + extra);
    extra += 1;
  }
  const arr = shuffleArray(Array.from(chosen), rng);
  return [arr[0], arr[1], arr[2], arr[3]];
}

function buildPrerequisiteQuestions(
  target: ReinforcementTarget,
  rng: Rng,
): PrerequisiteQuestion[] {
  const minFactor = Math.min(target.factorA, target.factorB);
  const maxFactor = Math.max(target.factorA, target.factorB);

  // 1. Agrupamentos
  const groupCount = Math.min(3, Math.max(2, minFactor));
  const groupTotal = groupCount * maxFactor;
  const groupingQ: PrerequisiteQuestion = {
    id: `prereq-group-${target.factKey}`,
    kind: 'grouping',
    prompt: `Quantos pontos há em ${groupCount} grupos de ${maxFactor}?`,
    visualGroups: { groupCount, itemsPerGroup: maxFactor },
    options: buildDistinctPositiveOptions(groupTotal, rng),
    correctAnswer: groupTotal,
    hintText: `Conte ${groupCount} grupos com ${maxFactor} pontos cada: dá ${groupTotal}.`,
    reconstructionTitle: 'Reconstrução de agrupamentos',
    reconstructionSteps: [
      `Cada linha mostra 1 grupo com ${maxFactor} pontos.`,
      `${groupCount} grupos juntos formam ${Array.from({ length: groupCount }, () => String(maxFactor)).join(' + ')} = ${groupTotal}.`,
    ],
  };

  // 2. Adição relacionada à decomposição do fato
  const splitPart = target.factorA >= 5 ? 5 : Math.max(1, Math.floor(target.factorA / 2));
  const addLeft = splitPart * target.factorB;
  const addRight = target.product - addLeft;
  const additionQ: PrerequisiteQuestion = {
    id: `prereq-add-${target.factKey}`,
    kind: 'addition',
    prompt: `Quanto é ${addLeft} + ${addRight}?`,
    options: buildDistinctPositiveOptions(target.product, rng),
    correctAnswer: target.product,
    hintText: `Junte as dezenas e unidades: ${addLeft} + ${addRight} = ${target.product}.`,
    reconstructionTitle: 'Reconstrução da adição',
    reconstructionSteps: [
      `Comece em ${addLeft} e some ${addRight} por partes.`,
      `${addLeft} + ${addRight} = ${target.product}.`,
    ],
  };

  // 3. Adição repetida ligada à multiplicação
  const repCount = Math.min(4, Math.max(2, minFactor));
  const repSum = repCount * maxFactor;
  const repTerms = Array.from({ length: repCount }, () => String(maxFactor)).join(' + ');
  const repeatedQ: PrerequisiteQuestion = {
    id: `prereq-rep-${target.factKey}`,
    kind: 'repeated_addition',
    prompt: `Somando ${repTerms}, qual é o total?`,
    options: buildDistinctPositiveOptions(repSum, rng),
    correctAnswer: repSum,
    hintText: `${repCount} parcelas de ${maxFactor} somam ${repSum} (${repCount} × ${maxFactor}).`,
    reconstructionTitle: 'Ligação entre soma repetida e multiplicação',
    reconstructionSteps: [
      `Contamos o ${maxFactor} repetido ${repCount} vezes: ${repTerms}.`,
      `${repCount} grupos de ${maxFactor} é exatamente ${repCount} × ${maxFactor} = ${repSum}.`,
    ],
  };

  return [groupingQ, additionQ, repeatedQ];
}

function pickAnchorFact(factorA: number, factorB: number): { a: number; b: number } {
  const neighborA = factorA > 2 ? factorA - 1 : factorA + 1;
  return { a: neighborA, b: factorB };
}

function getPlanLevelMetadata(level: InterventionLevel): {
  levelTitle: string;
  levelDescription: string;
} {
  switch (level) {
    case 1:
      return {
        levelTitle: 'Nível 1 • Reforço direcionado',
        levelDescription:
          'Exemplos visuais, prática variada e verificação de compreensão no seu ritmo.',
      };
    case 2:
      return {
        levelTitle: 'Nível 2 • Nova estratégia de raciocínio',
        levelDescription:
          'Explicação passo a passo com caminhos alternativos para compreender o resultado.',
      };
    case 3:
      return {
        levelTitle: 'Nível 3 • Reconstrução e base matemática',
        levelDescription:
          'Verificamos agrupamentos e somas antes de retomar as multiplicações.',
      };
  }
}

/**
 * Cria um plano completo de intervenção pedagógica progressiva (Nível 1, 2 ou 3):
 * - Nível 1: Reforço direcionado com exemplos visuais, prática variada e verificação.
 * - Nível 2: Múltiplas estratégias de raciocínio (decomposição, dobro, comutativa).
 * - Nível 3: Investigação de pré-requisitos (agrupamentos, adição, adição repetida) + reconstrução.
 */
export function createReinforcementPlan(params: {
  targets: readonly ReinforcementTarget[];
  modality: TrainingModality;
  sourceRoundId?: string | null;
  interventionLevel?: InterventionLevel;
  coachMemories?: readonly FactCoachMemoryRecord[];
  rng?: Rng;
}): ReinforcementPlan {
  const rng = params.rng ?? defaultRng;
  const dedupedTargets: ReinforcementTarget[] = [];
  const seenKeys = new Set<string>();
  for (const target of params.targets) {
    if (!seenKeys.has(target.factKey)) {
      seenKeys.add(target.factKey);
      dedupedTargets.push(target);
      if (dedupedTargets.length >= 4) {
        break;
      }
    }
  }
  const targets = dedupedTargets;
  const memoryMap = new Map<string, FactCoachMemoryRecord>(
    (params.coachMemories ?? []).map((m) => [m.factKey, m]),
  );

  let resolvedLevel: InterventionLevel = params.interventionLevel ?? 1;
  if (!params.interventionLevel && targets.length > 0) {
    for (const target of targets) {
      const targetLvl =
        target.recommendedLevel ??
        evaluateFactKnowledge({
          factKey: target.factKey,
          memory: memoryMap.get(target.factKey) ?? null,
        }).recommendedInterventionLevel ??
        1;
      if (targetLvl > resolvedLevel) {
        resolvedLevel = targetLvl;
      }
    }
  }

  const examples = targets.map((t) => buildFactExplanation(t.factorA, t.factorB));
  const strategiesSet = new Set<string>();
  for (const ex of examples) {
    strategiesSet.add(ex.strategyTitle);
    if (resolvedLevel >= 2) {
      strategiesSet.add(ex.alternativeStrategy.strategyTitle);
    }
  }

  const usedPromptsByFact = new Map<string, Set<string>>();

  const recordPrompt = (q: ReinforcementQuestion) => {
    const existing = usedPromptsByFact.get(q.factKey) ?? new Set<string>();
    existing.add(q.prompt);
    usedPromptsByFact.set(q.factKey, existing);
  };

  const firstWave: ReinforcementQuestion[] = [];
  const secondWave: ReinforcementQuestion[] = [];

  targets.forEach((target, idx) => {
    const useAltInPractice = resolvedLevel >= 2;
    const firstFormat: ReinforcementQuestionFormat = useAltInPractice
      ? 'decomposition'
      : target.factorA !== target.factorB && idx % 2 === 1
        ? 'commutative'
        : 'decomposition';

    const qA = buildQuestionByFormat({
      id: `reinf-p1-${idx}-${target.factKey}`,
      stage: 'practice',
      format: firstFormat,
      factorA: target.factorA,
      factorB: target.factorB,
      isTargetFact: true,
      includeHelper: true,
      rng,
    });

    if (useAltInPractice && examples[idx]) {
      qA.helperText = examples[idx].alternativeStrategy.helperText;
      qA.hintText = examples[idx].alternativeStrategy.hintText;
    }

    recordPrompt(qA);
    firstWave.push(qA);

    const missingSlot: 'left' | 'right' = idx % 2 === 0 ? 'right' : 'left';
    const qB = buildQuestionByFormat({
      id: `reinf-p2-${idx}-${target.factKey}`,
      stage: 'practice',
      format: 'missing_factor',
      factorA: target.factorA,
      factorB: target.factorB,
      isTargetFact: true,
      includeHelper: true,
      missingSlot,
      rng,
    });
    recordPrompt(qB);
    secondWave.push(qB);
  });

  let practiceQuestions: ReinforcementQuestion[] = [];
  if (targets.length === 1) {
    const only = targets[0];
    const anchor = pickAnchorFact(only.factorA, only.factorB);
    const anchorQ = buildQuestionByFormat({
      id: `reinf-anchor-${anchor.a}x${anchor.b}`,
      stage: 'practice',
      format: 'direct',
      factorA: anchor.a,
      factorB: anchor.b,
      isTargetFact: false,
      includeHelper: true,
      rng,
    });
    practiceQuestions = [firstWave[0], anchorQ, secondWave[0]];
  } else if (targets.length > 1) {
    practiceQuestions = [...firstWave, ...secondWave];
  }

  const verificationRaw = targets.map((target, idx) => {
    const used = usedPromptsByFact.get(target.factKey) ?? new Set<string>();

    const candidateFormats: Array<{
      format: ReinforcementQuestionFormat;
      missingSlot?: 'left' | 'right';
    }> = [];

    if (target.factorA !== target.factorB) {
      candidateFormats.push({ format: 'commutative' });
    }
    candidateFormats.push({ format: 'direct' });
    candidateFormats.push({ format: 'missing_factor', missingSlot: 'left' });
    candidateFormats.push({ format: 'missing_factor', missingSlot: 'right' });

    let chosen = candidateFormats[0];
    for (const candidate of candidateFormats) {
      const preview = buildQuestionByFormat({
        id: `preview-${idx}`,
        stage: 'verification',
        format: candidate.format,
        factorA: target.factorA,
        factorB: target.factorB,
        isTargetFact: true,
        includeHelper: false,
        missingSlot: candidate.missingSlot,
        rng,
      });
      if (!used.has(preview.prompt)) {
        chosen = candidate;
        break;
      }
    }

    return buildQuestionByFormat({
      id: `reinf-v-${idx}-${target.factKey}`,
      stage: 'verification',
      format: chosen.format,
      factorA: target.factorA,
      factorB: target.factorB,
      isTargetFact: true,
      includeHelper: false,
      missingSlot: chosen.missingSlot,
      rng,
    });
  });

  const verificationQuestions = shuffleArray(verificationRaw, rng);
  const prerequisiteQuestions =
    resolvedLevel === 3 && targets.length > 0
      ? buildPrerequisiteQuestions(targets[0], rng)
      : [];
  const levelMeta = getPlanLevelMetadata(resolvedLevel);

  return {
    id: `reinf_${Date.now()}_${Math.floor(rng.next() * 1_000_000)}`,
    moduleId: 'multiplication',
    modality: params.modality,
    sourceRoundId: params.sourceRoundId ?? null,
    interventionLevel: resolvedLevel,
    levelTitle: levelMeta.levelTitle,
    levelDescription: levelMeta.levelDescription,
    strategiesUsed: Array.from(strategiesSet),
    prerequisiteQuestions,
    targets,
    examples,
    practiceQuestions,
    verificationQuestions,
  };
}

export function createRetryReinforcementPlan(
  previousPlan: ReinforcementPlan,
  unverifiedFactKeys: readonly string[],
  rng: Rng = defaultRng,
): ReinforcementPlan {
  const keySet = new Set(unverifiedFactKeys);
  const remainingTargets = previousPlan.targets.filter((t) => keySet.has(t.factKey));
  const nextTargets =
    remainingTargets.length > 0 ? remainingTargets : previousPlan.targets;
  const escalatedLevel: InterventionLevel =
    previousPlan.interventionLevel === 1 ? 2 : 3;

  const nextPlan = createReinforcementPlan({
    targets: nextTargets,
    modality: previousPlan.modality,
    sourceRoundId: previousPlan.sourceRoundId,
    interventionLevel: escalatedLevel,
    rng,
  });
  if (nextPlan.id === previousPlan.id) {
    return {
      ...nextPlan,
      id: `${nextPlan.id}_retry`,
    };
  }
  return nextPlan;
}
