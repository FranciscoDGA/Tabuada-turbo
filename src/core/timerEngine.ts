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

export interface QuestionTimerPauseResult {
  paused: boolean;
  remainingMs: number;
}

export interface QuestionTimerResumeResult {
  resumed: boolean;
  deadlineAtMs: number;
  remainingMs: number;
}

export interface QuestionTimer {
  startQuestion: (token: string, timeLimitMs: number) => QuestionTimerStart;
  pause: (token: string) => QuestionTimerPauseResult;
  resume: (token: string) => QuestionTimerResumeResult;
  isPaused: () => boolean;
  resolveAnswer: (token: string) => QuestionTimerAnswerResolution;
  resolveTimeout: (token: string, force?: boolean) => QuestionTimerTimeoutResolution;
  getRemainingMs: (token: string) => number;
  getActiveStartInfo: () => QuestionTimerStart | null;
  invalidate: () => void;
}

/**
 * Controlador definitivo de cronômetro individual por pergunta.
 * A fonte da verdade é exclusivamente o relógio monotônico injetado (`performance.now()`),
 * garantindo trava síncrona contra respostas duplicadas, pausa explícita sem perda de
 * tempo restante e bloqueio total durante o estado pausado.
 */
export function createQuestionTimer(clock: Clock = monotonicClock): QuestionTimer {
  let activeToken: string | null = null;
  let startedAtMs = 0;
  let deadlineAtMs = 0;
  let timeLimitMs = 0;
  let activeElapsedBeforePauseMs = 0;
  let remainingWhenPausedMs: number | null = null;
  let paused = false;
  let resolved = true;

  const clearState = () => {
    activeToken = null;
    startedAtMs = 0;
    deadlineAtMs = 0;
    activeElapsedBeforePauseMs = 0;
    remainingWhenPausedMs = null;
    paused = false;
    resolved = true;
  };

  return {
    startQuestion(token: string, limitMs: number): QuestionTimerStart {
      const now = clock.now();
      const safeLimit = Math.max(0, limitMs);
      activeToken = token;
      startedAtMs = now;
      timeLimitMs = safeLimit;
      deadlineAtMs = now + safeLimit;
      activeElapsedBeforePauseMs = 0;
      remainingWhenPausedMs = null;
      paused = false;
      resolved = false;

      return {
        token,
        startedAtMs,
        deadlineAtMs,
        timeLimitMs: safeLimit,
      };
    },

    pause(token: string): QuestionTimerPauseResult {
      if (resolved || activeToken !== token) {
        return { paused: false, remainingMs: 0 };
      }
      if (paused) {
        return { paused: false, remainingMs: remainingWhenPausedMs ?? 0 };
      }

      const now = clock.now();
      const remaining = Math.max(0, deadlineAtMs - now);
      if (remaining <= 0) {
        return { paused: false, remainingMs: 0 };
      }

      activeElapsedBeforePauseMs += Math.max(0, now - startedAtMs);
      remainingWhenPausedMs = remaining;
      paused = true;

      return {
        paused: true,
        remainingMs: remaining,
      };
    },

    resume(token: string): QuestionTimerResumeResult {
      if (resolved || activeToken !== token || !paused || remainingWhenPausedMs === null) {
        return { resumed: false, deadlineAtMs: 0, remainingMs: 0 };
      }

      const now = clock.now();
      const remaining = remainingWhenPausedMs;
      startedAtMs = now;
      deadlineAtMs = now + remaining;
      remainingWhenPausedMs = null;
      paused = false;

      return {
        resumed: true,
        deadlineAtMs,
        remainingMs: remaining,
      };
    },

    isPaused(): boolean {
      return !resolved && paused;
    },

    resolveAnswer(token: string): QuestionTimerAnswerResolution {
      const answeredAtMs = clock.now();
      if (resolved || activeToken !== token || paused) {
        return {
          accepted: false,
          reason: 'locked',
          responseTimeMs: 0,
          withinTimeLimit: false,
        };
      }

      const totalActiveElapsedMs =
        activeElapsedBeforePauseMs + Math.max(0, answeredAtMs - startedAtMs);
      const timing = evaluateAnswerTiming(0, totalActiveElapsedMs, timeLimitMs);

      clearState();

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
      if (resolved || activeToken !== token || paused) {
        return { accepted: false, responseTimeMs: 0 };
      }
      if (!force && clock.now() < deadlineAtMs) {
        return { accepted: false, responseTimeMs: 0 };
      }

      const limit = timeLimitMs;
      clearState();

      return {
        accepted: true,
        responseTimeMs: limit,
      };
    },

    getRemainingMs(token: string): number {
      if (resolved || activeToken !== token) {
        return 0;
      }
      if (paused) {
        return remainingWhenPausedMs ?? 0;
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
      clearState();
    },
  };
}
