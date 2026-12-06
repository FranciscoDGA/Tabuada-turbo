import { describe, expect, it } from 'vitest';
import { evaluateAnswerTiming } from '../../src/core/clock';
import {
  TRAINING_LEVELS,
  evaluateLevelProgression,
  getApprovalMissingRequirement,
  getLevelConfig,
  getNextGoalDescription,
  getNextLevelTargetLabel,
} from '../../src/core/levels';
import {
  calculateRoundSummary,
  createEmptyRecords,
  updatePersonalRecords,
} from '../../src/core/scoring';
import type { AnswerRecord, LevelNumber, LevelProgressState } from '../../src/core/types';

function makeAnswers(params: {
  correctOnTime: number;
  wrong: number;
  timeout: number;
  level?: LevelNumber;
  timeLimitMs?: number;
}): AnswerRecord[] {
  const level = params.level ?? 1;
  const timeLimitMs = params.timeLimitMs ?? 10_000;
  const list: AnswerRecord[] = [];
  let idx = 0;

  for (let i = 0; i < params.correctOnTime; i++) {
    list.push({
      id: `a-${idx}`,
      roundId: 'r1',
      moduleId: 'multiplication',
      modality: 'normal',
      level,
      questionIndex: idx++,
      questionId: `q-${idx}`,
      prompt: '3 × 4',
      factKey: '3x4',
      categoryKey: 'table_3',
      options: [12, 10, 14, 16],
      correctAnswer: 12,
      selectedAnswer: 12,
      outcome: 'correct',
      withinTimeLimit: true,
      responseTimeMs: 1800 + i * 50,
      timeLimitMs,
      answeredAt: 1000,
    });
  }
  for (let i = 0; i < params.wrong; i++) {
    list.push({
      id: `a-${idx}`,
      roundId: 'r1',
      moduleId: 'multiplication',
      modality: 'normal',
      level,
      questionIndex: idx++,
      questionId: `q-${idx}`,
      prompt: '7 × 8',
      factKey: '7x8',
      categoryKey: 'table_7',
      options: [54, 56, 48, 63],
      correctAnswer: 56,
      selectedAnswer: 54,
      outcome: 'wrong',
      withinTimeLimit: true,
      responseTimeMs: 3500,
      timeLimitMs,
      answeredAt: 1000,
    });
  }
  for (let i = 0; i < params.timeout; i++) {
    list.push({
      id: `a-${idx}`,
      roundId: 'r1',
      moduleId: 'multiplication',
      modality: 'normal',
      level,
      questionIndex: idx++,
      questionId: `q-${idx}`,
      prompt: '9 × 8',
      factKey: '8x9',
      categoryKey: 'table_9',
      options: [72, 64, 81, 70],
      correctAnswer: 72,
      selectedAnswer: null,
      outcome: 'timeout',
      withinTimeLimit: false,
      responseTimeMs: timeLimitMs,
      timeLimitMs,
      answeredAt: 1000,
    });
  }
  return list;
}

describe('Níveis de Cronômetro e Aprovação 30/30', () => {
  it('define os 4 níveis com 10s, 9s, 8s e 7s e exige 30/30 no prazo', () => {
    expect(TRAINING_LEVELS).toHaveLength(4);
    expect(getLevelConfig(1).timeLimitMs).toBe(10_000);
    expect(getLevelConfig(2).timeLimitMs).toBe(9_000);
    expect(getLevelConfig(3).timeLimitMs).toBe(8_000);
    expect(getLevelConfig(4).timeLimitMs).toBe(7_000);
    for (const lvl of TRAINING_LEVELS) {
      expect(lvl.minCorrect).toBe(30);
      expect(lvl.minCorrectWithinTime).toBe(30);
      expect(lvl.requiredConsecutiveRounds).toBe(2);
    }
  });

  it('aceita resposta exatamente no limite e rejeita 1ms após o limite', () => {
    expect(evaluateAnswerTiming(1000, 11_000, 10_000).withinTimeLimit).toBe(true);
    expect(evaluateAnswerTiming(1000, 11_001, 10_000).withinTimeLimit).toBe(false);
    expect(evaluateAnswerTiming(500, 7_500, 7_000).withinTimeLimit).toBe(true);
    expect(evaluateAnswerTiming(500, 7_501, 7_000).withinTimeLimit).toBe(false);
  });

  it('aprova somente 30/30 no prazo e preserva regra de 2 rodadas consecutivas para promoção', () => {
    const initial: LevelProgressState = {
      currentLevel: 1,
      consecutiveQualifyingRounds: 0,
      level4Mastered: false,
    };

    // 1a rodada 30/30 no prazo -> mantém nível 1 com streak = 1
    const r1 = evaluateLevelProgression(initial, {
      level: 1,
      totalQuestions: 30,
      correctCount: 30,
      wrongCount: 0,
      timeoutCount: 0,
      correctWithinTimeCount: 30,
    });
    expect(r1.qualified).toBe(true);
    expect(r1.promotedToLevel).toBeNull();
    expect(r1.nextState.currentLevel).toBe(1);
    expect(r1.nextState.consecutiveQualifyingRounds).toBe(1);

    // 2a rodada 30/30 no prazo seguida -> promove para nível 2 e reseta streak
    const r2 = evaluateLevelProgression(r1.nextState, {
      level: 1,
      totalQuestions: 30,
      correctCount: 30,
      wrongCount: 0,
      timeoutCount: 0,
      correctWithinTimeCount: 30,
    });
    expect(r2.qualified).toBe(true);
    expect(r2.promotedToLevel).toBe(2);
    expect(r2.nextState.currentLevel).toBe(2);
    expect(r2.nextState.consecutiveQualifyingRounds).toBe(0);
  });

  it('reprova 29+1 erro, 29+1 timeout e 28+2 erros sem rebaixar de nível', () => {
    const state: LevelProgressState = {
      currentLevel: 3,
      consecutiveQualifyingRounds: 1,
      level4Mastered: false,
    };

    const oneWrong = evaluateLevelProgression(state, {
      level: 3,
      totalQuestions: 30,
      correctCount: 29,
      wrongCount: 1,
      timeoutCount: 0,
      correctWithinTimeCount: 29,
    });
    expect(oneWrong.qualified).toBe(false);
    expect(oneWrong.promotedToLevel).toBeNull();
    expect(oneWrong.nextState.currentLevel).toBe(3);
    expect(oneWrong.nextState.consecutiveQualifyingRounds).toBe(0);

    const oneTimeout = evaluateLevelProgression(state, {
      level: 3,
      totalQuestions: 30,
      correctCount: 29,
      wrongCount: 0,
      timeoutCount: 1,
      correctWithinTimeCount: 29,
    });
    expect(oneTimeout.qualified).toBe(false);
    expect(oneTimeout.nextState.consecutiveQualifyingRounds).toBe(0);

    const twoErrors = evaluateLevelProgression(state, {
      level: 3,
      totalQuestions: 30,
      correctCount: 28,
      wrongCount: 2,
      timeoutCount: 0,
      correctWithinTimeCount: 28,
    });
    expect(twoErrors.qualified).toBe(false);
    expect(twoErrors.nextState.currentLevel).toBe(3);

    const thirtyLate = evaluateLevelProgression(state, {
      level: 3,
      totalQuestions: 30,
      correctCount: 30,
      wrongCount: 0,
      timeoutCount: 0,
      correctWithinTimeCount: 29,
    });
    expect(thirtyLate.qualified).toBe(false);
  });

  it('gera explicações amigáveis para o que faltou na aprovação', () => {
    const msg29Wrong = getApprovalMissingRequirement({
      totalQuestions: 30,
      correctCount: 29,
      wrongCount: 1,
      timeoutCount: 0,
      correctWithinTimeCount: 29,
      qualifiedForPromotion: false,
    });
    expect(msg29Wrong).toContain('Você acertou 29 de 30!');
    expect(msg29Wrong).toContain('Falta apenas uma questão');

    const msg29Timeout = getApprovalMissingRequirement({
      totalQuestions: 30,
      correctCount: 29,
      wrongCount: 0,
      timeoutCount: 1,
      correctWithinTimeCount: 29,
      qualifiedForPromotion: false,
    });
    expect(msg29Timeout).toContain('29 de 30');
    expect(msg29Timeout).toContain('dentro do tempo');

    const msg28 = getApprovalMissingRequirement({
      totalQuestions: 30,
      correctCount: 28,
      wrongCount: 2,
      timeoutCount: 0,
      correctWithinTimeCount: 28,
      qualifiedForPromotion: false,
    });
    expect(msg28).toContain('28 de 30');
    expect(msg28).toContain('2 erros de cálculo');

    expect(
      getApprovalMissingRequirement({
        totalQuestions: 30,
        correctCount: 30,
        wrongCount: 0,
        timeoutCount: 0,
        correctWithinTimeCount: 30,
        qualifiedForPromotion: true,
      }),
    ).toBeNull();
  });

  it('marca maestria no Nível 4 após 2 rodadas consecutivas com 30/30 no prazo', () => {
    const state: LevelProgressState = {
      currentLevel: 4,
      consecutiveQualifyingRounds: 1,
      level4Mastered: false,
    };

    const res = evaluateLevelProgression(state, {
      level: 4,
      totalQuestions: 30,
      correctCount: 30,
      wrongCount: 0,
      timeoutCount: 0,
      correctWithinTimeCount: 30,
    });

    expect(res.qualified).toBe(true);
    expect(res.promotedToLevel).toBeNull();
    expect(res.masteredLevel4Now).toBe(true);
    expect(res.nextState.currentLevel).toBe(4);
    expect(res.nextState.level4Mastered).toBe(true);
  });
});

describe('Pontuação e Recordes Pessoais', () => {
  it('calcula métricas da rodada e atualiza recordes corretamente', () => {
    const answers = makeAnswers({
      correctOnTime: 25,
      wrong: 3,
      timeout: 2,
      timeLimitMs: 10_000,
    });

    const summary = calculateRoundSummary({
      id: 'round-1',
      moduleId: 'multiplication',
      modality: 'normal',
      roundNumber: 1,
      level: 1,
      timeLimitMs: 10_000,
      answers,
      startedAt: 1000,
      completedAt: 100_000,
    });

    expect(summary.modality).toBe('normal');
    expect(summary.totalQuestions).toBe(30);
    expect(summary.correctCount).toBe(25);
    expect(summary.wrongCount).toBe(3);
    expect(summary.timeoutCount).toBe(2);
    expect(summary.correctWithinTimeCount).toBe(25);
    expect(summary.bestResponseMs).toBe(1800);
    expect(summary.maxStreak).toBe(25);
    expect(summary.avgResponseMs).toBeGreaterThan(0);
    expect(summary.avgEffectiveResponseMs).toBeGreaterThan(summary.avgResponseMs);

    const emptyRecords = createEmptyRecords();
    const recordUpdate = updatePersonalRecords(emptyRecords, summary);

    expect(recordUpdate.nextRecords.bestCorrect).toBe(25);
    expect(recordUpdate.nextRecords.bestStreak).toBe(25);
    expect(recordUpdate.nextRecords.bestByLevel[1].roundsPlayed).toBe(1);
    expect(recordUpdate.brokenRecords.length).toBeGreaterThan(0);
  });

  it('impede contagem dupla de uma mesma pergunta e descreve o próximo objetivo 30/30', () => {
    const answers = makeAnswers({
      correctOnTime: 3,
      wrong: 0,
      timeout: 0,
    });
    const duplicated = [...answers, { ...answers[0], id: 'dup-0' }];

    const summary = calculateRoundSummary({
      id: 'round-dup',
      moduleId: 'multiplication',
      roundNumber: 1,
      level: 1,
      timeLimitMs: 10_000,
      answers: duplicated,
      startedAt: 1000,
      completedAt: 10_000,
    });

    expect(summary.totalQuestions).toBe(3);
    expect(summary.correctCount).toBe(3);

    const nextDesc = getNextGoalDescription({
      currentLevel: 2,
      consecutiveQualifyingRounds: 1,
      level4Mastered: false,
    });
    expect(nextDesc).toMatch(/30\/30/i);
    expect(nextDesc).toMatch(/Nível 3/i);

    expect(
      getNextLevelTargetLabel({
        currentLevel: 2,
        consecutiveQualifyingRounds: 0,
        level4Mastered: false,
      }),
    ).toMatch(/Nível 3 \(8s\)/i);

    expect(
      getNextGoalDescription({
        currentLevel: 4,
        consecutiveQualifyingRounds: 0,
        level4Mastered: true,
      }),
    ).toMatch(/Nível Máximo/i);
  });
});
