import { monotonicClock } from './clock';
import type { Clock, InterruptionReason } from './types';

export interface ResumeEvaluation {
  shouldDiscardRound: boolean;
  reason: InterruptionReason;
  suspendedDurationMs: number;
}

export interface InterruptionTracker {
  markHidden: (wallNow?: number) => void;
  isSuspended: () => boolean;
  evaluateResume: (wallNow?: number) => ResumeEvaluation;
  reset: () => void;
}

/**
 * Rastreia suspensão e retomada durante uma rodada ativa.
 * Não trata `visibilitychange` (hidden) sozinho como saída definitiva imediata:
 * marca a suspensão e, ao detectar retomada após o afastamento, descarta a rodada
 * atual para impedir congelamento ou ganho indevido de tempo.
 */
export function createInterruptionTracker(
  clock: Clock = monotonicClock,
): InterruptionTracker {
  let suspended = false;
  let suspendedAtPerfMs = 0;
  let suspendedAtWallMs = 0;

  return {
    markHidden(wallNow: number = Date.now()): void {
      if (!suspended) {
        suspended = true;
        suspendedAtPerfMs = clock.now();
        suspendedAtWallMs = wallNow;
      }
    },

    isSuspended(): boolean {
      return suspended;
    },

    evaluateResume(wallNow: number = Date.now()): ResumeEvaluation {
      if (!suspended) {
        return {
          shouldDiscardRound: false,
          reason: 'background_resume',
          suspendedDurationMs: 0,
        };
      }

      const perfDelta = Math.max(0, clock.now() - suspendedAtPerfMs);
      const wallDelta = Math.max(0, wallNow - suspendedAtWallMs);
      const suspendedDurationMs = Math.round(Math.max(perfDelta, wallDelta));

      suspended = false;
      suspendedAtPerfMs = 0;
      suspendedAtWallMs = 0;

      return {
        shouldDiscardRound: true,
        reason: 'background_resume',
        suspendedDurationMs,
      };
    },

    reset(): void {
      suspended = false;
      suspendedAtPerfMs = 0;
      suspendedAtWallMs = 0;
    },
  };
}
