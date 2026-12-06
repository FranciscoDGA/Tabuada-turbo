import { createEmptyRecords } from '../scoring';
import type {
  AnswerRecord,
  LevelBestRecord,
  LevelNumber,
  MathModuleId,
  PersonalRecords,
  RoundSummary,
  UserProfile,
} from '../types';

const VALID_MODULE_IDS = new Set<MathModuleId>([
  'multiplication',
  'addition',
  'subtraction',
  'division',
  'word_problems',
  'olympiad_challenges',
]);

export function isValidModuleId(value: unknown): value is MathModuleId {
  return typeof value === 'string' && VALID_MODULE_IDS.has(value as MathModuleId);
}

export function isValidLevelNumber(value: unknown): value is LevelNumber {
  return value === 1 || value === 2 || value === 3 || value === 4;
}

function asNonNegativeInt(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return Math.round(value);
  }
  return fallback;
}

function asPositiveMsOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return Math.round(value);
  }
  return null;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === 'string' && item.length > 0);
}

function normalizeLevelBest(raw: unknown): LevelBestRecord {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    roundsPlayed: asNonNegativeInt(obj.roundsPlayed, 0),
    bestCorrect: asNonNegativeInt(obj.bestCorrect, 0),
    bestCorrectWithinTime: asNonNegativeInt(obj.bestCorrectWithinTime, 0),
    bestAvgResponseMs: asPositiveMsOrNull(obj.bestAvgResponseMs),
    bestStreak: asNonNegativeInt(obj.bestStreak, 0),
  };
}

export function normalizeUserProfile(raw: unknown, fallback: UserProfile): UserProfile {
  if (typeof raw !== 'object' || raw === null) {
    return fallback;
  }
  const obj = raw as Record<string, unknown>;
  const rawLevel =
    typeof obj.levelProgress === 'object' && obj.levelProgress !== null
      ? (obj.levelProgress as Record<string, unknown>)
      : {};
  const rawRecords =
    typeof obj.records === 'object' && obj.records !== null
      ? (obj.records as Record<string, unknown>)
      : {};
  const rawByLevel =
    typeof rawRecords.bestByLevel === 'object' && rawRecords.bestByLevel !== null
      ? (rawRecords.bestByLevel as Record<string, unknown>)
      : {};
  const rawTotals =
    typeof obj.totals === 'object' && obj.totals !== null
      ? (obj.totals as Record<string, unknown>)
      : {};
  const rawSettings =
    typeof obj.settings === 'object' && obj.settings !== null
      ? (obj.settings as Record<string, unknown>)
      : {};

  const emptyRec = createEmptyRecords();
  const records: PersonalRecords = {
    bestCorrect: asNonNegativeInt(rawRecords.bestCorrect, emptyRec.bestCorrect),
    bestCorrectWithinTime: asNonNegativeInt(
      rawRecords.bestCorrectWithinTime,
      emptyRec.bestCorrectWithinTime,
    ),
    bestStreak: asNonNegativeInt(rawRecords.bestStreak, emptyRec.bestStreak),
    bestAvgResponseMs: asPositiveMsOrNull(rawRecords.bestAvgResponseMs),
    bestByLevel: {
      1: normalizeLevelBest(rawByLevel['1']),
      2: normalizeLevelBest(rawByLevel['2']),
      3: normalizeLevelBest(rawByLevel['3']),
      4: normalizeLevelBest(rawByLevel['4']),
    },
  };

  return {
    id: 'default',
    schemaVersion: asNonNegativeInt(obj.schemaVersion, fallback.schemaVersion),
    levelProgress: {
      currentLevel: isValidLevelNumber(rawLevel.currentLevel)
        ? rawLevel.currentLevel
        : fallback.levelProgress.currentLevel,
      consecutiveQualifyingRounds: asNonNegativeInt(
        rawLevel.consecutiveQualifyingRounds,
        fallback.levelProgress.consecutiveQualifyingRounds,
      ),
      level4Mastered:
        typeof rawLevel.level4Mastered === 'boolean'
          ? rawLevel.level4Mastered
          : fallback.levelProgress.level4Mastered,
    },
    records,
    totals: {
      completedRounds: asNonNegativeInt(
        rawTotals.completedRounds,
        fallback.totals.completedRounds,
      ),
      totalQuestions: asNonNegativeInt(rawTotals.totalQuestions, fallback.totals.totalQuestions),
      totalCorrect: asNonNegativeInt(rawTotals.totalCorrect, fallback.totals.totalCorrect),
      totalCorrectWithinTime: asNonNegativeInt(
        rawTotals.totalCorrectWithinTime,
        fallback.totals.totalCorrectWithinTime,
      ),
    },
    unlockedAchievementIds: asStringArray(obj.unlockedAchievementIds),
    settings: {
      soundEnabled:
        typeof rawSettings.soundEnabled === 'boolean'
          ? rawSettings.soundEnabled
          : fallback.settings.soundEnabled,
      reducedMotion:
        typeof rawSettings.reducedMotion === 'boolean'
          ? rawSettings.reducedMotion
          : fallback.settings.reducedMotion,
    },
    createdAt: asNonNegativeInt(obj.createdAt, fallback.createdAt),
    updatedAt: asNonNegativeInt(obj.updatedAt, fallback.updatedAt),
  };
}

/**
 * Normaliza registros de rodadas sem inventar métricas ausentes (ex.: `bestResponseMs` legado = `null`).
 */
export function normalizeRoundSummary(raw: unknown): RoundSummary | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !isValidModuleId(obj.moduleId)) {
    return null;
  }

  const totalQuestions = asNonNegativeInt(obj.totalQuestions, 30);
  const correctCount = asNonNegativeInt(obj.correctCount, 0);
  const derivedAccuracy =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  return {
    id: obj.id,
    moduleId: obj.moduleId,
    roundNumber: asNonNegativeInt(obj.roundNumber, 1),
    level: isValidLevelNumber(obj.level) ? obj.level : 1,
    timeLimitMs: asNonNegativeInt(obj.timeLimitMs, 10_000),
    totalQuestions,
    correctCount,
    wrongCount: asNonNegativeInt(obj.wrongCount, 0),
    timeoutCount: asNonNegativeInt(obj.timeoutCount, 0),
    correctWithinTimeCount: asNonNegativeInt(obj.correctWithinTimeCount, 0),
    accuracyPercent:
      typeof obj.accuracyPercent === 'number' && Number.isFinite(obj.accuracyPercent)
        ? Math.max(0, Math.min(100, Math.round(obj.accuracyPercent)))
        : derivedAccuracy,
    avgResponseMs: asNonNegativeInt(obj.avgResponseMs, 0),
    avgEffectiveResponseMs: asNonNegativeInt(
      obj.avgEffectiveResponseMs,
      asNonNegativeInt(obj.avgResponseMs, 0),
    ),
    bestResponseMs: asPositiveMsOrNull(obj.bestResponseMs),
    maxStreak: asNonNegativeInt(obj.maxStreak, 0),
    qualifiedForPromotion:
      typeof obj.qualifiedForPromotion === 'boolean' ? obj.qualifiedForPromotion : false,
    promotedToLevel: isValidLevelNumber(obj.promotedToLevel) ? obj.promotedToLevel : null,
    masteredLevel4InRound:
      typeof obj.masteredLevel4InRound === 'boolean' ? obj.masteredLevel4InRound : false,
    brokenRecords: asStringArray(obj.brokenRecords),
    newlyUnlockedAchievements: asStringArray(obj.newlyUnlockedAchievements),
    startedAt: asNonNegativeInt(obj.startedAt, 0),
    completedAt: asNonNegativeInt(obj.completedAt, 0),
  };
}

export function validateAnswerRecord(answer: AnswerRecord): void {
  if (!Number.isInteger(answer.questionIndex) || answer.questionIndex < 0) {
    throw new Error(`Índice de pergunta inválido: ${answer.questionIndex}`);
  }
  if (
    typeof answer.responseTimeMs !== 'number' ||
    !Number.isFinite(answer.responseTimeMs) ||
    answer.responseTimeMs < 0
  ) {
    throw new Error(`Tempo de resposta inválido na questão ${answer.questionIndex}`);
  }
  if (
    typeof answer.timeLimitMs !== 'number' ||
    !Number.isFinite(answer.timeLimitMs) ||
    answer.timeLimitMs <= 0
  ) {
    throw new Error(`Limite de tempo inválido na questão ${answer.questionIndex}`);
  }
  if (!Array.isArray(answer.options) || answer.options.length !== 4) {
    throw new Error(`Alternativas inválidas na questão ${answer.questionIndex}`);
  }
  if (
    answer.outcome !== 'correct' &&
    answer.outcome !== 'wrong' &&
    answer.outcome !== 'timeout'
  ) {
    throw new Error(`Resultado inválido na questão ${answer.questionIndex}`);
  }
  if (!Number.isFinite(answer.correctAnswer)) {
    throw new Error(`Resposta correta inválida na questão ${answer.questionIndex}`);
  }
  if (answer.selectedAnswer !== null && !Number.isFinite(answer.selectedAnswer)) {
    throw new Error(`Resposta selecionada inválida na questão ${answer.questionIndex}`);
  }
}
