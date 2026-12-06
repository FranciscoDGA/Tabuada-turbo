import { isValidModality } from './modalities';
import type {
  FactMasteryStatus,
  FactStatRecord,
  QuestionOutcome,
  RecentFactAttempt,
  TrainingModality,
} from './types';

export const RECENT_ATTEMPT_WINDOW = 10;
export const SLOW_ANSWER_RATIO_THRESHOLD = 0.65;
export const VERY_SLOW_RATIO_THRESHOLD = 0.8;

export interface ComputedDifficultyMetrics {
  avgRecentResponseMs: number;
  difficultyFrequency: number;
  difficultyScore: number;
  masteryStatus: FactMasteryStatus;
}

export function getMasteryLabel(status: FactMasteryStatus): string {
  switch (status) {
    case 'mastered':
      return 'Dominada';
    case 'developing':
      return 'Em desenvolvimento';
    case 'needs_reinforcement':
      return 'Precisa de reforço';
  }
}

function getAttemptTimeRatio(attempt: RecentFactAttempt): number {
  if (attempt.timeLimitMs <= 0) {
    return 1;
  }
  return Math.max(0, Math.min(1, attempt.responseTimeMs / attempt.timeLimitMs));
}

/**
 * Classifica o domínio de uma multiplicação considerando precisão e velocidade:
 * - Dominada ('mastered'): >= 3 tentativas recentes, >= 90% de acertos, tempo médio <= 60% do limite,
 *   nenhum timeout nos últimos 3 registros e última tentativa correta e ágil (<= 65% do limite).
 * - Precisa de reforço ('needs_reinforcement'): taxa de acerto baixa (< 70% em >= 2 tentativas),
 *   múltiplos erros/timeouts com precisão < 80%, erro inicial na 1ª tentativa, ou lentidão média >= 80%.
 * - Em desenvolvimento ('developing'): casos intermediários e erro isolado após histórico positivo.
 */
export function classifyFactMastery(
  recentResults: readonly RecentFactAttempt[],
): FactMasteryStatus {
  if (recentResults.length === 0) {
    return 'developing';
  }

  const attempts = recentResults.length;
  let correctCount = 0;
  let errorOrTimeoutCount = 0;
  let ratioSum = 0;

  for (const item of recentResults) {
    if (item.outcome === 'correct') {
      correctCount += 1;
    } else {
      errorOrTimeoutCount += 1;
    }
    ratioSum += getAttemptTimeRatio(item);
  }

  const accuracyRate = correctCount / attempts;
  const avgTimeRatio = ratioSum / attempts;
  const lastResult = recentResults[attempts - 1];
  const lastThree = recentResults.slice(-3);
  const hasRecentTimeout = lastThree.some((entry) => entry.outcome === 'timeout');

  if (
    attempts >= 3 &&
    accuracyRate >= 0.9 &&
    avgTimeRatio <= 0.6 &&
    !hasRecentTimeout &&
    lastResult.outcome === 'correct' &&
    getAttemptTimeRatio(lastResult) <= SLOW_ANSWER_RATIO_THRESHOLD
  ) {
    return 'mastered';
  }

  if (attempts === 1 && errorOrTimeoutCount === 1) {
    return 'needs_reinforcement';
  }

  if (attempts >= 2) {
    if (accuracyRate < 0.7 || (errorOrTimeoutCount >= 2 && accuracyRate < 0.8)) {
      return 'needs_reinforcement';
    }
    if (avgTimeRatio >= VERY_SLOW_RATIO_THRESHOLD) {
      return 'needs_reinforcement';
    }
  }

  return 'developing';
}

export function computeDifficultyMetrics(
  recentResults: readonly RecentFactAttempt[],
): ComputedDifficultyMetrics {
  if (recentResults.length === 0) {
    return {
      avgRecentResponseMs: 0,
      difficultyFrequency: 0.25,
      difficultyScore: 0.25,
      masteryStatus: 'developing',
    };
  }

  let errorCount = 0;
  let slowOrErrorCount = 0;
  let ratioSum = 0;
  let responseSum = 0;

  for (const item of recentResults) {
    const ratio = getAttemptTimeRatio(item);
    ratioSum += ratio;
    responseSum += item.responseTimeMs;

    if (item.outcome !== 'correct') {
      errorCount += 1;
      slowOrErrorCount += 1;
    } else if (ratio > SLOW_ANSWER_RATIO_THRESHOLD) {
      slowOrErrorCount += 1;
    }
  }

  const attempts = recentResults.length;
  const avgRecentResponseMs = Math.round(responseSum / attempts);
  const difficultyFrequency = Number((slowOrErrorCount / attempts).toFixed(4));

  // Suavização bayesiana leve (equivalente a +1 acerto rápido prévio) evita penalizar erro isolado
  const smoothedErrorRate = errorCount / (attempts + 1);
  const avgRatio = ratioSum / attempts;
  const slowFactor = Math.max(0, Math.min(1, (avgRatio - 0.5) / 0.5));
  const difficultyScore = Number((smoothedErrorRate * 0.68 + slowFactor * 0.32).toFixed(4));

  return {
    avgRecentResponseMs,
    difficultyFrequency,
    difficultyScore,
    masteryStatus: classifyFactMastery(recentResults),
  };
}

/**
 * Calcula peso para sorteio inteligente dentro das cotas configuradas por modalidade,
 * ajustando a atenção às contas com dificuldade sem abandonar as já dominadas.
 */
export function computeAdaptiveWeight(
  stat: FactStatRecord | undefined,
  currentRoundNumber?: number,
  modality: TrainingModality = 'normal',
): number {
  if (!stat || stat.attempts === 0) {
    return modality === 'normal' ? 1.2 : 1.25;
  }

  const normalized = normalizeFactStat(stat);
  const roundsSinceSeen =
    currentRoundNumber !== undefined && normalized.lastSeenRoundNumber > 0
      ? Math.max(0, currentRoundNumber - normalized.lastSeenRoundNumber)
      : 0;
  const spacedReviewBonus = Math.min(0.35, roundsSinceSeen * 0.08);

  if (modality === 'hard') {
    switch (normalized.masteryStatus) {
      case 'mastered':
        return Number((0.95 + spacedReviewBonus).toFixed(3));
      case 'developing':
        return Number(
          Math.min(2.5, 1.55 + normalized.difficultyScore * 0.95 + spacedReviewBonus * 0.5).toFixed(
            3,
          ),
        );
      case 'needs_reinforcement':
        return Number(Math.min(4.2, 2.6 + normalized.difficultyScore * 1.6).toFixed(3));
    }
  }

  if (modality === 'intermediate') {
    switch (normalized.masteryStatus) {
      case 'mastered':
        return Number((1.0 + spacedReviewBonus).toFixed(3));
      case 'developing':
        return Number(
          Math.min(2.2, 1.45 + normalized.difficultyScore * 0.75 + spacedReviewBonus * 0.5).toFixed(
            3,
          ),
        );
      case 'needs_reinforcement':
        return Number(Math.min(3.1, 2.0 + normalized.difficultyScore * 1.1).toFixed(3));
    }
  }

  switch (normalized.masteryStatus) {
    case 'mastered':
      return Number((1.0 + spacedReviewBonus).toFixed(3));
    case 'developing':
      return Number(
        Math.min(1.85, 1.35 + normalized.difficultyScore * 0.5 + spacedReviewBonus * 0.5).toFixed(
          3,
        ),
      );
    case 'needs_reinforcement':
      return Number(Math.min(2.6, 1.85 + normalized.difficultyScore * 0.75).toFixed(3));
  }
}

/**
 * Normaliza registros antigos do Prompt 02 ou anteriores à introdução das modalidades,
 * sem inventar modalidade original para dados legados.
 */
export function normalizeFactStat(
  raw: Omit<
    FactStatRecord,
    | 'totalResponseTimeMs'
    | 'avgResponseMs'
    | 'lastOutcome'
    | 'lastResponseTimeMs'
    | 'difficultyFrequency'
    | 'masteryStatus'
    | 'modality'
  > &
    Partial<
      Pick<
        FactStatRecord,
        | 'totalResponseTimeMs'
        | 'avgResponseMs'
        | 'lastOutcome'
        | 'lastResponseTimeMs'
        | 'difficultyFrequency'
        | 'masteryStatus'
        | 'modality'
      >
    >,
): FactStatRecord {
  const recent = Array.isArray(raw.recentResults) ? raw.recentResults : [];
  const lastEntry = recent.length > 0 ? recent[recent.length - 1] : null;
  const computed = computeDifficultyMetrics(recent);

  const fallbackAvg =
    raw.avgResponseMs ??
    (raw.avgRecentResponseMs > 0 ? raw.avgRecentResponseMs : computed.avgRecentResponseMs);
  const totalResponseTimeMs =
    raw.totalResponseTimeMs ?? Math.round(fallbackAvg * Math.max(0, raw.attempts));
  const avgResponseMs =
    raw.avgResponseMs ??
    (raw.attempts > 0 ? Math.round(totalResponseTimeMs / raw.attempts) : 0);

  let derivedStatus: FactMasteryStatus = raw.masteryStatus ?? computed.masteryStatus;
  if (!raw.masteryStatus && recent.length === 0 && raw.attempts > 0) {
    const acc = raw.correctCount / raw.attempts;
    derivedStatus = acc < 0.7 ? 'needs_reinforcement' : acc >= 0.9 ? 'mastered' : 'developing';
  }

  return {
    id: raw.id,
    moduleId: raw.moduleId,
    modality: isValidModality(raw.modality) ? raw.modality : null,
    factKey: raw.factKey,
    categoryKey: raw.categoryKey,
    prompt: raw.prompt,
    attempts: raw.attempts,
    correctCount: raw.correctCount,
    wrongCount: raw.wrongCount,
    timeoutCount: raw.timeoutCount,
    totalResponseTimeMs,
    avgResponseMs,
    recentResults: recent,
    avgRecentResponseMs:
      raw.avgRecentResponseMs > 0 ? raw.avgRecentResponseMs : computed.avgRecentResponseMs,
    lastOutcome: (raw.lastOutcome ?? lastEntry?.outcome ?? null) as QuestionOutcome | null,
    lastResponseTimeMs: raw.lastResponseTimeMs ?? lastEntry?.responseTimeMs ?? null,
    difficultyFrequency: raw.difficultyFrequency ?? computed.difficultyFrequency,
    difficultyScore: raw.difficultyScore,
    masteryStatus: derivedStatus,
    lastSeenRoundNumber: raw.lastSeenRoundNumber,
    updatedAt: raw.updatedAt,
  };
}
