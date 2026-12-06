import { afterEach, describe, expect, it } from 'vitest';
import { createSeededRng } from '../../src/core/rng';
import { calculateRoundSummary } from '../../src/core/scoring';
import { DB_NAME, closeDatabaseForTests } from '../../src/core/storage/db';
import {
  readLocalLevelProgress,
  readLocalModalityLevels,
  readLocalSelectedModality,
  readLocalSettings,
} from '../../src/core/storage/localPrefs';
import {
  getFactStats,
  getFactStatsMap,
  getLevelHistory,
  getProfile,
  getRounds,
  resetProgress,
  saveCompletedRound,
  updateSelectedModality,
  updateSettings,
} from '../../src/core/storage/repository';
import type { AnswerRecord, LevelNumber, TrainingModality } from '../../src/core/types';
import { multiplicationModule } from '../../src/modules/multiplication';

function buildRoundAnswers(params: {
  roundId: string;
  seed: number;
  correctCount: number;
  level: LevelNumber;
  timeLimitMs: number;
  modality?: TrainingModality;
}): AnswerRecord[] {
  const modality = params.modality ?? 'normal';
  const questions = multiplicationModule.generateQuestions({
    count: 30,
    factStats: {},
    modality,
    rng: createSeededRng(params.seed),
  });

  return questions.map((q, idx) => {
    const isCorrect = idx < params.correctCount;
    const wrongOption = q.options.find((opt) => opt !== q.correctAnswer) ?? q.correctAnswer + 1;
    return {
      id: `${params.roundId}:a:${idx}`,
      roundId: params.roundId,
      moduleId: 'multiplication',
      modality,
      level: params.level,
      questionIndex: idx,
      questionId: q.id,
      prompt: q.prompt,
      factKey: q.factKey,
      categoryKey: q.categoryKey,
      options: q.options,
      correctAnswer: q.correctAnswer,
      selectedAnswer: isCorrect ? q.correctAnswer : wrongOption,
      outcome: isCorrect ? 'correct' : 'wrong',
      withinTimeLimit: true,
      responseTimeMs: 2200 + idx * 30,
      timeLimitMs: params.timeLimitMs,
      answeredAt: Date.now() + idx * 1000,
    };
  });
}

describe('Repositório Local IndexedDB, localStorage e Modalidades Independentes', () => {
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

  it('cria perfil inicial e sincroniza configurações com localStorage', async () => {
    const initial = await getProfile();
    expect(initial.selectedModality).toBe('normal');
    expect(initial.levelProgress.currentLevel).toBe(1);
    expect(initial.totals.completedRounds).toBe(0);
    expect(initial.settings.soundEnabled).toBe(true);
    expect(readLocalSettings()?.soundEnabled).toBe(true);
    expect(readLocalLevelProgress()?.currentLevel).toBe(1);
    expect(readLocalSelectedModality()).toBe('normal');

    const updated = await updateSettings({ soundEnabled: false });
    expect(updated.settings.soundEnabled).toBe(false);
    expect(readLocalSettings()?.soundEnabled).toBe(false);

    const reloaded = await getProfile();
    expect(reloaded.settings.soundEnabled).toBe(false);
  });

  it('salva rodadas atomicamente, exige 30/30 no prazo para promover e é idempotente', async () => {
    await getProfile();

    // 29/30 não qualifica para promoção
    const nearMissAnswers = buildRoundAnswers({
      roundId: 'round-near-miss',
      seed: 9,
      correctCount: 29,
      level: 1,
      timeLimitMs: 10_000,
    });
    const nearMissSummary = calculateRoundSummary({
      id: 'round-near-miss',
      moduleId: 'multiplication',
      modality: 'normal',
      roundNumber: 1,
      level: 1,
      timeLimitMs: 10_000,
      answers: nearMissAnswers,
      startedAt: 500,
      completedAt: 40_000,
    });
    const savedNearMiss = await saveCompletedRound({
      moduleId: 'multiplication',
      modality: 'normal',
      summary: nearMissSummary,
      answers: nearMissAnswers,
    });
    expect(savedNearMiss.progression.qualified).toBe(false);
    expect(savedNearMiss.profile.modalityProgress.normal.levelProgress.consecutiveQualifyingRounds).toBe(0);

    // 1a rodada 30/30 no prazo -> 1/2
    const answers1 = buildRoundAnswers({
      roundId: 'round-1',
      seed: 10,
      correctCount: 30,
      level: 1,
      timeLimitMs: 10_000,
    });
    const summary1 = calculateRoundSummary({
      id: 'round-1',
      moduleId: 'multiplication',
      modality: 'normal',
      roundNumber: 2,
      level: 1,
      timeLimitMs: 10_000,
      answers: answers1,
      startedAt: 50_000,
      completedAt: 100_000,
    });

    const save1 = await saveCompletedRound({
      moduleId: 'multiplication',
      modality: 'normal',
      summary: summary1,
      answers: answers1,
    });

    expect(save1.wasDuplicate).toBe(false);
    expect(save1.progression.qualified).toBe(true);
    expect(save1.profile.levelProgress.currentLevel).toBe(1);
    expect(save1.profile.levelProgress.consecutiveQualifyingRounds).toBe(1);
    expect(save1.profile.unlockedAchievementIds).toContain('first_round');
    expect(save1.profile.unlockedAchievementIds).toContain('perfect_round');
    expect(save1.profile.unlockedAchievementIds).toContain('tables_explorer');
    expect(readLocalLevelProgress()?.consecutiveQualifyingRounds).toBe(1);

    // Tentativa duplicada da mesma rodada não pode regravar nem promover
    const duplicateSave = await saveCompletedRound({
      moduleId: 'multiplication',
      modality: 'normal',
      summary: summary1,
      answers: answers1,
    });
    expect(duplicateSave.wasDuplicate).toBe(true);
    expect(duplicateSave.profile.totals.completedRounds).toBe(2);
    expect(duplicateSave.profile.levelProgress.currentLevel).toBe(1);

    // 2a rodada 30/30 no prazo seguida -> promove para nível 2
    const answers2 = buildRoundAnswers({
      roundId: 'round-2',
      seed: 20,
      correctCount: 30,
      level: 1,
      timeLimitMs: 10_000,
    });
    const summary2 = calculateRoundSummary({
      id: 'round-2',
      moduleId: 'multiplication',
      modality: 'normal',
      roundNumber: 3,
      level: 1,
      timeLimitMs: 10_000,
      answers: answers2,
      startedAt: 200_000,
      completedAt: 300_000,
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
    expect(save2.profile.unlockedAchievementIds).toContain('consistent_promotion');
    expect(readLocalLevelProgress()?.currentLevel).toBe(2);

    const rounds = await getRounds('multiplication', { modality: 'normal' });
    const stats = await getFactStats('multiplication', 'normal');
    const history = await getLevelHistory('multiplication', 'normal');

    expect(rounds).toHaveLength(3);
    expect(stats.length).toBeGreaterThan(20);
    for (const stat of stats) {
      expect(stat.avgResponseMs).toBeGreaterThan(0);
      expect(['mastered', 'developing', 'needs_reinforcement']).toContain(stat.masteryStatus);
      expect(stat.lastOutcome).not.toBeNull();
    }
    expect(history).toHaveLength(1);
    expect(history[0].fromLevel).toBe(1);
    expect(history[0].toLevel).toBe(2);

    const reset = await resetProgress();
    expect(reset.totals.completedRounds).toBe(0);
    expect(reset.levelProgress.currentLevel).toBe(1);
    expect(readLocalLevelProgress()?.currentLevel).toBe(1);
    expect(await getRounds('multiplication')).toHaveLength(0);
  });

  it('isola completamente progressão, histórico, estatísticas e conquistas entre Normal, Intermediário e Difícil', async () => {
    await getProfile();

    // 2 rodadas 30/30 no modo Normal -> chega ao Nível 2 apenas no Normal
    for (let i = 1; i <= 2; i++) {
      const answers = buildRoundAnswers({
        roundId: `normal-${i}`,
        seed: 100 + i,
        correctCount: 30,
        level: 1,
        timeLimitMs: 10_000,
        modality: 'normal',
      });
      await saveCompletedRound({
        moduleId: 'multiplication',
        modality: 'normal',
        summary: calculateRoundSummary({
          id: `normal-${i}`,
          moduleId: 'multiplication',
          modality: 'normal',
          roundNumber: i,
          level: 1,
          timeLimitMs: 10_000,
          answers,
          startedAt: i * 10_000,
          completedAt: i * 10_000 + 30_000,
        }),
        answers,
      });
    }

    // Troca para Intermediário e completa 1 rodada 30/30 (fica Nível 1 com 1/2)
    await updateSelectedModality('intermediate');
    const interAnswers = buildRoundAnswers({
      roundId: 'inter-1',
      seed: 201,
      correctCount: 30,
      level: 1,
      timeLimitMs: 10_000,
      modality: 'intermediate',
    });
    await saveCompletedRound({
      moduleId: 'multiplication',
      modality: 'intermediate',
      summary: calculateRoundSummary({
        id: 'inter-1',
        moduleId: 'multiplication',
        modality: 'intermediate',
        roundNumber: 1,
        level: 1,
        timeLimitMs: 10_000,
        answers: interAnswers,
        startedAt: 90_000,
        completedAt: 120_000,
      }),
      answers: interAnswers,
    });

    // Troca para Difícil e completa 1 rodada com 26/30 (Nível 1, 0/2, sem perfect_round)
    await updateSelectedModality('hard');
    const hardAnswers = buildRoundAnswers({
      roundId: 'hard-1',
      seed: 301,
      correctCount: 26,
      level: 1,
      timeLimitMs: 10_000,
      modality: 'hard',
    });
    const finalRes = await saveCompletedRound({
      moduleId: 'multiplication',
      modality: 'hard',
      summary: calculateRoundSummary({
        id: 'hard-1',
        moduleId: 'multiplication',
        modality: 'hard',
        roundNumber: 1,
        level: 1,
        timeLimitMs: 10_000,
        answers: hardAnswers,
        startedAt: 150_000,
        completedAt: 190_000,
      }),
      answers: hardAnswers,
    });

    const profile = finalRes.profile;
    expect(profile.selectedModality).toBe('hard');

    // Progressão independente
    expect(profile.modalityProgress.normal.levelProgress.currentLevel).toBe(2);
    expect(profile.modalityProgress.normal.totals.completedRounds).toBe(2);
    expect(profile.modalityProgress.normal.unlockedAchievementIds).toContain('level_2');
    expect(profile.modalityProgress.normal.unlockedAchievementIds).toContain('perfect_round');

    expect(profile.modalityProgress.intermediate.levelProgress.currentLevel).toBe(1);
    expect(profile.modalityProgress.intermediate.levelProgress.consecutiveQualifyingRounds).toBe(1);
    expect(profile.modalityProgress.intermediate.totals.completedRounds).toBe(1);
    expect(profile.modalityProgress.intermediate.unlockedAchievementIds).toContain('perfect_round');
    expect(profile.modalityProgress.intermediate.unlockedAchievementIds).not.toContain('level_2');

    expect(profile.modalityProgress.hard.levelProgress.currentLevel).toBe(1);
    expect(profile.modalityProgress.hard.levelProgress.consecutiveQualifyingRounds).toBe(0);
    expect(profile.modalityProgress.hard.totals.completedRounds).toBe(1);
    expect(profile.modalityProgress.hard.records.bestCorrect).toBe(26);
    expect(profile.modalityProgress.hard.unlockedAchievementIds).toContain('first_round');
    expect(profile.modalityProgress.hard.unlockedAchievementIds).not.toContain('perfect_round');
    expect(profile.modalityProgress.hard.unlockedAchievementIds).not.toContain('level_2');

    // Histórico, níveis e estatísticas separados
    expect(await getRounds('multiplication', { modality: 'normal' })).toHaveLength(2);
    expect(await getRounds('multiplication', { modality: 'intermediate' })).toHaveLength(1);
    expect(await getRounds('multiplication', { modality: 'hard' })).toHaveLength(1);
    expect(await getLevelHistory('multiplication', 'normal')).toHaveLength(1);
    expect(await getLevelHistory('multiplication', 'intermediate')).toHaveLength(0);

    const normalStats = await getFactStatsMap('multiplication', 'normal');
    const hardStats = await getFactStatsMap('multiplication', 'hard');
    expect(Object.values(normalStats).every((s) => s.modality === 'normal')).toBe(true);
    expect(Object.values(hardStats).every((s) => s.modality === 'hard')).toBe(true);

    // Cache local de níveis por modalidade sincronizado
    const localLevels = readLocalModalityLevels();
    expect(localLevels?.normal?.currentLevel).toBe(2);
    expect(localLevels?.intermediate?.consecutiveQualifyingRounds).toBe(1);
    expect(localLevels?.hard?.currentLevel).toBe(1);

    // Trocar de modalidade preserva intactos os progressos anteriores
    const switchedBack = await updateSelectedModality('normal');
    expect(switchedBack.selectedModality).toBe('normal');
    expect(switchedBack.levelProgress.currentLevel).toBe(2);
    expect(switchedBack.modalityProgress.hard.totals.completedRounds).toBe(1);
  });

  it('rejeita gravação de rodada incompleta ou inconsistente', async () => {
    const partialAnswers = buildRoundAnswers({
      roundId: 'partial',
      seed: 5,
      correctCount: 5,
      level: 1,
      timeLimitMs: 10_000,
    }).slice(0, 5);

    const brokenSummary = {
      ...calculateRoundSummary({
        id: 'partial',
        moduleId: 'multiplication',
        roundNumber: 1,
        level: 1,
        timeLimitMs: 10_000,
        answers: partialAnswers,
        startedAt: 1000,
        completedAt: 5000,
      }),
      totalQuestions: 30,
    };

    await expect(
      saveCompletedRound({
        moduleId: 'multiplication',
        summary: brokenSummary,
        answers: partialAnswers,
      }),
    ).rejects.toThrow(/Rodada inválida/i);

    expect(await getRounds('multiplication')).toHaveLength(0);
  });
});
