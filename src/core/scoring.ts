import { computeDifficultyMetrics } from './adaptiveIntelligence';
import type {
  AnswerRecord,
  LevelBestRecord,
  LevelNumber,
  MathModuleId,
  PersonalRecords,
  RecentFactAttempt,
  RoundSummary,
  TrainingModality,
} from './types';

export function computeFactDifficultyScore(recentResults: readonly RecentFactAttempt[]): number {
  return computeDifficultyMetrics(recentResults).difficultyScore;
}

function createEmptyLevelBest(): LevelBestRecord {
  return {
    roundsPlayed: 0,
    bestCorrect: 0,
    bestCorrectWithinTime: 0,
    bestAvgResponseMs: null,
    bestStreak: 0,
  };
}

export function createEmptyRecords(): PersonalRecords {
  return {
    bestCorrect: 0,
    bestCorrectWithinTime: 0,
    bestStreak: 0,
    bestAvgResponseMs: null,
    bestByLevel: {
      1: createEmptyLevelBest(),
      2: createEmptyLevelBest(),
      3: createEmptyLevelBest(),
      4: createEmptyLevelBest(),
    },
  };
}

export interface CalculateRoundSummaryParams {
  id: string;
  moduleId: MathModuleId;
  modality?: TrainingModality | null;
  roundNumber: number;
  level: LevelNumber;
  timeLimitMs: number;
  answers: readonly AnswerRecord[];
  startedAt: number;
  completedAt: number;
  qualifiedForPromotion?: boolean;
  promotedToLevel?: LevelNumber | null;
  masteredLevel4InRound?: boolean;
  brokenRecords?: string[];
  newlyUnlockedAchievements?: string[];
}

export function calculateMaxStreak(answers: readonly AnswerRecord[]): number {
  let currentStreak = 0;
  let maxStreak = 0;

  for (const answer of answers) {
    if (answer.outcome === 'correct') {
      currentStreak += 1;
      if (currentStreak > maxStreak) {
        maxStreak = currentStreak;
      }
    } else {
      currentStreak = 0;
    }
  }

  return maxStreak;
}

export function calculateRoundSummary(params: CalculateRoundSummaryParams): RoundSummary {
  const { answers, timeLimitMs } = params;

  // Deduplicação defensiva por questionIndex para impedir contagem dupla
  const seenIndices = new Set<number>();
  const uniqueAnswers: AnswerRecord[] = [];
  for (const answer of answers) {
    if (!seenIndices.has(answer.questionIndex)) {
      seenIndices.add(answer.questionIndex);
      uniqueAnswers.push(answer);
    }
  }
  uniqueAnswers.sort((a, b) => a.questionIndex - b.questionIndex);

  const totalQuestions = uniqueAnswers.length;

  let correctCount = 0;
  let wrongCount = 0;
  let timeoutCount = 0;
  let correctWithinTimeCount = 0;
  let answeredSumMs = 0;
  let answeredCount = 0;
  let effectiveSumMs = 0;
  let bestResponseMs: number | null = null;

  for (const answer of uniqueAnswers) {
    if (answer.outcome === 'correct') {
      correctCount += 1;
      if (answer.withinTimeLimit) {
        correctWithinTimeCount += 1;
      }
      if (bestResponseMs === null || answer.responseTimeMs < bestResponseMs) {
        bestResponseMs = answer.responseTimeMs;
      }
      answeredSumMs += answer.responseTimeMs;
      answeredCount += 1;
      effectiveSumMs += answer.responseTimeMs;
    } else if (answer.outcome === 'wrong') {
      wrongCount += 1;
      answeredSumMs += answer.responseTimeMs;
      answeredCount += 1;
      effectiveSumMs += answer.responseTimeMs;
    } else {
      timeoutCount += 1;
      effectiveSumMs += answer.timeLimitMs;
    }
  }

  const accuracyPercent =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const avgResponseMs =
    answeredCount > 0 ? Math.round(answeredSumMs / answeredCount) : timeLimitMs;
  const avgEffectiveResponseMs =
    totalQuestions > 0 ? Math.round(effectiveSumMs / totalQuestions) : timeLimitMs;
  const maxStreak = calculateMaxStreak(uniqueAnswers);

  return {
    id: params.id,
    moduleId: params.moduleId,
    modality: params.modality ?? null,
    roundNumber: params.roundNumber,
    level: params.level,
    timeLimitMs,
    totalQuestions,
    correctCount,
    wrongCount,
    timeoutCount,
    correctWithinTimeCount,
    accuracyPercent,
    avgResponseMs,
    avgEffectiveResponseMs,
    bestResponseMs,
    maxStreak,
    qualifiedForPromotion: params.qualifiedForPromotion ?? false,
    promotedToLevel: params.promotedToLevel ?? null,
    masteredLevel4InRound: params.masteredLevel4InRound ?? false,
    brokenRecords: params.brokenRecords ?? [],
    newlyUnlockedAchievements: params.newlyUnlockedAchievements ?? [],
    startedAt: params.startedAt,
    completedAt: params.completedAt,
  };
}

export interface RecordUpdateResult {
  nextRecords: PersonalRecords;
  brokenRecords: string[];
}

export function updatePersonalRecords(
  records: PersonalRecords,
  summary: RoundSummary,
): RecordUpdateResult {
  const brokenRecords: string[] = [];

  let bestCorrect = records.bestCorrect;
  if (summary.correctCount > bestCorrect) {
    bestCorrect = summary.correctCount;
    brokenRecords.push('Maior número de acertos');
  }

  let bestCorrectWithinTime = records.bestCorrectWithinTime;
  if (summary.correctWithinTimeCount > bestCorrectWithinTime) {
    bestCorrectWithinTime = summary.correctWithinTimeCount;
    if (!brokenRecords.includes('Maior número de acertos')) {
      brokenRecords.push('Mais acertos no prazo');
    }
  }

  let bestStreak = records.bestStreak;
  if (summary.maxStreak > bestStreak) {
    bestStreak = summary.maxStreak;
    brokenRecords.push('Maior sequência de acertos');
  }

  let bestAvgResponseMs = records.bestAvgResponseMs;
  if (
    summary.correctCount > 0 &&
    (bestAvgResponseMs === null || summary.avgEffectiveResponseMs < bestAvgResponseMs)
  ) {
    bestAvgResponseMs = summary.avgEffectiveResponseMs;
    brokenRecords.push('Tempo médio mais rápido');
  }

  const prevLevelBest = records.bestByLevel[summary.level] ?? createEmptyLevelBest();
  const nextLevelBest: LevelBestRecord = {
    roundsPlayed: prevLevelBest.roundsPlayed + 1,
    bestCorrect: Math.max(prevLevelBest.bestCorrect, summary.correctCount),
    bestCorrectWithinTime: Math.max(
      prevLevelBest.bestCorrectWithinTime,
      summary.correctWithinTimeCount,
    ),
    bestAvgResponseMs:
      summary.correctCount > 0
        ? prevLevelBest.bestAvgResponseMs === null
          ? summary.avgEffectiveResponseMs
          : Math.min(prevLevelBest.bestAvgResponseMs, summary.avgEffectiveResponseMs)
        : prevLevelBest.bestAvgResponseMs,
    bestStreak: Math.max(prevLevelBest.bestStreak, summary.maxStreak),
  };

  return {
    brokenRecords,
    nextRecords: {
      bestCorrect,
      bestCorrectWithinTime,
      bestStreak,
      bestAvgResponseMs,
      bestByLevel: {
        ...records.bestByLevel,
        [summary.level]: nextLevelBest,
      },
    },
  };
}
