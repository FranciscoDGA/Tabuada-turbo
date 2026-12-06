import { evaluateAnswerTiming, monotonicClock } from './clock';
import type { Clock } from './types';

export interface QuestionTimerStart {
  token: string;
  startedAtMs: number;
  deadlineAtMs: number;
  timeLimitMs: number;
}

export interface QuestionTimerAnswerResolution {
  accepted: boolean;
  reason: 'ok' | 'expired' | 'locked';
  responseTimeMs: number;
  withinTimeLimit: boolean;
}

export interface QuestionTimerTimeoutResolution {
  accepted: boolean;
  responseTimeMs: number;
}

export interface QuestionTimer {
  startQuestion: (token: string, timeLimitMs: number) => QuestionTimerStart;
  resolveAnswer: (token: string) => QuestionTimerAnswerResolution;
  resolveTimeout: (token: string, force?: boolean) => QuestionTimerTimeoutResolution;
  getRemainingMs: (token: string) => number;
  getActiveStartInfo: () => QuestionTimerStart | null;
  invalidate: () => void;
}

/**
 * Controlador definitivo de cronômetro individual por pergunta.
 * A fonte da verdade é exclusivamente o relógio monotônico injetado (`performance.now()`),
 * garantindo trava síncrona contra respostas duplicadas e corridas entre resposta e timeout.
 */
export function createQuestionTimer(clock: Clock = monotonicClock): QuestionTimer {
  let activeToken: string | null = null;
  let startedAtMs = 0;
  let deadlineAtMs = 0;
  let timeLimitMs = 0;
  let resolved = true;

  return {
    startQuestion(token: string, limitMs: number): QuestionTimerStart {
      const now = clock.now();
      const safeLimit = Math.max(0, limitMs);
      activeToken = token;
      startedAtMs = now;
      timeLimitMs = safeLimit;
      deadlineAtMs = now + safeLimit;
      resolved = false;

      return {
        token,
        startedAtMs,
        deadlineAtMs,
        timeLimitMs: safeLimit,
      };
    },

    resolveAnswer(token: string): QuestionTimerAnswerResolution {
      const answeredAtMs = clock.now();
      if (resolved || activeToken !== token) {
        return {
          accepted: false,
          reason: 'locked',
          responseTimeMs: 0,
          withinTimeLimit: false,
        };
      }

      resolved = true;
      activeToken = null;

      const timing = evaluateAnswerTiming(startedAtMs, answeredAtMs, timeLimitMs);
      if (!timing.withinTimeLimit) {
        return {
          accepted: false,
          reason: 'expired',
          responseTimeMs: timeLimitMs,
          withinTimeLimit: false,
        };
      }

      return {
        accepted: true,
        reason: 'ok',
        responseTimeMs: timing.responseTimeMs,
        withinTimeLimit: true,
      };
    },

    resolveTimeout(token: string, force: boolean = false): QuestionTimerTimeoutResolution {
      if (resolved || activeToken !== token) {
        return { accepted: false, responseTimeMs: 0 };
      }
      if (!force && clock.now() < deadlineAtMs) {
        return { accepted: false, responseTimeMs: 0 };
      }

      resolved = true;
      activeToken = null;

      return {
        accepted: true,
        responseTimeMs: timeLimitMs,
      };
    },

    getRemainingMs(token: string): number {
      if (resolved || activeToken !== token) {
        return 0;
      }
      return Math.max(0, deadlineAtMs - clock.now());
    },

    getActiveStartInfo(): QuestionTimerStart | null {
      if (resolved || activeToken === null) {
        return null;
      }
      return {
        token: activeToken,
        startedAtMs,
        deadlineAtMs,
        timeLimitMs,
      };
    },

    invalidate(): void {
      activeToken = null;
      resolved = true;
    },
  };
}
