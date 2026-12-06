import { describe, expect, it } from 'vitest';
import { evaluateAnswerTiming } from '../../src/core/clock';
import {
  createQuestionToken,
  createRoundSession,
  registerRoundTimeout,
  submitRoundAnswer,
} from '../../src/core/roundSession';
import { createSeededRng } from '../../src/core/rng';
import { multiplicationModule } from '../../src/modules/multiplication';

describe('Cronometragem e Sessão da Rodada', () => {
  it('aceita resposta no limite exato e rejeita 1ms após o prazo', () => {
    const exactN1 = evaluateAnswerTiming(1000, 11_000, 10_000);
    expect(exactN1.responseTimeMs).toBe(10_000);
    expect(exactN1.withinTimeLimit).toBe(true);

    const exactN4 = evaluateAnswerTiming(500, 7_500, 7_000);
    expect(exactN4.responseTimeMs).toBe(7_000);
    expect(exactN4.withinTimeLimit).toBe(true);

    const lateN4 = evaluateAnswerTiming(500, 7_501, 7_000);
    expect(lateN4.responseTimeMs).toBe(7_001);
    expect(lateN4.withinTimeLimit).toBe(false);
  });

  it('bloqueia resposta duplicada na mesma pergunta e rejeita após o prazo', () => {
    const questions = multiplicationModule.generateQuestions({
      count: 30,
      factStats: {},
      rng: createSeededRng(12),
    });

    const session = createRoundSession({
      roundId: 'r-test',
      module: multiplicationModule,
      level: 4,
      timeLimitMs: 7_000,
      questions,
      startedAt: Date.now(),
    });

    const token0 = createQuestionToken('r-test', 0);
    const firstTap = submitRoundAnswer({
      session,
      questionToken: token0,
      selectedAnswer: questions[0].correctAnswer,
      questionStartedAtMs: 1000,
      answeredAtMs: 2800,
    });

    expect(firstTap.accepted).toBe(true);
    expect(firstTap.answerRecord?.outcome).toBe('correct');
    expect(firstTap.answerRecord?.responseTimeMs).toBe(1800);
    expect(firstTap.nextSession.currentIndex).toBe(1);

    // Duplo toque com o mesmo token deve ser ignorado
    const duplicateTap = submitRoundAnswer({
      session: firstTap.nextSession,
      questionToken: token0,
      selectedAnswer: questions[0].correctAnswer,
      questionStartedAtMs: 1000,
      answeredAtMs: 2850,
    });

    expect(duplicateTap.accepted).toBe(false);
    expect(duplicateTap.answerRecord).toBeNull();
    expect(duplicateTap.nextSession.currentIndex).toBe(1);

    // Pergunta 1 respondida 1ms após o prazo de 7.000ms vira timeout
    const token1 = createQuestionToken('r-test', 1);
    const lateTap = submitRoundAnswer({
      session: firstTap.nextSession,
      questionToken: token1,
      selectedAnswer: questions[1].correctAnswer,
      questionStartedAtMs: 5000,
      answeredAtMs: 12_001,
    });

    expect(lateTap.accepted).toBe(false);
    expect(lateTap.answerRecord?.outcome).toBe('timeout');
    expect(lateTap.answerRecord?.selectedAnswer).toBeNull();
    expect(lateTap.answerRecord?.withinTimeLimit).toBe(false);
    expect(lateTap.nextSession.currentIndex).toBe(2);

    // Timeout explícito na pergunta 2
    const token2 = createQuestionToken('r-test', 2);
    const timeoutRes = registerRoundTimeout({
      session: lateTap.nextSession,
      questionToken: token2,
    });
    expect(timeoutRes.accepted).toBe(true);
    expect(timeoutRes.answerRecord?.outcome).toBe('timeout');
    expect(timeoutRes.nextSession.currentIndex).toBe(3);
  });
});
