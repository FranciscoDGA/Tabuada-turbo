import { afterEach, describe, expect, it } from 'vitest';
import { createSeededRng } from '../../src/core/rng';
import { calculateRoundSummary } from '../../src/core/scoring';
import { DB_NAME, closeDatabaseForTests, getDatabase } from '../../src/core/storage/db';
import {
  consumeInterruptedRoundMarker,
  getInterruptionDiagnostics,
  peekActiveRoundMarker,
  readLocalLevelProgress,
  readLocalModalityLevels,
  readLocalSettings,
  recordInterruptionDiagnostic,
} from '../../src/core/storage/localPrefs';
import {
  getFactStats,
  getProfile,
  getRounds,
  saveCompletedRound,
} from '../../src/core/storage/repository';
import type {
  AnswerRecord,
  FactStatRecord,
  LevelNumber,
  RoundSummary,
  UserProfile,
} from '../../src/core/types';
import { multiplicationModule } from '../../src/modules/multiplication';

function buildValidAnswers(params: {
  roundId: string;
  seed: number;
  correctCount: number;
  level: LevelNumber;
}): AnswerRecord[] {
  const qs = multiplicationModule.generateQuestions({
    count: 30,
    factStats: {},
    rng: createSeededRng(params.seed),
  });
  return qs.map((q, idx) => {
    const ok = idx < params.correctCount;
    const wrong = q.options.find((o) => o !== q.correctAnswer) ?? q.correctAnswer + 1;
    return {
      id: `${params.roundId}:a:${idx}`,
      roundId: params.roundId,
      moduleId: 'multiplication',
      modality: 'normal',
      level: params.level,
      questionIndex: idx,
      questionId: q.id,
      prompt: q.prompt,
      factKey: q.factKey,
      categoryKey: q.categoryKey,
      options: q.options,
      correctAnswer: q.correctAnswer,
      selectedAnswer: ok ? q.correctAnswer : wrong,
      outcome: ok ? 'correct' : 'wrong',
      withinTimeLimit: true,
      responseTimeMs: 2100 + idx * 20,
      timeLimitMs: 10_000,
      answeredAt: 1000 + idx * 1000,
    };
  });
}

describe('Compatibilidade Legada, Segurança e Integridade de Persistência', () => {
  afterEach(async () => {
    localStorage.clear();
    await closeDatabaseForTests();
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  });

  it('lê registros antigos do IndexedDB com segurança, sem inventar modalidade ou métricas ausentes', async () => {
    const db = await getDatabase();

    const legacyProfile = {
      id: 'default',
      schemaVersion: 1,
      levelProgress: {
        currentLevel: 2,
        consecutiveQualifyingRounds: 1,
      },
      records: {
        bestCorrect: 28,
        bestCorrectWithinTime: 26,
        bestStreak: 14,
        bestAvgResponseMs: 3100,
      },
      totals: {
        completedRounds: 1,
        totalQuestions: 30,
        totalCorrect: 27,
        totalCorrectWithinTime: 25,
      },
      unlockedAchievementIds: ['first_round', 123],
      settings: {
        soundEnabled: false,
      },
      createdAt: 1000,
      updatedAt: 2000,
    };

    const legacyRound = {
      id: 'legacy-round-1',
      moduleId: 'multiplication',
      roundNumber: 1,
      level: 1,
      timeLimitMs: 10_000,
      totalQuestions: 30,
      correctCount: 27,
      wrongCount: 2,
      timeoutCount: 1,
      correctWithinTimeCount: 25,
      avgResponseMs: 3200,
      avgEffectiveResponseMs: 3400,
      maxStreak: 12,
      qualifiedForPromotion: true,
      promotedToLevel: null,
      masteredLevel4InRound: false,
      brokenRecords: [],
      newlyUnlockedAchievements: [],
      startedAt: 1000,
      completedAt: 90_000,
    };

    const legacyStat = {
      id: 'multiplication:7x8',
      moduleId: 'multiplication',
      factKey: '7x8',
      categoryKey: 'table_7',
      prompt: '7 × 8',
      attempts: 5,
      correctCount: 2,
      wrongCount: 2,
      timeoutCount: 1,
      recentResults: [],
      avgRecentResponseMs: 0,
      difficultyScore: 0.65,
      lastSeenRoundNumber: 1,
      updatedAt: 2000,
    };

    await db.put('profile', legacyProfile as unknown as UserProfile);
    await db.put('rounds', legacyRound as unknown as RoundSummary);
    await db.put('factStats', legacyStat as unknown as FactStatRecord);

    const loadedProfile = await getProfile();
    expect(loadedProfile.levelProgress.currentLevel).toBe(2);
    expect(loadedProfile.levelProgress.level4Mastered).toBe(false);
    expect(loadedProfile.settings.soundEnabled).toBe(false);
    expect(loadedProfile.unlockedAchievementIds).toEqual(['first_round']);
    expect(loadedProfile.modalityProgress.normal.totals.completedRounds).toBe(0);

    const loadedRounds = await getRounds('multiplication');
    expect(loadedRounds).toHaveLength(1);
    expect(loadedRounds[0].modality).toBeNull();
    expect(loadedRounds[0].bestResponseMs).toBeNull();
    expect(loadedRounds[0].accuracyPercent).toBe(90);

    const loadedStats = await getFactStats('multiplication');
    expect(loadedStats).toHaveLength(1);
    expect(loadedStats[0].modality).toBeNull();
    expect(loadedStats[0].masteryStatus).toBe('needs_reinforcement');
    expect(loadedStats[0].lastOutcome).toBeNull();
    expect(loadedStats[0].lastResponseTimeMs).toBeNull();
  });

  it('trata dados inválidos ou corrompidos no localStorage sem lançar exceções', () => {
    localStorage.setItem('tabuada_turbo_settings_v1', '{invalid-json');
    localStorage.setItem(
      'tabuada_turbo_level_v1',
      JSON.stringify({ currentLevel: 99, consecutiveQualifyingRounds: -3, level4Mastered: 'nao' }),
    );
    localStorage.setItem('tabuada_turbo_modality_levels_v1', '{broken');
    localStorage.setItem(
      'tabuada_turbo_active_round_marker_v1',
      JSON.stringify({ roundId: 'x', moduleId: 'desconhecido', level: 1, questionIndex: 0, startedAt: 1 }),
    );
    localStorage.setItem(
      'tabuada_turbo_interruption_diag_v1',
      JSON.stringify([{ id: 'bad', reason: 'malicious', timestamp: 'nope' }]),
    );

    expect(readLocalSettings()).toBeNull();
    expect(readLocalLevelProgress()).toBeNull();
    expect(readLocalModalityLevels()).toBeNull();
    expect(peekActiveRoundMarker()).toBeNull();
    expect(consumeInterruptedRoundMarker()).toBeNull();
    expect(getInterruptionDiagnostics()).toEqual([]);
  });

  it('valida respostas antes de persistir no IndexedDB rejeitando valores inválidos', async () => {
    const answers = buildValidAnswers({
      roundId: 'invalid-timing-round',
      seed: 12,
      correctCount: 30,
      level: 1,
    });
    const summary = calculateRoundSummary({
      id: 'invalid-timing-round',
      moduleId: 'multiplication',
      modality: 'normal',
      roundNumber: 1,
      level: 1,
      timeLimitMs: 10_000,
      answers,
      startedAt: 1000,
      completedAt: 80_000,
    });

    const corruptedAnswers = answers.map((item, idx) =>
      idx === 4 ? { ...item, responseTimeMs: -50 } : item,
    );

    await expect(
      saveCompletedRound({
        moduleId: 'multiplication',
        modality: 'normal',
        summary,
        answers: corruptedAnswers,
      }),
    ).rejects.toThrow(/Tempo de resposta inválido/i);

    expect(await getRounds('multiplication')).toHaveLength(0);
  });

  it('garante que rodada interrompida não altera sequência nem impede promoção na rodada válida seguinte', async () => {
    const answers1 = buildValidAnswers({
      roundId: 'valid-1',
      seed: 1,
      correctCount: 30,
      level: 1,
    });
    const summary1 = calculateRoundSummary({
      id: 'valid-1',
      moduleId: 'multiplication',
      modality: 'normal',
      roundNumber: 1,
      level: 1,
      timeLimitMs: 10_000,
      answers: answers1,
      startedAt: 1000,
      completedAt: 90_000,
    });

    const save1 = await saveCompletedRound({
      moduleId: 'multiplication',
      modality: 'normal',
      summary: summary1,
      answers: answers1,
    });
    expect(save1.profile.levelProgress.consecutiveQualifyingRounds).toBe(1);

    // Interrupção registrada apenas como diagnóstico, sem gravar rodada
    recordInterruptionDiagnostic({
      reason: 'background_resume',
      moduleId: 'multiplication',
      modality: 'normal',
      level: 1,
      questionIndex: 8,
    });
    expect(await getRounds('multiplication')).toHaveLength(1);

    const answers2 = buildValidAnswers({
      roundId: 'valid-2',
      seed: 2,
      correctCount: 30,
      level: 1,
    });
    const summary2 = calculateRoundSummary({
      id: 'valid-2',
      moduleId: 'multiplication',
      modality: 'normal',
      roundNumber: 2,
      level: 1,
      timeLimitMs: 10_000,
      answers: answers2,
      startedAt: 100_000,
      completedAt: 190_000,
    });

    const save2 = await saveCompletedRound({
      moduleId: 'multiplication',
      modality: 'normal',
      summary: summary2,
      answers: answers2,
    });
    expect(save2.progression.promotedToLevel).toBe(2);
    expect(save2.profile.levelProgress.currentLevel).toBe(2);
    expect(save2.profile.levelProgress.consecutiveQualifyingRounds).toBe(0);
  });
});
