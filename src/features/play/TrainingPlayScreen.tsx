import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Flame,
  Home,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionButton } from '../../components/ui/ActionButton';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { LevelBadge } from '../../components/ui/LevelBadge';
import { soundEngine } from '../../core/audio/soundEngine';
import { monotonicClock } from '../../core/clock';
import { getConcentrationIndicator } from '../../core/concentration';
import {
  createInterruptionTracker,
  type InterruptionTracker,
} from '../../core/interruptionPolicy';
import { getModalityConfig } from '../../core/modalities';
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
  TrainingModality,
  TrainingQuestion,
} from '../../core/types';

export interface TrainingPlayScreenProps {
  roundId: string;
  module: MathModuleDefinition;
  modality?: TrainingModality;
  level: LevelNumber;
  timeLimitMs: number;
  questions: TrainingQuestion[];
  nextAchievementTitle?: string;
  nextLevelLabel?: string;
  soundEnabled: boolean;
  reducedMotion: boolean;
  clock?: ClockType;
  onCompleteRound: (
    answers: readonly AnswerRecord[],
    startedAt: number,
    completedAt: number,
  ) => void;
  onAbortRound: () => void;
  onExitToLanding?: () => void;
  onRestartRound?: () => void;
  onRestartAfterInterruption: () => void;
}

type PlayPhase = 'countdown' | 'active' | 'paused' | 'feedback' | 'interrupted';
type ActiveConfirmModal = 'none' | 'exit' | 'restart';

interface FeedbackState {
  record: AnswerRecord;
  selectedAnswer: number | null;
}

const FEEDBACK_DELAY_CORRECT_MS = 450;
const FEEDBACK_DELAY_REVIEW_MS = 800;
const POSITIVE_MESSAGES = [
  'Acertou!',
  'Mandou bem!',
  'Excelente!',
  'Muito bem!',
] as const;

export function TrainingPlayScreen({
  roundId,
  module,
  modality = 'normal',
  level,
  timeLimitMs,
  questions,
  nextAchievementTitle,
  nextLevelLabel,
  soundEnabled,
  reducedMotion,
  clock = monotonicClock,
  onCompleteRound,
  onAbortRound,
  onExitToLanding,
  onRestartRound,
  onRestartAfterInterruption,
}: TrainingPlayScreenProps) {
  const [session, setSession] = useState<ActiveRoundSession>(() =>
    createRoundSession({
      roundId,
      module,
      modality,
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
  const [activeModal, setActiveModal] = useState<ActiveConfirmModal>('none');

  const modalityConfig = getModalityConfig(modality);

  const sessionRef = useRef<ActiveRoundSession>(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const phaseRef = useRef<PlayPhase>(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const timerRef = useRef<QuestionTimer | null>(null);
  const interruptionTrackerRef = useRef<InterruptionTracker | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const timeoutIdRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef<boolean>(false);
  const interruptedRef = useRef<boolean>(false);
  const pausedByModalRef = useRef<boolean>(false);
  const pendingFeedbackAdvanceRef = useRef<{
    nextSession: ActiveRoundSession;
    isFinished: boolean;
  } | null>(null);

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

  const { currentStreak, correctCountSoFar } = useMemo(() => {
    let streak = 0;
    let countingStreak = true;
    let correct = 0;
    for (let i = session.answers.length - 1; i >= 0; i--) {
      if (session.answers[i].outcome === 'correct') {
        correct += 1;
        if (countingStreak) {
          streak += 1;
        }
      } else {
        countingStreak = false;
      }
    }
    return { currentStreak: streak, correctCountSoFar: correct };
  }, [session.answers]);

  const concentration = useMemo(
    () =>
      getConcentrationIndicator({
        answeredCount: session.answers.length,
        totalQuestions: questions.length,
        currentStreak,
      }),
    [currentStreak, questions.length, session.answers.length],
  );

  const clearCountdownLoops = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (timeoutIdRef.current !== null) {
      window.clearTimeout(timeoutIdRef.current);
      timeoutIdRef.current = null;
    }
  }, []);

  const clearScheduledTimers = useCallback(() => {
    clearCountdownLoops();
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
  }, [clearCountdownLoops]);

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
        modality,
        level,
        questionIndex: sessionRef.current.currentIndex,
      });

      pausedByModalRef.current = false;
      pendingFeedbackAdvanceRef.current = null;
      setActiveModal('none');
      phaseRef.current = 'interrupted';
      setPhase('interrupted');
    },
    [clearScheduledTimers, getInterruptionTracker, getTimer, level, modality, module.id],
  );

  const scheduleFeedbackAdvance = useCallback(
    (nextSession: ActiveRoundSession, isFinished: boolean, delayMs: number) => {
      pendingFeedbackAdvanceRef.current = { nextSession, isFinished };
      const advance = () => {
        if (interruptedRef.current) {
          pendingFeedbackAdvanceRef.current = null;
          return;
        }
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          feedbackTimerRef.current = window.setTimeout(advance, 120);
          return;
        }
        pendingFeedbackAdvanceRef.current = null;
        feedbackTimerRef.current = null;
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
        phaseRef.current = 'active';
        setPhase('active');
      };

      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      feedbackTimerRef.current = window.setTimeout(advance, delayMs);
    },
    [onCompleteRound],
  );

  const handleTimeout = useCallback(
    (expectedToken: string) => {
      if (
        interruptedRef.current ||
        completedRef.current ||
        phaseRef.current === 'paused'
      ) {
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
      phaseRef.current = 'feedback';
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
      if (
        interruptedRef.current ||
        completedRef.current ||
        phaseRef.current !== 'active'
      ) {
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
          ? startInfo.timeLimitMs + 1
          : resolution.responseTimeMs;

      const result = submitRoundAnswer({
        session: sessionRef.current,
        questionToken: expectedToken,
        selectedAnswer: optionValue,
        questionStartedAtMs: 0,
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
      phaseRef.current = 'feedback';
      setPhase('feedback');

      const delay =
        result.answerRecord.outcome === 'correct'
          ? FEEDBACK_DELAY_CORRECT_MS
          : FEEDBACK_DELAY_REVIEW_MS;
      scheduleFeedbackAdvance(result.nextSession, result.isRoundFinished, delay);
    },
    [clearScheduledTimers, currentQuestionToken, getTimer, scheduleFeedbackAdvance, soundEnabled],
  );

  const pauseActiveQuestion = useCallback((): boolean => {
    if (
      interruptedRef.current ||
      completedRef.current ||
      phaseRef.current !== 'active' ||
      !currentQuestionToken
    ) {
      return false;
    }

    const timer = getTimer();
    const activeInfo = timer.getActiveStartInfo();
    if (!activeInfo || activeInfo.token !== currentQuestionToken) {
      timer.startQuestion(currentQuestionToken, timeLimitMs);
    }

    const pauseResult = timer.pause(currentQuestionToken);
    if (!pauseResult.paused) {
      if (pauseResult.remainingMs <= 0) {
        handleTimeout(currentQuestionToken);
      }
      return false;
    }

    clearCountdownLoops();
    const frozenTenths = Math.ceil(pauseResult.remainingMs / 100);
    setDisplayTenths(frozenTenths);
    if (progressBarRef.current) {
      const ratio =
        timeLimitMs > 0
          ? Math.max(0, Math.min(1, pauseResult.remainingMs / timeLimitMs))
          : 0;
      progressBarRef.current.style.transform = `scaleX(${ratio})`;
    }

    phaseRef.current = 'paused';
    setPhase('paused');
    return true;
  }, [clearCountdownLoops, currentQuestionToken, getTimer, handleTimeout, timeLimitMs]);

  const handleResumeTraining = useCallback(() => {
    if (
      interruptedRef.current ||
      completedRef.current ||
      phaseRef.current !== 'paused' ||
      !currentQuestionToken
    ) {
      return;
    }

    const timer = getTimer();
    const resumeResult = timer.resume(currentQuestionToken);
    if (!resumeResult.resumed) {
      return;
    }

    setDisplayTenths(Math.ceil(resumeResult.remainingMs / 100));
    phaseRef.current = 'active';
    setPhase('active');
  }, [currentQuestionToken, getTimer]);

  const handleOpenConfirmModal = useCallback(
    (targetModal: 'exit' | 'restart') => {
      if (phaseRef.current === 'active') {
        const pausedNow = pauseActiveQuestion();
        pausedByModalRef.current = pausedNow;
      } else {
        pausedByModalRef.current = false;
        if (phaseRef.current === 'feedback' && feedbackTimerRef.current !== null) {
          window.clearTimeout(feedbackTimerRef.current);
          feedbackTimerRef.current = null;
        }
      }
      setActiveModal(targetModal);
    },
    [pauseActiveQuestion],
  );

  const handleCancelConfirmModal = useCallback(() => {
    const shouldResume = pausedByModalRef.current;
    const pendingFeedback = pendingFeedbackAdvanceRef.current;
    pausedByModalRef.current = false;
    setActiveModal('none');
    if (shouldResume) {
      handleResumeTraining();
    } else if (phaseRef.current === 'feedback' && pendingFeedback) {
      scheduleFeedbackAdvance(
        pendingFeedback.nextSession,
        pendingFeedback.isFinished,
        250,
      );
    }
  }, [handleResumeTraining, scheduleFeedbackAdvance]);

  const handleConfirmExit = useCallback(() => {
    pausedByModalRef.current = false;
    pendingFeedbackAdvanceRef.current = null;
    interruptedRef.current = true;
    getTimer().invalidate();
    getInterruptionTracker().reset();
    clearScheduledTimers();
    clearActiveRoundMarker();
    recordInterruptionDiagnostic({
      reason: 'user_exit',
      moduleId: module.id,
      modality,
      level,
      questionIndex: sessionRef.current.currentIndex,
    });
    setActiveModal('none');
    if (onExitToLanding) {
      onExitToLanding();
    } else {
      onAbortRound();
    }
  }, [
    clearScheduledTimers,
    getInterruptionTracker,
    getTimer,
    level,
    modality,
    module.id,
    onAbortRound,
    onExitToLanding,
  ]);

  const handleConfirmRestart = useCallback(() => {
    pausedByModalRef.current = false;
    pendingFeedbackAdvanceRef.current = null;
    interruptedRef.current = true;
    getTimer().invalidate();
    getInterruptionTracker().reset();
    clearScheduledTimers();
    clearActiveRoundMarker();
    setActiveModal('none');
    if (onRestartRound) {
      onRestartRound();
    } else {
      onRestartAfterInterruption();
    }
  }, [
    clearScheduledTimers,
    getInterruptionTracker,
    getTimer,
    onRestartAfterInterruption,
    onRestartRound,
  ]);

  // Mantém marcador de sessão aberta em localStorage para detectar fechamento/recarregamento
  useEffect(() => {
    if (phase === 'interrupted' || completedRef.current) {
      return;
    }
    setActiveRoundMarker({
      roundId: session.roundId,
      moduleId: module.id,
      modality,
      level,
      questionIndex: session.currentIndex,
      startedAt: session.startedAt,
    });
  }, [level, modality, module.id, phase, session.currentIndex, session.roundId, session.startedAt]);

  // Contagem preparatória breve antes da 1ª pergunta
  useEffect(() => {
    if (phase !== 'countdown' || activeModal !== 'none') {
      return;
    }
    const timer = window.setTimeout(() => {
      if (countdownValue <= 1) {
        phaseRef.current = 'active';
        setPhase('active');
      } else {
        setCountdownValue((prev) => prev - 1);
      }
    }, 450);

    return () => {
      window.clearTimeout(timer);
    };
  }, [phase, countdownValue, activeModal]);

  // Cronômetro monotônico definitivo por pergunta (inicia apenas após pintura visual
  // e preserva o tempo restante exato ao retomar de uma pausa)
  useEffect(() => {
    if (phase !== 'active' || !currentQuestionToken || interruptedRef.current) {
      return;
    }

    let cancelled = false;
    const timer = getTimer();

    const startRafId = window.requestAnimationFrame(() => {
      if (cancelled || interruptedRef.current || phaseRef.current !== 'active') {
        return;
      }

      const activeInfo = timer.getActiveStartInfo();
      if (!activeInfo || activeInfo.token !== currentQuestionToken) {
        timer.startQuestion(currentQuestionToken, timeLimitMs);
      }

      const initialRemaining = timer.getRemainingMs(currentQuestionToken);
      setDisplayTenths(Math.ceil(initialRemaining / 100));

      if (progressBarRef.current) {
        const ratio =
          timeLimitMs > 0 ? Math.max(0, Math.min(1, initialRemaining / timeLimitMs)) : 0;
        progressBarRef.current.style.transform = `scaleX(${ratio})`;
      }

      const scheduleSentinel = () => {
        if (cancelled || interruptedRef.current || phaseRef.current !== 'active') {
          return;
        }
        if (timeoutIdRef.current !== null) {
          window.clearTimeout(timeoutIdRef.current);
          timeoutIdRef.current = null;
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
        if (cancelled || interruptedRef.current || phaseRef.current !== 'active') {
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
      if (!timer.isPaused()) {
        timer.invalidate();
      }
      clearCountdownLoops();
    };
  }, [phase, currentQuestionToken, timeLimitMs, getTimer, handleTimeout, clearCountdownLoops]);

  // Política de interrupção: detectar saída/suspensão + retomada quando não houver pausa explícita
  useEffect(() => {
    const tracker = getInterruptionTracker();

    const handleVisibilityChange = () => {
      if (
        completedRef.current ||
        interruptedRef.current ||
        phaseRef.current === 'paused'
      ) {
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
      if (
        completedRef.current ||
        interruptedRef.current ||
        phaseRef.current === 'paused'
      ) {
        return;
      }
      tracker.markHidden(Date.now());
      getTimer().invalidate();
      clearScheduledTimers();
    };

    const handleResume = () => {
      if (
        completedRef.current ||
        interruptedRef.current ||
        phaseRef.current === 'paused'
      ) {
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
          modality,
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
    modality,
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
          Você saiu da tela sem usar o botão Pausar. Para manter o desafio justo, a rodada precisa
          começar novamente do início.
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
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col items-center justify-center gap-5 px-6 text-center">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="rounded-full bg-[#2457D6]/10 px-3 py-1 text-xs font-extrabold uppercase text-[#2457D6]">
            Modo {modalityConfig.name}
          </span>
          <LevelBadge level={level} />
        </div>
        <h1 className="font-display text-3xl font-bold text-slate-900">
          Prepare-se para a {module.name}!
        </h1>
        <div className="flex h-32 w-32 items-center justify-center rounded-full border-8 border-blue-200 bg-blue-600 font-display text-7xl font-bold text-white shadow-xl shadow-blue-600/25">
          {countdownValue}
        </div>
        <p className="max-w-sm text-sm font-bold text-slate-600">
          Meta do nível: <strong className="text-slate-900">30 perguntas, 30 acertos no prazo</strong>
          . Se precisar parar por um instante, use o botão Pausar.
        </p>
        <ActionButton
          variant="secondary"
          size="md"
          onClick={() => {
            phaseRef.current = 'active';
            setPhase('active');
          }}
        >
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

  const isPaused = phase === 'paused';
  const remainingSeconds = (displayTenths / 10).toFixed(1).replace('.', ',');
  const ratioApprox = timeLimitMs > 0 ? (displayTenths * 100) / timeLimitMs : 0;
  const barColorClass = isPaused
    ? 'bg-slate-400'
    : ratioApprox > 0.5
      ? 'bg-emerald-500'
      : ratioApprox > 0.25
        ? 'bg-amber-400'
        : 'bg-rose-500';
  const timeTextColor = isPaused
    ? 'text-slate-600'
    : ratioApprox > 0.5
      ? 'text-emerald-700'
      : ratioApprox > 0.25
        ? 'text-amber-700'
        : 'text-rose-600';

  return (
    <div className="mx-auto flex h-[100dvh] w-full max-w-lg flex-col justify-between overflow-hidden px-4 pb-3 pt-2.5 safe-pt safe-pb">
      {/* Barra superior com informações da rodada e controles */}
      <header className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="rounded-xl bg-blue-100 px-2.5 py-1 font-display text-sm font-bold text-blue-900 tabular-nums-strict">
              {displayedIndex} / {questions.length}
            </span>
            <span className="hidden rounded-full bg-slate-200/80 px-2 py-0.5 text-[11px] font-extrabold text-slate-700 sm:inline-block">
              {modalityConfig.name}
            </span>
            <LevelBadge level={level} compact />
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={phase !== 'active' && phase !== 'paused'}
              onClick={() => {
                if (phase === 'paused') {
                  handleResumeTraining();
                } else {
                  pauseActiveQuestion();
                }
              }}
              aria-label={isPaused ? 'Continuar rodada' : 'Pausar rodada'}
              className="touch-target inline-flex h-10 items-center gap-1 rounded-xl border-2 border-[#2457D6]/25 bg-blue-50 px-2.5 text-xs font-extrabold text-[#1B42A8] hover:bg-blue-100 disabled:opacity-45"
            >
              {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              <span>{isPaused ? 'Retomar' : 'Pausar'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenConfirmModal('restart')}
              aria-label="Reiniciar rodada"
              title="Reiniciar rodada"
              className="touch-target flex h-10 w-10 items-center justify-center rounded-xl border-2 border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => handleOpenConfirmModal('exit')}
              aria-label="Sair para a página inicial"
              title="Voltar à página inicial"
              className="touch-target flex h-10 w-10 items-center justify-center rounded-xl border-2 border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            >
              <Home className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Barra de progresso das 30 perguntas */}
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-[#2457D6] transition-all duration-200"
            style={{ width: `${(displayedIndex / questions.length) * 100}%` }}
          />
        </div>

        {/* Indicadores discretos de concentração, acertos e metas (sem cobrir alternativas) */}
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-xl bg-white/85 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 border border-slate-200/80">
          <span className="inline-flex items-center gap-1 text-[#1B42A8]">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#FF8738]" />
            <span>{concentration.message}</span>
          </span>
          <div className="flex items-center gap-2 tabular-nums-strict">
            <span className="text-emerald-700 font-extrabold">
              Acertos: {correctCountSoFar}/30
            </span>
            <span
              className="inline-flex items-center gap-0.5 text-amber-800"
              title="Sequência atual de acertos"
            >
              <Flame className="h-3.5 w-3.5 text-orange-500" fill="currentColor" />
              {currentStreak}
            </span>
          </div>
        </div>

        {/* Cronômetro visual da pergunta */}
        <div className="flex items-center gap-2.5 rounded-2xl border-2 border-slate-200 bg-white px-3 py-1.5 shadow-xs">
          <Clock className={`h-4 w-4 shrink-0 ${timeTextColor}`} />
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div
              ref={progressBarRef}
              className={`h-full w-full origin-left rounded-full transition-colors duration-150 ${barColorClass}`}
              style={{ transform: 'scaleX(1)' }}
            />
          </div>
          <span
            className={`min-w-[46px] text-right font-display text-base font-bold tabular-nums-strict ${timeTextColor}`}
          >
            {remainingSeconds}s
          </span>
        </div>
      </header>

      {/* Área central: tela simples de pausa OU cartão da multiplicação */}
      <main className="my-1.5 flex flex-1 flex-col items-center justify-center">
        {isPaused ? (
          <div
            role="region"
            aria-label="Treinamento pausado"
            className="flex w-full flex-col items-center justify-center gap-3 rounded-3xl border-2 border-[#2457D6]/30 bg-white px-5 py-6 text-center shadow-lg"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-[#2457D6]">
              <Pause className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900">
                Treinamento pausado
              </h2>
              <p className="mt-1 text-xs font-bold text-slate-600">
                Pergunta {displayedIndex} de {questions.length} preservada • Tempo restante:{' '}
                <strong className="text-[#2457D6]">{remainingSeconds}s</strong>
              </p>
              <p className="mt-1 text-xs font-semibold text-emerald-700">
                Descanse o quanto precisar — seu tempo está congelado.
              </p>
            </div>
            <ActionButton
              variant="success"
              size="lg"
              fullWidth
              onClick={handleResumeTraining}
            >
              <Play className="h-5 w-5" fill="currentColor" />
              <span>Continuar treinamento</span>
            </ActionButton>
            <div className="grid w-full grid-cols-2 gap-2">
              <ActionButton
                variant="secondary"
                size="md"
                onClick={() => handleOpenConfirmModal('restart')}
              >
                <RotateCcw className="h-4 w-4" />
                <span className="text-xs">Reiniciar</span>
              </ActionButton>
              <ActionButton
                variant="secondary"
                size="md"
                onClick={() => handleOpenConfirmModal('exit')}
              >
                <Home className="h-4 w-4" />
                <span className="text-xs">Página inicial</span>
              </ActionButton>
            </div>
          </div>
        ) : (
          shownQuestion && (
            <div className="flex w-full flex-col items-center justify-center rounded-3xl border-2 border-blue-200 bg-white px-4 py-4 shadow-lg shadow-blue-900/5 sm:py-6">
              <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-extrabold text-slate-500">
                <span className="uppercase tracking-wider text-blue-600">
                  Pergunta {displayedIndex} de {questions.length}
                </span>
                <span>•</span>
                <span>Concluídas: {session.answers.length}/30</span>
                <span>•</span>
                <span>Meta: 30/30</span>
              </div>

              <p className="mt-1 font-display text-5xl font-bold tracking-tight text-slate-900 sm:text-6xl">
                {shownQuestion.prompt} = ?
              </p>

              {/* Feedback visual imediato ou próxima conquista */}
              <div className="mt-2.5 flex min-h-[30px] items-center justify-center">
                {phase === 'feedback' && feedback ? (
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
                ) : (
                  (nextAchievementTitle || nextLevelLabel) && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-600">
                      <Award className="h-3.5 w-3.5 shrink-0 text-[#8B5CF6]" />
                      <span className="truncate max-w-[260px]">
                        {nextAchievementTitle
                          ? `Próxima conquista: ${nextAchievementTitle}`
                          : `Meta: ${nextLevelLabel}`}
                      </span>
                    </span>
                  )
                )}
              </div>
            </div>
          )
        )}
      </main>

      {/* Grade 2x2 de 4 alternativas táteis (sempre bloqueadas quando pausado ou em feedback) */}
      <section aria-label="Alternativas de resposta" className="grid grid-cols-2 gap-2.5">
        {shownQuestion?.options.map((optionValue) => {
          const isFeedback = phase === 'feedback' && feedback !== null;
          const isLocked = phase !== 'active';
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
          } else if (isPaused) {
            buttonStyle =
              'bg-slate-100 text-slate-400 border-2 border-slate-200 opacity-60 cursor-not-allowed';
          }

          return (
            <button
              key={optionValue}
              type="button"
              disabled={isLocked}
              onClick={() => handleSelectOption(optionValue)}
              className={[
                'touch-target flex min-h-[74px] items-center justify-center rounded-3xl font-display text-4xl font-bold tabular-nums-strict transition-all duration-100 sm:min-h-[88px]',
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
        open={activeModal === 'exit'}
        title="Sair da rodada?"
        description="Você deseja sair desta rodada? O progresso desta rodada será perdido."
        confirmLabel="Sair para a página inicial"
        cancelLabel="Continuar treinando"
        confirmVariant="danger"
        onConfirm={handleConfirmExit}
        onCancel={handleCancelConfirmModal}
      />

      <ConfirmModal
        open={activeModal === 'restart'}
        title="Reiniciar rodada?"
        description={`Uma nova sequência de 30 perguntas será gerada no modo ${modalityConfig.name} (${level}º nível). Seu histórico, estatísticas e conquistas anteriores permanecem salvos.`}
        confirmLabel="Reiniciar rodada"
        cancelLabel="Continuar treinando"
        confirmVariant="warning"
        onConfirm={handleConfirmRestart}
        onCancel={handleCancelConfirmModal}
      />
    </div>
  );
}
