import type { Clock } from './types';

export const monotonicClock: Clock = {
  now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
};

export interface TimingEvaluation {
  responseTimeMs: number;
  withinTimeLimit: boolean;
}

/**
 * Avalia o tempo real gasto em uma pergunta usando relógio monotônico.
 * Regra olímpica: respostas exatamente no limite são aceitas; 1ms acima já excede o prazo.
 */
export function evaluateAnswerTiming(
  startedAtMs: number,
  answeredAtMs: number,
  timeLimitMs: number,
): TimingEvaluation {
  const rawElapsed = Math.max(0, answeredAtMs - startedAtMs);
  const responseTimeMs = Math.round(rawElapsed);
  return {
    responseTimeMs,
    withinTimeLimit: rawElapsed <= timeLimitMs,
  };
}
