import { describe, expect, it } from 'vitest';
import {
  classifyFactMastery,
  computeAdaptiveWeight,
  computeDifficultyMetrics,
  normalizeFactStat,
} from '../../src/core/adaptiveIntelligence';
import type { RecentFactAttempt } from '../../src/core/types';

function attempt(
  outcome: 'correct' | 'wrong' | 'timeout',
  responseTimeMs: number,
  timeLimitMs: number = 10_000,
): RecentFactAttempt {
  return {
    outcome,
    responseTimeMs,
    timeLimitMs,
    answeredAt: 1000,
  };
}

describe('Treinamento Inteligente (adaptiveIntelligence)', () => {
  it('classifica operação rápida e precisa como dominada', () => {
    const recent = [
      attempt('correct', 2100),
      attempt('correct', 1900),
      attempt('correct', 2400),
      attempt('correct', 1800),
    ];

    const metrics = computeDifficultyMetrics(recent);
    expect(metrics.masteryStatus).toBe('mastered');
    expect(metrics.difficultyFrequency).toBe(0);
  });

  it('não classifica resposta correta muito lenta como dominada', () => {
    const allSlow = [
      attempt('correct', 8500),
      attempt('correct', 8200),
      attempt('correct', 8800),
    ];
    expect(classifyFactMastery(allSlow)).toBe('needs_reinforcement');

    const fastThenVerySlowLast = [
      attempt('correct', 2000),
      attempt('correct', 2100),
      attempt('correct', 2200),
      attempt('correct', 7900),
    ];
    expect(classifyFactMastery(fastThenVerySlowLast)).not.toBe('mastered');
  });

  it('identifica multiplicações com erros recorrentes como precisa de reforço', () => {
    const struggling = [
      attempt('wrong', 4500),
      attempt('correct', 6200),
      attempt('timeout', 10_000),
    ];

    const metrics = computeDifficultyMetrics(struggling);
    expect(metrics.masteryStatus).toBe('needs_reinforcement');
    expect(metrics.difficultyFrequency).toBe(Number((2 / 3).toFixed(4)));
  });

  it('não penaliza excessivamente um erro isolado após histórico positivo', () => {
    const mostlyGood = [
      attempt('correct', 2200),
      attempt('correct', 2400),
      attempt('correct', 2100),
      attempt('correct', 2300),
      attempt('wrong', 3100),
    ];

    const status = classifyFactMastery(mostlyGood);
    expect(status).toBe('developing');
    expect(status).not.toBe('needs_reinforcement');
  });

  it('calcula peso moderado maior para reforço mantendo equilíbrio com dominadas', () => {
    const masteredStat = normalizeFactStat({
      id: 'multiplication:2x3',
      moduleId: 'multiplication',
      factKey: '2x3',
      categoryKey: 'table_2',
      prompt: '2 × 3',
      attempts: 4,
      correctCount: 4,
      wrongCount: 0,
      timeoutCount: 0,
      recentResults: [
        attempt('correct', 2000),
        attempt('correct', 2100),
        attempt('correct', 1800),
        attempt('correct', 1900),
      ],
      avgRecentResponseMs: 1950,
      difficultyScore: 0.02,
      lastSeenRoundNumber: 2,
      updatedAt: 1000,
    });

    const hardStat = normalizeFactStat({
      id: 'multiplication:7x8',
      moduleId: 'multiplication',
      factKey: '7x8',
      categoryKey: 'table_7',
      prompt: '7 × 8',
      attempts: 4,
      correctCount: 1,
      wrongCount: 2,
      timeoutCount: 1,
      recentResults: [
        attempt('wrong', 4000),
        attempt('timeout', 10_000),
        attempt('correct', 7000),
        attempt('wrong', 5000),
      ],
      avgRecentResponseMs: 6500,
      difficultyScore: 0.72,
      lastSeenRoundNumber: 2,
      updatedAt: 1000,
    });

    const masteredWeight = computeAdaptiveWeight(masteredStat, 2);
    const hardWeight = computeAdaptiveWeight(hardStat, 2);

    expect(masteredWeight).toBeGreaterThanOrEqual(1.0);
    expect(hardWeight).toBeGreaterThan(masteredWeight);
    expect(hardWeight).toBeLessThanOrEqual(3.1);
  });
});
