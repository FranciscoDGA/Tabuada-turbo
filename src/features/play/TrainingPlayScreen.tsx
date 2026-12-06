import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flame,
  Home,
  LogOut,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionButton } from '../../components/ui/ActionButton';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { LevelBadge } from '../../components/ui/LevelBadge';
import { soundEngine } from '../../core/audio/soundEngine';
import { monotonicClock } from '../../core/clock';
import {
  createInterruptionTracker,
  type InterruptionTracker,
} from '../../core/interruptionPolicy';
import {
  createQuestionToken,
  createRoundSession,
  registerRoundTimeout,
  submitRoundAnswer,
  type ActiveRoundSession,
} from '../../core/roundSession';
import {
  clearActiveRoundMarker,
  recordInterruptionDiagnostic,
  setActiveRoundMarker,
} from '../../core/storage/localPrefs';
import { createQuestionTimer, type QuestionTimer } from '../../core/timerEngine';
import type {
  AnswerRecord,
  Clock as ClockType,
  InterruptionReason,
  LevelNumber,
  MathModuleDefinition,
  TrainingQuestion,
} from '../../core/types';

export interface TrainingPlayScreenProps {
  roundId: string;
  module: MathModuleDefinition;
  level: LevelNumber;
  timeLimitMs: number;
  questions: TrainingQuestion[];
  soundEnabled: boolean;
  reducedMotion: boolean;
  clock?: ClockType;
  onCompleteRound: (
    answers: readonly AnswerRecord[],
    startedAt: number,
    completedAt: number,
  ) => void;
  onAbortRound: () => void;
  onRestartAfterInterruption: () => void;
}

type PlayPhase = 'countdown' | 'active' | 'feedback' | 'interrupted';

interface FeedbackState {
  record: AnswerRecord;
  selectedAnswer: number | null;
}

const FEEDBACK_DELAY_CORRECT_MS = 450;
const FEEDBACK_DELAY_REVIEW_MS = 800;
const POSITIVE_MESSAGES = [
  'Acertou!',
  'Mandou bem!',
  'Muito rápido!',
  'Excelente!',
] as const;

export function TrainingPlayScreen({
  roundId,
  module,
  level,
  timeLimitMs,
  questions,
  soundEnabled,
  reducedMotion,
  clock = monotonicClock,
  onCompleteRound,
  onAbortRound,
  onRestartAfterInterruption,
}: TrainingPlayScreenProps) {
  const [session, setSession] = useState<ActiveRoundSession>(() =>
    createRoundSession({
      roundId,
      module,
      level,
      timeLimitMs,
      questions,
      startedAt: Date.now(),
    }),
  );
  const [phase, setPhase] = useState<PlayPhase>(reducedMotion ? 'active' : 'countdown');
  const [countdownValue, setCountdownValue] = useState<number>(3);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [displayTenths, setDisplayTenths] = useState<number>(() =>
    Math.ceil(timeLimitMs / 100),
  );
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);

  const sessionRef = useRef<ActiveRoundSession>(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const timerRef = useRef<QuestionTimer | null>(null);
  const interruptionTrackerRef = useRef<InterruptionTracker | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const timeoutIdRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef<boolean>(false);
  const interruptedRef = useRef<boolean>(false);

  const getTimer = useCallback((): QuestionTimer => {
    if (!timerRef.current) {
      timerRef.current = createQuestionTimer(clock);
    }
    return timerRef.current;
  }, [clock]);

  const getInterruptionTracker = useCallback((): InterruptionTracker => {
    if (!interruptionTrackerRef.current) {
      interruptionTrackerRef.current = createInterruptionTracker(clock);
    }
    return interruptionTrackerRef.current;
  }, [clock]);

  const currentQuestion = session.questions[session.currentIndex];
  const currentQuestionToken = currentQuestion
    ? createQuestionToken(session.roundId, session.currentIndex)
    : null;

  const currentStreak = useMemo(() => {
    let streak = 0;
    for (let i = session.answers.length - 1; i >= 0; i--) {
      if (session.answers[i].outcome === 'correct') {
        streak += 1;
      } else {
        break;
      }
    }
    return streak;
  }, [session.answers]);

  const clearScheduledTimers = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (timeoutIdRef.current !== null) {
      window.clearTimeout(timeoutIdRef.current);
      timeoutIdRef.current = null;
    }
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
  }, []);

  const discardAsInterrupted = useCallback(
    (reason: InterruptionReason) => {
      if (completedRef.current || interruptedRef.current) {
        return;
      }
      interruptedRef.current = true;
      getTimer().invalidate();
      getInterruptionTracker().reset();
      clearScheduledTimers();
      clearActiveRoundMarker();

      recordInterruptionDiagnostic({
        reason,
        moduleId: module.id,
        level,
        questionIndex: sessionRef.current.currentIndex,
      });

      setShowExitConfirm(false);
      setPhase('interrupted');
    },
    [clearScheduledTimers, getInterruptionTracker, getTimer, level, module.id],
  );

  const scheduleFeedbackAdvance = useCallback(
    (nextSession: ActiveRoundSession, isFinished: boolean, delayMs: number) => {
      const advance = () => {
        if (interruptedRef.current) {
          return;
        }
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          feedbackTimerRef.current = window.setTimeout(advance, 120);
          return;
        }
        if (isFinished) {
          if (!completedRef.current && !interruptedRef.current) {
            completedRef.current = true;
            clearActiveRoundMarker();
            onCompleteRound(nextSession.answers, nextSession.startedAt, Date.now());
          }
          return;
        }
        setFeedback(null);
        setDisplayTenths(Math.ceil(nextSession.timeLimitMs / 100));
        setPhase('active');
      };

      feedbackTimerRef.current = window.setTimeout(advance, delayMs);
    },
    [onCompleteRound],
  );

  const handleTimeout = useCallback(
    (expectedToken: string) => {
      if (interruptedRef.current || completedRef.current) {
        return;
      }
      const timeoutResolution = getTimer().resolveTimeout(expectedToken, true);
      if (!timeoutResolution.accepted) {
        return;
      }

      clearScheduledTimers();

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = 'scaleX(0)';
      }
      setDisplayTenths(0);

      const result = registerRoundTimeout({
        session: sessionRef.current,
        questionToken: expectedToken,
      });

      if (!result.answerRecord) {
        return;
      }

      soundEngine.playTimeout(soundEnabled);
      sessionRef.current = result.nextSession;
      setSession(result.nextSession);
      setFeedback({ record: result.answerRecord, selectedAnswer: null });
      setPhase('feedback');
      scheduleFeedbackAdvance(
        result.nextSession,
        result.isRoundFinished,
        FEEDBACK_DELAY_REVIEW_MS,
      );
    },
    [clearScheduledTimers, getTimer, scheduleFeedbackAdvance, soundEnabled],
  );

  const handleSelectOption = useCallback(
    (optionValue: number) => {
      if (interruptedRef.current || completedRef.current) {
        return;
      }
      const expectedToken = currentQuestionToken;
      if (!expectedToken) {
        return;
      }

      const timer = getTimer();
      const startInfo = timer.getActiveStartInfo();
      const resolution = timer.resolveAnswer(expectedToken);

      if (resolution.reason === 'locked' || !startInfo) {
        return;
      }

      clearScheduledTimers();

      const answeredAtMs =
        resolution.reason === 'expired'
          ? startInfo.startedAtMs + startInfo.timeLimitMs + 1
          : startInfo.startedAtMs + resolution.responseTimeMs;

      const result = submitRoundAnswer({
        session: sessionRef.current,
        questionToken: expectedToken,
        selectedAnswer: optionValue,
        questionStartedAtMs: startInfo.startedAtMs,
        answeredAtMs,
      });

      if (!result.answerRecord) {
        return;
      }

      if (result.answerRecord.outcome === 'correct') {
        soundEngine.playCorrect(soundEnabled);
      } else if (result.answerRecord.outcome === 'wrong') {
        soundEngine.playWrong(soundEnabled);
      } else {
        soundEngine.playTimeout(soundEnabled);
      }

      sessionRef.current = result.nextSession;
      setSession(result.nextSession);
      setFeedback({
        record: result.answerRecord,
        selectedAnswer: result.answerRecord.selectedAnswer,
      });
      setPhase('feedback');

      const delay =
        result.answerRecord.outcome === 'correct'
          ? FEEDBACK_DELAY_CORRECT_MS
          : FEEDBACK_DELAY_REVIEW_MS;
      scheduleFeedbackAdvance(result.nextSession, result.isRoundFinished, delay);
    },
    [clearScheduledTimers, currentQuestionToken, getTimer, scheduleFeedbackAdvance, soundEnabled],
  );

  // Mantém marcador de sessão aberta em localStorage para detectar fechamento/recarregamento
  useEffect(() => {
    if (phase === 'interrupted' || completedRef.current) {
      return;
    }
    setActiveRoundMarker({
      roundId: session.roundId,
      moduleId: module.id,
      level,
      questionIndex: session.currentIndex,
      startedAt: session.startedAt,
    });
  }, [level, module.id, phase, session.currentIndex, session.roundId, session.startedAt]);

  // Contagem preparatória breve antes da 1ª pergunta
  useEffect(() => {
    if (phase !== 'countdown') {
      return;
    }
    const timer = window.setTimeout(() => {
      if (countdownValue <= 1) {
        setPhase('active');
      } else {
        setCountdownValue((prev) => prev - 1);
      }
    }, 450);

    return () => {
      window.clearTimeout(timer);
    };
  }, [phase, countdownValue]);

  // Cronômetro monotônico definitivo por pergunta (inicia apenas após pintura visual)
  useEffect(() => {
    if (phase !== 'active' || !currentQuestionToken || interruptedRef.current) {
      return;
    }

    let cancelled = false;
    const timer = getTimer();

    const startRafId = window.requestAnimationFrame(() => {
      if (cancelled || interruptedRef.current) {
        return;
      }

      timer.startQuestion(currentQuestionToken, timeLimitMs);
      setDisplayTenths(Math.ceil(timeLimitMs / 100));

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = 'scaleX(1)';
      }

      const scheduleSentinel = () => {
        if (cancelled || interruptedRef.current) {
          return;
        }
        const remaining = timer.getRemainingMs(currentQuestionToken);
        if (remaining <= 0) {
          handleTimeout(currentQuestionToken);
          return;
        }
        timeoutIdRef.current = window.setTimeout(
          scheduleSentinel,
          Math.max(1, Math.ceil(remaining)),
        );
      };

      const tickVisual = () => {
        if (cancelled || interruptedRef.current) {
          return;
        }
        const remaining = timer.getRemainingMs(currentQuestionToken);
        const ratio = timeLimitMs > 0 ? Math.max(0, Math.min(1, remaining / timeLimitMs)) : 0;

        if (progressBarRef.current) {
          progressBarRef.current.style.transform = `scaleX(${ratio})`;
        }

        const tenths = Math.ceil(remaining / 100);
        setDisplayTenths((prev) => (prev !== tenths ? tenths : prev));

        if (remaining <= 0) {
          handleTimeout(currentQuestionToken);
          return;
        }

        rafIdRef.current = window.requestAnimationFrame(tickVisual);
      };

      scheduleSentinel();
      rafIdRef.current = window.requestAnimationFrame(tickVisual);
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(startRafId);
      timer.invalidate();
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (timeoutIdRef.current !== null) {
        window.clearTimeout(timeoutIdRef.current);
        timeoutIdRef.current = null;
      }
    };
  }, [phase, currentQuestionToken, timeLimitMs, getTimer, handleTimeout]);

  // Política de interrupção: detectar saída/suspensão + retomada sem permitir pausa gratuita
  useEffect(() => {
    const tracker = getInterruptionTracker();

    const handleVisibilityChange = () => {
      if (completedRef.current || interruptedRef.current) {
        return;
      }
      if (document.visibilityState === 'hidden') {
        tracker.markHidden(Date.now());
        getTimer().invalidate();
        clearScheduledTimers();
        return;
      }
      if (document.visibilityState === 'visible') {
        const resume = tracker.evaluateResume(Date.now());
        if (resume.shouldDiscardRound) {
          discardAsInterrupted(resume.reason);
        }
      }
    };

    const handleFreeze = () => {
      if (completedRef.current || interruptedRef.current) {
        return;
      }
      tracker.markHidden(Date.now());
      getTimer().invalidate();
      clearScheduledTimers();
    };

    const handleResume = () => {
      if (completedRef.current || interruptedRef.current) {
        return;
      }
      const resume = tracker.evaluateResume(Date.now());
      if (resume.shouldDiscardRound) {
        discardAsInterrupted(resume.reason);
      }
    };

    const handleUnload = () => {
      if (!completedRef.current && !interruptedRef.current) {
        recordInterruptionDiagnostic({
          reason: 'page_unload',
          moduleId: module.id,
          level,
          questionIndex: sessionRef.current.currentIndex,
        });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('freeze', handleFreeze);
    document.addEventListener('resume', handleResume);
    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('freeze', handleFreeze);
      document.removeEventListener('resume', handleResume);
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [
    clearScheduledTimers,
    discardAsInterrupted,
    getInterruptionTracker,
    getTimer,
    level,
    module.id,
  ]);

  useEffect(() => {
    const timer = getTimer();
    const tracker = getInterruptionTracker();
    return () => {
      clearScheduledTimers();
      timer.invalidate();
      tracker.reset();
    };
  }, [clearScheduledTimers, getInterruptionTracker, getTimer]);

  if (phase === 'interrupted') {
    return (
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col items-center justify-center gap-5 px-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-amber-100 text-amber-600 shadow-md">
          <AlertTriangle className="h-10 w-10" />
        </div>
        <h1 className="font-display text-3xl font-bold text-slate-900">
          Treino interrompido
        </h1>
        <p className="text-base font-bold leading-relaxed text-slate-600">
          Você saiu da tela durante a rodada. Para manter o desafio justo, o treino precisa começar
          novamente do início.
        </p>
        <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-extrabold text-emerald-800">
          Esta rodada foi descartada e todo o seu histórico anterior continua salvo!
        </p>
        <div className="mt-2 flex w-full flex-col gap-3">
          <ActionButton
            variant="success"
            size="xl"
            fullWidth
            onClick={onRestartAfterInterruption}
          >
            <RotateCcw className="h-5 w-5" />
            <span>Começar nova rodada</span>
          </ActionButton>
          <ActionButton variant="secondary" size="lg" fullWidth onClick={onAbortRound}>
            <Home className="h-5 w-5" />
            <span>Voltar para seleção</span>
          </ActionButton>
        </div>
      </div>
    );
  }

  if (phase === 'countdown') {
    return (
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col items-center justify-center gap-6 px-6 text-center">
        <LevelBadge level={level} />
        <h1 className="font-display text-3xl font-bold text-slate-900">
          Prepare-se para a {module.name}!
        </h1>
        <div className="flex h-36 w-36 items-center justify-center rounded-full border-8 border-blue-200 bg-blue-600 font-display text-7xl font-bold text-white shadow-xl shadow-blue-600/25">
          {countdownValue}
        </div>
        <p className="text-base font-bold text-slate-600">
          São {questions.length} perguntas. Toque na resposta certa o mais rápido que puder!
        </p>
        <ActionButton variant="secondary" size="md" onClick={() => setPhase('active')}>
          Começar agora
        </ActionButton>
      </div>
    );
  }

  const displayedIndex = Math.min(
    questions.length,
    phase === 'feedback' ? session.currentIndex : session.currentIndex + 1,
  );
  const shownQuestion =
    phase === 'feedback' && session.answers.length > 0
      ? session.questions[session.currentIndex - 1]
      : currentQuestion;

  const remainingSeconds = (displayTenths / 10).toFixed(1).replace('.', ',');
  const ratioApprox = timeLimitMs > 0 ? (displayTenths * 100) / timeLimitMs : 0;
  const barColorClass =
    ratioApprox > 0.5
      ? 'bg-emerald-500'
      : ratioApprox > 0.25
        ? 'bg-amber-400'
        : 'bg-rose-500';
  const timeTextColor =
    ratioApprox > 0.5
      ? 'text-emerald-700'
      : ratioApprox > 0.25
        ? 'text-amber-700'
        : 'text-rose-600';

  return (
    <div className="mx-auto flex h-[100dvh] w-full max-w-lg flex-col justify-between overflow-hidden px-4 pb-4 pt-3 safe-pt safe-pb">
      {/* Barra superior compacta */}
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-xl bg-blue-100 px-3 py-1 font-display text-base font-bold text-blue-900 tabular-nums-strict">
              {displayedIndex} / {questions.length}
            </span>
            <LevelBadge level={level} compact />
          </div>

          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1 rounded-xl bg-amber-100 px-2.5 py-1 text-sm font-extrabold text-amber-900 tabular-nums-strict"
              title="Sequência atual de acertos"
            >
              <Flame className="h-4 w-4 text-orange-500" fill="currentColor" />
              {currentStreak}
            </span>
            <button
              type="button"
              onClick={() => setShowExitConfirm(true)}
              aria-label="Sair do treinamento"
              className="touch-target flex h-10 w-10 items-center justify-center rounded-xl border-2 border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Barra de progresso das 30 perguntas */}
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-blue-600 transition-all duration-200"
            style={{ width: `${(displayedIndex / questions.length) * 100}%` }}
          />
        </div>

        {/* Cronômetro visual da pergunta */}
        <div className="flex items-center gap-3 rounded-2xl border-2 border-slate-200 bg-white px-3 py-2 shadow-xs">
          <Clock className={`h-5 w-5 shrink-0 ${timeTextColor}`} />
          <div className="h-3.5 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div
              ref={progressBarRef}
              className={`h-full w-full origin-left rounded-full transition-colors duration-150 ${barColorClass}`}
              style={{ transform: 'scaleX(1)' }}
            />
          </div>
          <span
            className={`min-w-[48px] text-right font-display text-lg font-bold tabular-nums-strict ${timeTextColor}`}
          >
            {remainingSeconds}s
          </span>
        </div>
      </header>

      {/* Cartão da conta matemática */}
      <main className="my-2 flex flex-1 flex-col items-center justify-center">
        {shownQuestion && (
          <div className="flex w-full flex-col items-center justify-center rounded-3xl border-2 border-blue-200 bg-white px-4 py-6 shadow-lg shadow-blue-900/5 sm:py-8">
            <p className="text-xs font-extrabold uppercase tracking-wider text-blue-600">
              Pergunta {displayedIndex} de {questions.length}
            </p>
            <p className="mt-1 font-display text-5xl font-bold tracking-tight text-slate-900 sm:text-6xl">
              {shownQuestion.prompt} = ?
            </p>

            {/* Feedback visual imediato */}
            <div className="mt-3 flex min-h-[32px] items-center justify-center">
              {phase === 'feedback' && feedback && (
                <>
                  {feedback.record.outcome === 'correct' && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3.5 py-1 text-sm font-extrabold text-emerald-800">
                      <CheckCircle2 className="h-4 w-4" />
                      {POSITIVE_MESSAGES[feedback.record.questionIndex % POSITIVE_MESSAGES.length]}{' '}
                      ({(feedback.record.responseTimeMs / 1000).toFixed(1)}s)
                    </span>
                  )}
                  {feedback.record.outcome === 'wrong' && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3.5 py-1 text-sm font-extrabold text-rose-800">
                      <XCircle className="h-4 w-4" />
                      Quase! A resposta certa é {shownQuestion.correctAnswer}
                    </span>
                  )}
                  {feedback.record.outcome === 'timeout' && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3.5 py-1 text-sm font-extrabold text-amber-900">
                      <Clock className="h-4 w-4" />
                      Tempo esgotado! Resposta certa: {shownQuestion.correctAnswer}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Grade 2x2 de 4 alternativas táteis */}
      <section aria-label="Alternativas de resposta" className="grid grid-cols-2 gap-3">
        {shownQuestion?.options.map((optionValue) => {
          const isFeedback = phase === 'feedback' && feedback !== null;
          const isCorrectOption = optionValue === shownQuestion.correctAnswer;
          const isChosen = isFeedback && feedback.selectedAnswer === optionValue;

          let buttonStyle =
            'bg-white hover:bg-blue-50 active:bg-blue-100 text-slate-900 border-2 border-blue-200 border-b-[5px] border-b-blue-300 active:border-b-2 active:translate-y-0.5';

          if (isFeedback) {
            if (isCorrectOption) {
              buttonStyle =
                'bg-emerald-500 text-white border-2 border-emerald-600 border-b-[5px] border-b-emerald-700 shadow-lg shadow-emerald-500/25';
            } else if (isChosen) {
              buttonStyle =
                'bg-rose-500 text-white border-2 border-rose-600 border-b-[5px] border-b-rose-700';
            } else {
              buttonStyle =
                'bg-slate-100 text-slate-400 border-2 border-slate-200 opacity-70';
            }
          }

          return (
            <button
              key={optionValue}
              type="button"
              disabled={isFeedback}
              onClick={() => handleSelectOption(optionValue)}
              className={[
                'touch-target flex min-h-[78px] items-center justify-center rounded-3xl font-display text-4xl font-bold tabular-nums-strict transition-all duration-100 sm:min-h-[88px]',
                'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-400',
                buttonStyle,
              ].join(' ')}
            >
              {optionValue}
            </button>
          );
        })}
      </section>

      <ConfirmModal
        open={showExitConfirm}
        title="Sair da rodada?"
        description="Esta rodada em andamento será descartada, mas suas rodadas já concluídas continuam salvas."
        confirmLabel="Sim, sair"
        cancelLabel="Continuar jogando"
        onConfirm={() => {
          interruptedRef.current = true;
          getTimer().invalidate();
          getInterruptionTracker().reset();
          clearScheduledTimers();
          clearActiveRoundMarker();
          recordInterruptionDiagnostic({
            reason: 'user_exit',
            moduleId: module.id,
            level,
            questionIndex: sessionRef.current.currentIndex,
          });
          setShowExitConfirm(false);
          onAbortRound();
        }}
        onCancel={() => setShowExitConfirm(false)}
      />
    </div>
  );
}
