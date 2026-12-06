import { evaluateAchievements } from '../achievements';
import {
  RECENT_ATTEMPT_WINDOW,
  computeDifficultyMetrics,
  normalizeFactStat,
} from '../adaptiveIntelligence';
import { evaluateLevelProgression, type ProgressionEvaluationResult } from '../levels';
import { createEmptyRecords, updatePersonalRecords } from '../scoring';
import type {
  AnswerRecord,
  FactStatRecord,
  LevelHistoryEntry,
  MathModuleId,
  RoundSummary,
  UserProfile,
  UserSettings,
} from '../types';
import { getDatabase } from './db';
import {
  clearActiveRoundMarker,
  clearLocalProgress,
  readLocalLevelProgress,
  readLocalSettings,
  writeLocalLevelProgress,
  writeLocalSettings,
} from './localPrefs';
import {
  normalizeRoundSummary,
  normalizeUserProfile,
  validateAnswerRecord,
} from './normalizers';

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export function createDefaultProfile(now: number = Date.now()): UserProfile {
  const savedSettings = readLocalSettings();
  const savedLevel = readLocalLevelProgress();
  return {
    id: 'default',
    schemaVersion: 1,
    levelProgress: savedLevel ?? {
      currentLevel: 1,
      consecutiveQualifyingRounds: 0,
      level4Mastered: false,
    },
    records: createEmptyRecords(),
    totals: {
      completedRounds: 0,
      totalQuestions: 0,
      totalCorrect: 0,
      totalCorrectWithinTime: 0,
    },
    unlockedAchievementIds: [],
    settings: savedSettings ?? {
      soundEnabled: true,
      reducedMotion: false,
    },
    createdAt: now,
    updatedAt: now,
  };
}

export async function getProfile(): Promise<UserProfile> {
  const db = await getDatabase();
  const fallback = createDefaultProfile();
  const existing = await db.get('profile', 'default');
  if (existing) {
    const normalized = normalizeUserProfile(existing, fallback);
    writeLocalSettings(normalized.settings);
    writeLocalLevelProgress(normalized.levelProgress);
    return normalized;
  }
  await db.put('profile', fallback);
  writeLocalSettings(fallback.settings);
  writeLocalLevelProgress(fallback.levelProgress);
  return fallback;
}

export async function updateSettings(partial: Partial<UserSettings>): Promise<UserProfile> {
  const db = await getDatabase();
  const tx = db.transaction('profile', 'readwrite');
  const store = tx.objectStore('profile');
  const fallback = createDefaultProfile();
  const current = normalizeUserProfile(await store.get('default'), fallback);
  const updated: UserProfile = {
    ...current,
    settings: {
      ...current.settings,
      ...partial,
    },
    updatedAt: Date.now(),
  };
  await store.put(updated);
  await tx.done;
  writeLocalSettings(updated.settings);
  return updated;
}

export interface SaveCompletedRoundInput {
  moduleId: MathModuleId;
  summary: RoundSummary;
  answers: readonly AnswerRecord[];
}

export interface SaveCompletedRoundResult {
  summary: RoundSummary;
  profile: UserProfile;
  progression: ProgressionEvaluationResult;
  brokenRecords: string[];
  newlyUnlockedAchievements: string[];
  wasDuplicate: boolean;
}

function validateCompletedRoundInput(input: SaveCompletedRoundInput): void {
  const { summary, answers } = input;
  if (answers.length === 0 || answers.length !== summary.totalQuestions) {
    throw new Error(
      `Rodada inválida para gravação: esperado ${summary.totalQuestions} respostas, recebido ${answers.length}.`,
    );
  }

  const seenIndices = new Set<number>();
  for (const answer of answers) {
    validateAnswerRecord(answer);
    if (seenIndices.has(answer.questionIndex)) {
      throw new Error(`Pergunta duplicada na rodada: índice ${answer.questionIndex}.`);
    }
    seenIndices.add(answer.questionIndex);
  }
}

export async function saveCompletedRound(
  input: SaveCompletedRoundInput,
): Promise<SaveCompletedRoundResult> {
  validateCompletedRoundInput(input);
  const { moduleId, summary, answers } = input;

  const db = await getDatabase();
  const tx = db.transaction(
    ['profile', 'rounds', 'answers', 'factStats', 'levelHistory'],
    'readwrite',
  );

  const profileStore = tx.objectStore('profile');
  const roundsStore = tx.objectStore('rounds');
  const answersStore = tx.objectStore('answers');
  const factStatsStore = tx.objectStore('factStats');
  const levelHistoryStore = tx.objectStore('levelHistory');

  const now = Date.now();
  const rawProfile = await profileStore.get('default');
  const currentProfile = normalizeUserProfile(rawProfile, createDefaultProfile(now));

  // Idempotência: impede gravação duplicada e promoção duplicada para a mesma rodada
  const alreadyStoredRaw = await roundsStore.get(summary.id);
  const alreadyStoredRound = alreadyStoredRaw
    ? normalizeRoundSummary(alreadyStoredRaw)
    : null;
  if (alreadyStoredRound) {
    await tx.done;
    clearActiveRoundMarker();
    return {
      summary: alreadyStoredRound,
      profile: currentProfile,
      progression: {
        qualified: alreadyStoredRound.qualifiedForPromotion,
        promotedToLevel: alreadyStoredRound.promotedToLevel,
        masteredLevel4Now: alreadyStoredRound.masteredLevel4InRound,
        nextState: currentProfile.levelProgress,
      },
      brokenRecords: alreadyStoredRound.brokenRecords,
      newlyUnlockedAchievements: alreadyStoredRound.newlyUnlockedAchievements,
      wasDuplicate: true,
    };
  }

  const rawExistingRounds = await roundsStore.index('by_moduleId').getAll(moduleId);
  const existingRounds = rawExistingRounds
    .map((item) => normalizeRoundSummary(item))
    .filter((item): item is RoundSummary => item !== null);
  const existingFactStats = await factStatsStore.index('by_moduleId').getAll(moduleId);

  const factStatMap = new Map<string, FactStatRecord>();
  for (const rawStat of existingFactStats) {
    const normalized = normalizeFactStat(rawStat);
    factStatMap.set(normalized.id, normalized);
  }

  const touchedStatIds = new Set<string>();
  for (const answer of answers) {
    const statId = `${moduleId}:${answer.factKey}`;
    const existing = factStatMap.get(statId);
    const prevRecent = existing?.recentResults ?? [];
    const nextRecent = [
      ...prevRecent,
      {
        outcome: answer.outcome,
        responseTimeMs: answer.responseTimeMs,
        timeLimitMs: answer.timeLimitMs,
        answeredAt: answer.answeredAt,
      },
    ].slice(-RECENT_ATTEMPT_WINDOW);

    const metrics = computeDifficultyMetrics(nextRecent);
    const nextAttempts = (existing?.attempts ?? 0) + 1;
    const nextTotalResponseTimeMs =
      (existing?.totalResponseTimeMs ?? 0) + answer.responseTimeMs;
    const nextAvgResponseMs = Math.round(nextTotalResponseTimeMs / nextAttempts);

    const updatedStat: FactStatRecord = {
      id: statId,
      moduleId,
      factKey: answer.factKey,
      categoryKey: answer.categoryKey,
      prompt: existing?.prompt ?? answer.prompt,
      attempts: nextAttempts,
      correctCount: (existing?.correctCount ?? 0) + (answer.outcome === 'correct' ? 1 : 0),
      wrongCount: (existing?.wrongCount ?? 0) + (answer.outcome === 'wrong' ? 1 : 0),
      timeoutCount: (existing?.timeoutCount ?? 0) + (answer.outcome === 'timeout' ? 1 : 0),
      totalResponseTimeMs: nextTotalResponseTimeMs,
      avgResponseMs: nextAvgResponseMs,
      recentResults: nextRecent,
      avgRecentResponseMs: metrics.avgRecentResponseMs,
      lastOutcome: answer.outcome,
      lastResponseTimeMs: answer.responseTimeMs,
      difficultyFrequency: metrics.difficultyFrequency,
      difficultyScore: metrics.difficultyScore,
      masteryStatus: metrics.masteryStatus,
      lastSeenRoundNumber: summary.roundNumber,
      updatedAt: now,
    };

    factStatMap.set(statId, updatedStat);
    touchedStatIds.add(statId);
  }

  const progression = evaluateLevelProgression(currentProfile.levelProgress, summary);
  if (progression.promotedToLevel !== null) {
    const levelEntry: LevelHistoryEntry = {
      id: `${summary.id}:level:${progression.promotedToLevel}`,
      moduleId,
      fromLevel: currentProfile.levelProgress.currentLevel,
      toLevel: progression.promotedToLevel,
      achievedAt: now,
      triggerRoundId: summary.id,
    };
    await levelHistoryStore.put(levelEntry);
  }

  const recordUpdate = updatePersonalRecords(currentProfile.records, summary);

  const tentativeSummary: RoundSummary = {
    ...summary,
    qualifiedForPromotion: progression.qualified,
    promotedToLevel: progression.promotedToLevel,
    masteredLevel4InRound: progression.masteredLevel4Now,
    brokenRecords: recordUpdate.brokenRecords,
  };

  const tentativeProfile: UserProfile = {
    ...currentProfile,
    levelProgress: progression.nextState,
    records: recordUpdate.nextRecords,
    totals: {
      completedRounds: currentProfile.totals.completedRounds + 1,
      totalQuestions: currentProfile.totals.totalQuestions + summary.totalQuestions,
      totalCorrect: currentProfile.totals.totalCorrect + summary.correctCount,
      totalCorrectWithinTime:
        currentProfile.totals.totalCorrectWithinTime + summary.correctWithinTimeCount,
    },
    updatedAt: now,
  };

  const allStatsArray = Array.from(factStatMap.values());
  const achievementEval = evaluateAchievements(
    tentativeProfile,
    [...existingRounds, tentativeSummary],
    allStatsArray,
  );

  const finalSummary: RoundSummary = {
    ...tentativeSummary,
    newlyUnlockedAchievements: achievementEval.newlyUnlockedIds,
  };

  const finalProfile: UserProfile = {
    ...tentativeProfile,
    unlockedAchievementIds: achievementEval.allUnlockedIds,
  };

  await roundsStore.put(finalSummary);
  for (const answer of answers) {
    await answersStore.put(answer);
  }
  for (const statId of touchedStatIds) {
    const stat = factStatMap.get(statId);
    if (stat) {
      await factStatsStore.put(stat);
    }
  }
  await profileStore.put(finalProfile);

  await tx.done;

  writeLocalLevelProgress(finalProfile.levelProgress);
  clearActiveRoundMarker();

  return {
    summary: finalSummary,
    profile: finalProfile,
    progression,
    brokenRecords: recordUpdate.brokenRecords,
    newlyUnlockedAchievements: achievementEval.newlyUnlockedIds,
    wasDuplicate: false,
  };
}

export async function getRounds(
  moduleId: MathModuleId,
  limit?: number,
): Promise<RoundSummary[]> {
  const db = await getDatabase();
  const all = await db.getAllFromIndex('rounds', 'by_moduleId', moduleId);
  const normalized = all
    .map((round) => normalizeRoundSummary(round))
    .filter((round): round is RoundSummary => round !== null);
  const sorted = normalized.sort((a, b) => b.completedAt - a.completedAt);
  return typeof limit === 'number' ? sorted.slice(0, limit) : sorted;
}

export async function getFactStats(moduleId: MathModuleId): Promise<FactStatRecord[]> {
  const db = await getDatabase();
  const raw = await db.getAllFromIndex('factStats', 'by_moduleId', moduleId);
  return raw.map((item) => normalizeFactStat(item));
}

export async function getFactStatsMap(
  moduleId: MathModuleId,
): Promise<Record<string, FactStatRecord>> {
  const list = await getFactStats(moduleId);
  const map: Record<string, FactStatRecord> = {};
  for (const item of list) {
    map[item.factKey] = item;
  }
  return map;
}

export async function getLevelHistory(moduleId: MathModuleId): Promise<LevelHistoryEntry[]> {
  const db = await getDatabase();
  const all = await db.getAllFromIndex('levelHistory', 'by_achievedAt');
  return all
    .filter((entry) => entry.moduleId === moduleId)
    .sort((a, b) => b.achievedAt - a.achievedAt);
}

export async function resetProgress(): Promise<UserProfile> {
  const db = await getDatabase();
  const tx = db.transaction(
    ['profile', 'rounds', 'answers', 'factStats', 'levelHistory'],
    'readwrite',
  );
  await tx.objectStore('rounds').clear();
  await tx.objectStore('answers').clear();
  await tx.objectStore('factStats').clear();
  await tx.objectStore('levelHistory').clear();
  const existingProfile = await tx.objectStore('profile').get('default');
  clearLocalProgress();
  const freshProfile: UserProfile = {
    ...createDefaultProfile(),
    settings: existingProfile?.settings ?? {
      soundEnabled: true,
      reducedMotion: false,
    },
  };
  await tx.objectStore('profile').put(freshProfile);
  await tx.done;
  writeLocalSettings(freshProfile.settings);
  writeLocalLevelProgress(freshProfile.levelProgress);
  return freshProfile;
}
