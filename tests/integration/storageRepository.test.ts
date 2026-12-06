import { afterEach, describe, expect, it } from 'vitest';
import { createSeededRng } from '../../src/core/rng';
import { calculateRoundSummary } from '../../src/core/scoring';
import { DB_NAME, closeDatabaseForTests } from '../../src/core/storage/db';
import {
  readLocalLevelProgress,
  readLocalSettings,
} from '../../src/core/storage/localPrefs';
import {
  getFactStats,
  getLevelHistory,
  getProfile,
  getRounds,
  resetProgress,
  saveCompletedRound,
  updateSettings,
} from '../../src/core/storage/repository';
import type { AnswerRecord, LevelNumber } from '../../src/core/types';
import { multiplicationModule } from '../../src/modules/multiplication';

function buildRoundAnswers(params: {
  roundId: string;
  seed: number;
  correctCount: number;
  level: LevelNumber;
  timeLimitMs: number;
}): AnswerRecord[] {
  const questions = multiplicationModule.generateQuestions({
    count: 30,
    factStats: {},
    rng: createSeededRng(params.seed),
  });

  return questions.map((q, idx) => {
    const isCorrect = idx < params.correctCount;
    const wrongOption = q.options.find((opt) => opt !== q.correctAnswer) ?? q.correctAnswer + 1;
    return {
      id: `${params.roundId}:a:${idx}`,
      roundId: params.roundId,
      moduleId: 'multiplication',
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

describe('Repositório Local IndexedDB e localStorage', () => {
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
    expect(initial.levelProgress.currentLevel).toBe(1);
    expect(initial.totals.completedRounds).toBe(0);
    expect(initial.settings.soundEnabled).toBe(true);
    expect(readLocalSettings()?.soundEnabled).toBe(true);
    expect(readLocalLevelProgress()?.currentLevel).toBe(1);

    const updated = await updateSettings({ soundEnabled: false });
    expect(updated.settings.soundEnabled).toBe(false);
    expect(readLocalSettings()?.soundEnabled).toBe(false);

    const reloaded = await getProfile();
    expect(reloaded.settings.soundEnabled).toBe(false);
  });

  it('salva rodadas atomicamente, atualiza estatísticas individuais e é idempotente contra duplicação', async () => {
    await getProfile();

    const answers1 = buildRoundAnswers({
      roundId: 'round-1',
      seed: 10,
      correctCount: 28,
      level: 1,
      timeLimitMs: 10_000,
    });
    const summary1 = calculateRoundSummary({
      id: 'round-1',
      moduleId: 'multiplication',
      roundNumber: 1,
      level: 1,
      timeLimitMs: 10_000,
      answers: answers1,
      startedAt: 1000,
      completedAt: 100_000,
    });

    const save1 = await saveCompletedRound({
      moduleId: 'multiplication',
      summary: summary1,
      answers: answers1,
    });

    expect(save1.wasDuplicate).toBe(false);
    expect(save1.progression.qualified).toBe(true);
    expect(save1.profile.levelProgress.currentLevel).toBe(1);
    expect(save1.profile.levelProgress.consecutiveQualifyingRounds).toBe(1);
    expect(save1.profile.unlockedAchievementIds).toContain('first_round');
    expect(save1.profile.unlockedAchievementIds).toContain('tables_explorer');
    expect(readLocalLevelProgress()?.consecutiveQualifyingRounds).toBe(1);

    // Tentativa duplicada da mesma rodada não pode regravar nem promover
    const duplicateSave = await saveCompletedRound({
      moduleId: 'multiplication',
      summary: summary1,
      answers: answers1,
    });
    expect(duplicateSave.wasDuplicate).toBe(true);
    expect(duplicateSave.profile.totals.completedRounds).toBe(1);
    expect(duplicateSave.profile.levelProgress.currentLevel).toBe(1);

    const answers2 = buildRoundAnswers({
      roundId: 'round-2',
      seed: 20,
      correctCount: 29,
      level: 1,
      timeLimitMs: 10_000,
    });
    const summary2 = calculateRoundSummary({
      id: 'round-2',
      moduleId: 'multiplication',
      roundNumber: 2,
      level: 1,
      timeLimitMs: 10_000,
      answers: answers2,
      startedAt: 200_000,
      completedAt: 300_000,
    });

    const save2 = await saveCompletedRound({
      moduleId: 'multiplication',
      summary: summary2,
      answers: answers2,
    });

    expect(save2.progression.promotedToLevel).toBe(2);
    expect(save2.profile.levelProgress.currentLevel).toBe(2);
    expect(save2.profile.levelProgress.consecutiveQualifyingRounds).toBe(0);
    expect(readLocalLevelProgress()?.currentLevel).toBe(2);

    const rounds = await getRounds('multiplication');
    const stats = await getFactStats('multiplication');
    const history = await getLevelHistory('multiplication');

    expect(rounds).toHaveLength(2);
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
