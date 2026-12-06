import { evaluateModalityAchievements } from '../achievements';
import {
  RECENT_ATTEMPT_WINDOW,
  computeDifficultyMetrics,
  normalizeFactStat,
} from '../adaptiveIntelligence';
import { evaluateLevelProgression, type ProgressionEvaluationResult } from '../levels';
import { isValidModality } from '../modalities';
import { createEmptyRecords, updatePersonalRecords } from '../scoring';
import type {
  AnswerRecord,
  FactCoachMemoryRecord,
  FactStatRecord,
  LevelHistoryEntry,
  MathModuleId,
  ModalityProgressData,
  ReinforcementSessionRecord,
  RoundSummary,
  TrainingModality,
  UserProfile,
  UserSettings,
} from '../types';
import { getDatabase } from './db';
import {
  clearActiveRoundMarker,
  clearLocalProgress,
  readLocalLevelProgress,
  readLocalModalityLevels,
  readLocalSelectedModality,
  readLocalSettings,
  writeLocalLevelProgress,
  writeLocalModalityLevels,
  writeLocalSelectedModality,
  writeLocalSettings,
} from './localPrefs';
import {
  createEmptyModalityProgress,
  isValidInterventionLevel,
  normalizeFactCoachMemory,
  normalizeReinforcementSession,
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
  const savedModality = readLocalSelectedModality() ?? 'normal';
  const savedModalityLevels = readLocalModalityLevels();

  const normalProgress = createEmptyModalityProgress(savedModalityLevels?.normal ?? savedLevel ?? undefined);
  const intermediateProgress = createEmptyModalityProgress(savedModalityLevels?.intermediate);
  const hardProgress = createEmptyModalityProgress(savedModalityLevels?.hard);

  const modalityProgress: Record<TrainingModality, ModalityProgressData> = {
    normal: normalProgress,
    intermediate: intermediateProgress,
    hard: hardProgress,
  };
  const activeProgress = modalityProgress[savedModality];

  return {
    id: 'default',
    schemaVersion: 4,
    selectedModality: savedModality,
    modalityProgress,
    levelProgress: { ...activeProgress.levelProgress },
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

function syncProfileLocalCache(profile: UserProfile): void {
  writeLocalSettings(profile.settings);
  writeLocalSelectedModality(profile.selectedModality);
  if (profile.schemaVersion >= 2) {
    writeLocalModalityLevels({
      normal: profile.modalityProgress.normal.levelProgress,
      intermediate: profile.modalityProgress.intermediate.levelProgress,
      hard: profile.modalityProgress.hard.levelProgress,
    });
    writeLocalLevelProgress(profile.modalityProgress[profile.selectedModality].levelProgress);
  } else {
    writeLocalLevelProgress(profile.levelProgress);
  }
}

export async function getProfile(): Promise<UserProfile> {
  const db = await getDatabase();
  const fallback = createDefaultProfile();
  const existing = await db.get('profile', 'default');
  if (existing) {
    const normalized = normalizeUserProfile(existing, fallback);
    syncProfileLocalCache(normalized);
    return normalized;
  }
  await db.put('profile', fallback);
  syncProfileLocalCache(fallback);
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

export async function updateSelectedModality(
  modality: TrainingModality,
): Promise<UserProfile> {
  const db = await getDatabase();
  const tx = db.transaction('profile', 'readwrite');
  const store = tx.objectStore('profile');
  const fallback = createDefaultProfile();
  const current = normalizeUserProfile(await store.get('default'), fallback);
  const selectedData = current.modalityProgress[modality];

  const updated: UserProfile = {
    ...current,
    selectedModality: modality,
    ...(current.schemaVersion >= 2
      ? {
          levelProgress: selectedData.levelProgress,
          records: selectedData.records,
          totals: selectedData.totals,
          unlockedAchievementIds: selectedData.unlockedAchievementIds,
        }
      : {}),
    updatedAt: Date.now(),
  };

  await store.put(updated);
  await tx.done;
  syncProfileLocalCache(updated);
  return updated;
}

export interface SaveCompletedRoundInput {
  moduleId: MathModuleId;
  modality?: TrainingModality;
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
  const modality: TrainingModality =
    input.modality ?? (isValidModality(summary.modality) ? summary.modality : 'normal');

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
    const storedModality = alreadyStoredRound.modality;
    const modLevelState = storedModality
      ? currentProfile.modalityProgress[storedModality].levelProgress
      : currentProfile.levelProgress;
    return {
      summary: alreadyStoredRound,
      profile: currentProfile,
      progression: {
        qualified: alreadyStoredRound.qualifiedForPromotion,
        promotedToLevel: alreadyStoredRound.promotedToLevel,
        masteredLevel4Now: alreadyStoredRound.masteredLevel4InRound,
        nextState: modLevelState,
      },
      brokenRecords: alreadyStoredRound.brokenRecords,
      newlyUnlockedAchievements: alreadyStoredRound.newlyUnlockedAchievements,
      wasDuplicate: true,
    };
  }

  const rawExistingRounds = await roundsStore.index('by_moduleId').getAll(moduleId);
  const existingRoundsForModality = rawExistingRounds
    .map((item) => normalizeRoundSummary(item))
    .filter((item): item is RoundSummary => item !== null && item.modality === modality);

  const rawExistingStats = await factStatsStore.index('by_moduleId').getAll(moduleId);
  const factStatMap = new Map<string, FactStatRecord>();
  for (const rawStat of rawExistingStats) {
    const normalized = normalizeFactStat(rawStat);
    if (normalized.modality === modality) {
      factStatMap.set(normalized.id, normalized);
    }
  }

  const touchedStatIds = new Set<string>();
  const taggedAnswers: AnswerRecord[] = [];
  for (const answer of answers) {
    const taggedAnswer: AnswerRecord = {
      ...answer,
      modality,
    };
    taggedAnswers.push(taggedAnswer);

    const statId = `${moduleId}:${modality}:${answer.factKey}`;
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
      modality,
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

  const currentModalityData = currentProfile.modalityProgress[modality];
  const progression = evaluateLevelProgression(currentModalityData.levelProgress, summary);
  if (progression.promotedToLevel !== null) {
    const levelEntry: LevelHistoryEntry = {
      id: `${summary.id}:level:${progression.promotedToLevel}`,
      moduleId,
      modality,
      fromLevel: currentModalityData.levelProgress.currentLevel,
      toLevel: progression.promotedToLevel,
      achievedAt: now,
      triggerRoundId: summary.id,
    };
    await levelHistoryStore.put(levelEntry);
  }

  const summaryWithModality: RoundSummary = {
    ...summary,
    modality,
  };
  const recordUpdate = updatePersonalRecords(currentModalityData.records, summaryWithModality);

  const tentativeSummary: RoundSummary = {
    ...summaryWithModality,
    qualifiedForPromotion: progression.qualified,
    promotedToLevel: progression.promotedToLevel,
    masteredLevel4InRound: progression.masteredLevel4Now,
    brokenRecords: recordUpdate.brokenRecords,
  };

  const tentativeModalityData: ModalityProgressData = {
    levelProgress: progression.nextState,
    records: recordUpdate.nextRecords,
    totals: {
      completedRounds: currentModalityData.totals.completedRounds + 1,
      totalQuestions: currentModalityData.totals.totalQuestions + summary.totalQuestions,
      totalCorrect: currentModalityData.totals.totalCorrect + summary.correctCount,
      totalCorrectWithinTime:
        currentModalityData.totals.totalCorrectWithinTime + summary.correctWithinTimeCount,
    },
    unlockedAchievementIds: currentModalityData.unlockedAchievementIds,
  };

  const modalityStatsArray = Array.from(factStatMap.values());
  const achievementEval = evaluateModalityAchievements(
    tentativeModalityData,
    [...existingRoundsForModality, tentativeSummary],
    modalityStatsArray,
  );

  const finalSummary: RoundSummary = {
    ...tentativeSummary,
    newlyUnlockedAchievements: achievementEval.newlyUnlockedIds,
  };

  const finalModalityData: ModalityProgressData = {
    ...tentativeModalityData,
    unlockedAchievementIds: achievementEval.allUnlockedIds,
  };

  const nextModalityProgress: Record<TrainingModality, ModalityProgressData> = {
    ...currentProfile.modalityProgress,
    [modality]: finalModalityData,
  };

  const isSelectedModality = currentProfile.selectedModality === modality;
  const activeModalityData = nextModalityProgress[currentProfile.selectedModality];

  const finalProfile: UserProfile = {
    ...currentProfile,
    schemaVersion: 4,
    modalityProgress: nextModalityProgress,
    ...(currentProfile.legacyPreserved
      ? { legacyPreserved: currentProfile.legacyPreserved }
      : {}),
    levelProgress: isSelectedModality
      ? finalModalityData.levelProgress
      : activeModalityData.levelProgress,
    records: isSelectedModality ? finalModalityData.records : activeModalityData.records,
    totals: isSelectedModality ? finalModalityData.totals : activeModalityData.totals,
    unlockedAchievementIds: isSelectedModality
      ? finalModalityData.unlockedAchievementIds
      : activeModalityData.unlockedAchievementIds,
    updatedAt: now,
  };

  await roundsStore.put(finalSummary);
  for (const answer of taggedAnswers) {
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

  syncProfileLocalCache(finalProfile);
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

export type ModalityQueryFilter = TrainingModality | 'legacy' | 'all';

export interface GetRoundsOptions {
  modality?: ModalityQueryFilter;
  limit?: number;
}

export async function getRounds(
  moduleId: MathModuleId,
  options?: number | GetRoundsOptions,
): Promise<RoundSummary[]> {
  const db = await getDatabase();
  const all = await db.getAllFromIndex('rounds', 'by_moduleId', moduleId);
  const modalityFilter =
    typeof options === 'object' && options !== null ? (options.modality ?? 'all') : 'all';
  const limit = typeof options === 'number' ? options : options?.limit;

  const normalized = all
    .map((round) => normalizeRoundSummary(round))
    .filter((round): round is RoundSummary => {
      if (round === null) return false;
      if (modalityFilter === 'all') return true;
      if (modalityFilter === 'legacy') return round.modality === null;
      return round.modality === modalityFilter;
    });
  const sorted = normalized.sort((a, b) => b.completedAt - a.completedAt);
  return typeof limit === 'number' ? sorted.slice(0, limit) : sorted;
}

export async function getFactStats(
  moduleId: MathModuleId,
  modalityFilter: ModalityQueryFilter = 'all',
): Promise<FactStatRecord[]> {
  const db = await getDatabase();
  const raw = await db.getAllFromIndex('factStats', 'by_moduleId', moduleId);
  const normalized = raw.map((item) => normalizeFactStat(item));
  if (modalityFilter === 'all') {
    return normalized;
  }
  if (modalityFilter === 'legacy') {
    return normalized.filter((item) => !isValidModality(item.modality));
  }
  return normalized.filter((item) => item.modality === modalityFilter);
}

export async function getFactStatsMap(
  moduleId: MathModuleId,
  modality?: TrainingModality,
): Promise<Record<string, FactStatRecord>> {
  const list = await getFactStats(moduleId, modality ?? 'all');
  const map: Record<string, FactStatRecord> = {};
  for (const item of list) {
    map[item.factKey] = item;
  }
  return map;
}

export async function getLevelHistory(
  moduleId: MathModuleId,
  modalityFilter: ModalityQueryFilter = 'all',
): Promise<LevelHistoryEntry[]> {
  const db = await getDatabase();
  const all = await db.getAllFromIndex('levelHistory', 'by_achievedAt');
  return all
    .filter((entry) => {
      if (entry.moduleId !== moduleId) return false;
      if (modalityFilter === 'all') return true;
      if (modalityFilter === 'legacy') return !isValidModality(entry.modality);
      return entry.modality === modalityFilter;
    })
    .sort((a, b) => b.achievedAt - a.achievedAt);
}

function formatLocalSessionDay(timestampMs: number): string {
  const date = new Date(timestampMs);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function saveReinforcementSession(
  record: ReinforcementSessionRecord,
): Promise<ReinforcementSessionRecord> {
  if (!record.id || record.targetFactKeys.length === 0) {
    throw new Error('Sessão de reforço inválida para gravação.');
  }
  const db = await getDatabase();
  const tx = db.transaction(['reinforcementSessions', 'coachMemory'], 'readwrite');
  const store = tx.objectStore('reinforcementSessions');
  const coachStore = tx.objectStore('coachMemory');

  const existing = await store.get(record.id);
  const existingNormalized = existing ? normalizeReinforcementSession(existing) : null;
  if (existingNormalized) {
    await tx.done;
    return existingNormalized;
  }

  const normalizedToSave: ReinforcementSessionRecord = {
    ...record,
    targetFactKeys: [...record.targetFactKeys],
    verifiedFactKeys: [...record.verifiedFactKeys],
    stillNeedsAttentionFactKeys: [...record.stillNeedsAttentionFactKeys],
    ...(record.strategiesUsed ? { strategiesUsed: [...record.strategiesUsed] } : {}),
  };

  await store.put(normalizedToSave);

  const interventionLevel = isValidInterventionLevel(record.interventionLevel)
    ? record.interventionLevel
    : 1;
  const sessionDay = formatLocalSessionDay(record.completedAt || Date.now());
  const verifiedSet = new Set(record.verifiedFactKeys);
  const strategies = record.strategiesUsed ?? [];

  for (const factKey of record.targetFactKeys) {
    const memoryId = `${record.moduleId}:${record.modality}:${factKey}`;
    const rawMemory = await coachStore.get(memoryId);
    const prev = rawMemory ? normalizeFactCoachMemory(rawMemory) : null;
    const passedThisTime = verifiedSet.has(factKey);

    const strategySet = new Set(prev?.strategiesTried ?? []);
    for (const strat of strategies) {
      strategySet.add(strat);
    }

    const daySet = new Set(prev?.distinctSessionDays ?? []);
    daySet.add(sessionDay);
    const nextDays = Array.from(daySet).slice(-14);

    const nextMemory: FactCoachMemoryRecord = {
      id: memoryId,
      moduleId: record.moduleId,
      modality: record.modality,
      factKey,
      interventionsCount: (prev?.interventionsCount ?? 0) + 1,
      level1Count: (prev?.level1Count ?? 0) + (interventionLevel === 1 ? 1 : 0),
      level2Count: (prev?.level2Count ?? 0) + (interventionLevel === 2 ? 1 : 0),
      level3Count: (prev?.level3Count ?? 0) + (interventionLevel === 3 ? 1 : 0),
      strategiesTried: Array.from(strategySet),
      verificationAttempts: (prev?.verificationAttempts ?? 0) + 1,
      verificationPasses: (prev?.verificationPasses ?? 0) + (passedThisTime ? 1 : 0),
      consecutiveVerificationPasses: passedThisTime
        ? (prev?.consecutiveVerificationPasses ?? 0) + 1
        : 0,
      lastInterventionLevel: interventionLevel,
      lastVerificationPassed: passedThisTime,
      lastPrerequisiteCheck:
        record.prerequisiteCheck !== undefined
          ? record.prerequisiteCheck
          : (prev?.lastPrerequisiteCheck ?? null),
      distinctSessionDays: nextDays,
      updatedAt: record.completedAt || Date.now(),
    };

    await coachStore.put(nextMemory);
  }

  await tx.done;
  return normalizedToSave;
}

export async function getCoachMemory(
  moduleId: MathModuleId,
  modalityFilter: ModalityQueryFilter = 'all',
): Promise<FactCoachMemoryRecord[]> {
  const db = await getDatabase();
  const raw = await db.getAllFromIndex('coachMemory', 'by_moduleId', moduleId);
  const normalized = raw
    .map((item) => normalizeFactCoachMemory(item))
    .filter((item): item is FactCoachMemoryRecord => item !== null);

  if (modalityFilter === 'all') {
    return normalized;
  }
  if (modalityFilter === 'legacy') {
    return [];
  }
  return normalized.filter((item) => item.modality === modalityFilter);
}

export async function getReinforcementSessions(
  moduleId: MathModuleId,
  modalityFilter: ModalityQueryFilter = 'all',
): Promise<ReinforcementSessionRecord[]> {
  const db = await getDatabase();
  const all = await db.getAllFromIndex('reinforcementSessions', 'by_completedAt');
  return all
    .map((item) => normalizeReinforcementSession(item))
    .filter((entry): entry is ReinforcementSessionRecord => {
      if (!entry || entry.moduleId !== moduleId) {
        return false;
      }
      if (modalityFilter === 'all') {
        return true;
      }
      if (modalityFilter === 'legacy') {
        return false;
      }
      return entry.modality === modalityFilter;
    })
    .sort((a, b) => b.completedAt - a.completedAt);
}

export async function resetProgress(): Promise<UserProfile> {
  const db = await getDatabase();
  const tx = db.transaction(
    [
      'profile',
      'rounds',
      'answers',
      'factStats',
      'levelHistory',
      'reinforcementSessions',
      'coachMemory',
    ],
    'readwrite',
  );
  await tx.objectStore('rounds').clear();
  await tx.objectStore('answers').clear();
  await tx.objectStore('factStats').clear();
  await tx.objectStore('levelHistory').clear();
  await tx.objectStore('reinforcementSessions').clear();
  await tx.objectStore('coachMemory').clear();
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
  syncProfileLocalCache(freshProfile);
  return freshProfile;
}
