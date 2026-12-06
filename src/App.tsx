import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdultSupportSummaryModal } from './components/ui/AdultSupportSummaryModal';
import { BottomNav, type NavTab } from './components/ui/BottomNav';
import { getUpcomingAchievementForLevel } from './core/achievements';
import { soundEngine } from './core/audio/soundEngine';
import { buildLearningMap } from './core/learningMap';
import { getLevelConfig, getNextLevelTargetLabel } from './core/levels';
import type { AdultSupportSummary } from './core/mathCoach';
import { getModalityProgress, isValidModality } from './core/modalities';
import {
  createReinforcementPlan,
  type ReinforcementPlan,
  type ReinforcementTarget,
} from './core/reinforcement';
import { calculateRoundSummary } from './core/scoring';
import {
  clearActiveRoundMarker,
  getInterruptionDiagnostics,
  peekActiveRoundMarker,
  recordInterruptionDiagnostic,
} from './core/storage/localPrefs';
import {
  getCoachMemory,
  getFactStats,
  getFactStatsMap,
  getProfile,
  getReinforcementSessions,
  getRounds,
  requestPersistentStorage,
  resetProgress,
  saveCompletedRound,
  saveReinforcementSession,
  updateSelectedModality,
  updateSettings,
} from './core/storage/repository';
import type {
  AnswerRecord,
  FactCoachMemoryRecord,
  FactStatRecord,
  InterventionLevel,
  LevelNumber,
  MathModuleDefinition,
  MathModuleId,
  ReinforcementSessionRecord,
  RoundSummary,
  TrainingModality,
  TrainingQuestion,
  UserProfile,
} from './core/types';
import { AchievementsScreen } from './features/achievements/AchievementsScreen';
import { HomeScreen } from './features/home/HomeScreen';
import { LandingPage } from './features/landing/LandingPage';
import { PerformanceScreen } from './features/performance/PerformanceScreen';
import { TrainingPlayScreen } from './features/play/TrainingPlayScreen';
import { ReinforcementScreen } from './features/reinforcement/ReinforcementScreen';
import { RoundResultScreen } from './features/result/RoundResultScreen';
import { TrainingSelectScreen } from './features/selection/TrainingSelectScreen';
import { getMathModule } from './modules/registry';
import { usePwaStatus } from './pwa/pwaInfo';

export type AppView = 'landing' | NavTab | 'play' | 'result' | 'reinforcement';

export interface AppProps {
  initialView?: AppView;
}

interface ActivePlayData {
  roundId: string;
  module: MathModuleDefinition;
  modality: TrainingModality;
  level: LevelNumber;
  timeLimitMs: number;
  questions: TrainingQuestion[];
  nextAchievementTitle?: string;
  nextLevelLabel?: string;
}

interface CompletedRoundView {
  summary: RoundSummary;
  answers: readonly AnswerRecord[];
}

interface PendingSaveData {
  moduleId: MathModuleId;
  modality: TrainingModality;
  summary: RoundSummary;
  answers: readonly AnswerRecord[];
  errorMessage: string;
}

function createRoundId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `round_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const matchStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const navWithStandalone = window.navigator as Navigator & { standalone?: boolean };
  return Boolean(matchStandalone || navWithStandalone.standalone);
}

function resolveInitialView(explicitView?: AppView): AppView {
  if (explicitView) {
    return explicitView;
  }
  if (typeof window !== 'undefined') {
    if (
      window.location.pathname.startsWith('/app') ||
      isStandaloneDisplay() ||
      peekActiveRoundMarker() !== null
    ) {
      return 'home';
    }
  }
  return 'landing';
}

function pushPathIfChanged(targetPath: '/' | '/app'): void {
  if (typeof window === 'undefined') {
    return;
  }
  if (window.location.pathname !== targetPath) {
    window.history.pushState({}, '', targetPath);
  }
}

export function App({ initialView }: AppProps = {}) {
  const [view, setView] = useState<AppView>(() => resolveInitialView(initialView));
  const [loading, setLoading] = useState<boolean>(true);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [rounds, setRounds] = useState<RoundSummary[]>([]);
  const [factStats, setFactStats] = useState<FactStatRecord[]>([]);
  const [reinforcementSessions, setReinforcementSessions] = useState<
    ReinforcementSessionRecord[]
  >([]);
  const [coachMemories, setCoachMemories] = useState<FactCoachMemoryRecord[]>([]);
  const [activePlay, setActivePlay] = useState<ActivePlayData | null>(null);
  const [activeReinforcement, setActiveReinforcement] = useState<ReinforcementPlan | null>(null);
  const [reinforcementReturnView, setReinforcementReturnView] = useState<
    'home' | 'result' | 'performance'
  >('performance');
  const [adultSummaryModalData, setAdultSummaryModalData] =
    useState<AdultSupportSummary | null>(null);
  const [lastResult, setLastResult] = useState<CompletedRoundView | null>(null);
  const [pendingSave, setPendingSave] = useState<PendingSaveData | null>(null);
  const [interruptedNotice, setInterruptedNotice] = useState<string | null>(null);

  const savingRoundIdRef = useRef<string | null>(null);
  const modalityReqIdRef = useRef<number>(0);
  const activePlayRef = useRef<ActivePlayData | null>(activePlay);
  useEffect(() => {
    activePlayRef.current = activePlay;
  }, [activePlay]);

  const viewRef = useRef<AppView>(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const pwaStatus = usePwaStatus();

  const fetchStoredData = useCallback(async () => {
    const [
      loadedProfile,
      loadedRounds,
      loadedStats,
      loadedReinforcements,
      loadedCoachMemories,
    ] = await Promise.all([
      getProfile(),
      getRounds('multiplication'),
      getFactStats('multiplication'),
      getReinforcementSessions('multiplication'),
      getCoachMemory('multiplication'),
    ]);
    return {
      loadedProfile,
      loadedRounds,
      loadedStats,
      loadedReinforcements,
      loadedCoachMemories,
    };
  }, []);

  const loadAppData = useCallback(async () => {
    setStorageError(null);
    setLoading(true);
    try {
      const {
        loadedProfile,
        loadedRounds,
        loadedStats,
        loadedReinforcements,
        loadedCoachMemories,
      } = await fetchStoredData();
      setProfile(loadedProfile);
      setRounds(loadedRounds);
      setFactStats(loadedStats);
      setReinforcementSessions(loadedReinforcements);
      setCoachMemories(loadedCoachMemories);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Erro ao abrir o armazenamento local.';
      setStorageError(msg);
    } finally {
      setLoading(false);
    }
  }, [fetchStoredData]);

  useEffect(() => {
    let cancelled = false;
    const interruptedMarker = peekActiveRoundMarker();

    fetchStoredData()
      .then(
        ({
          loadedProfile,
          loadedRounds,
          loadedStats,
          loadedReinforcements,
          loadedCoachMemories,
        }) => {
          if (cancelled) return;
          setProfile(loadedProfile);
          setRounds(loadedRounds);
          setFactStats(loadedStats);
          setReinforcementSessions(loadedReinforcements);
          setCoachMemories(loadedCoachMemories);
        setStorageError(null);
        setLoading(false);

        if (interruptedMarker) {
          clearActiveRoundMarker();
          recordInterruptionDiagnostic({
            reason: 'page_unload',
            moduleId: interruptedMarker.moduleId,
            modality: interruptedMarker.modality ?? null,
            level: interruptedMarker.level,
            questionIndex: interruptedMarker.questionIndex,
          });
          setInterruptedNotice(
            'A rodada anterior foi interrompida antes de terminar e foi descartada sem alterar seu histórico.',
          );
          if (!initialView) {
            setView('home');
          }
        }

        void requestPersistentStorage();
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg =
          err instanceof Error ? err.message : 'Erro ao abrir o armazenamento local.';
        setStorageError(msg);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fetchStoredData, initialView]);

  // Trata botão Voltar do navegador descartando rodadas em andamento sem salvar
  useEffect(() => {
    const handlePopState = () => {
      if (viewRef.current === 'play' && activePlayRef.current) {
        const currentPlay = activePlayRef.current;
        clearActiveRoundMarker();
        recordInterruptionDiagnostic({
          reason: 'navigation',
          moduleId: currentPlay.module.id,
          modality: currentPlay.modality,
          level: currentPlay.level,
          questionIndex: 0,
        });
        setActivePlay(null);
        setInterruptedNotice(
          'A rodada foi encerrada ao voltar de página e descartada sem alterar seu histórico.',
        );
        setView('home');
        return;
      }

      if (window.location.pathname === '/' && !isStandaloneDisplay()) {
        setView('landing');
      } else if (window.location.pathname.startsWith('/app') && viewRef.current === 'landing') {
        setView('home');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  const enterAppFromLanding = useCallback(() => {
    pushPathIfChanged('/app');
    setView('home');
  }, []);

  const openLandingPage = useCallback(() => {
    pushPathIfChanged('/');
    setView('landing');
  }, []);

  const handleSelectModality = useCallback(
    async (modality: TrainingModality) => {
      const requestId = ++modalityReqIdRef.current;
      setProfile((prev) => {
        if (!prev) {
          return prev;
        }
        const selectedData = prev.modalityProgress[modality];
        return {
          ...prev,
          selectedModality: modality,
          ...(prev.schemaVersion >= 2
            ? {
                levelProgress: selectedData.levelProgress,
                records: selectedData.records,
                totals: selectedData.totals,
                unlockedAchievementIds: selectedData.unlockedAchievementIds,
              }
            : {}),
        };
      });
      const updated = await updateSelectedModality(modality);
      if (modalityReqIdRef.current === requestId) {
        setProfile(updated);
      }
    },
    [],
  );

  const handleStartModule = useCallback(
    async (moduleId: MathModuleId, modalityOverride?: TrainingModality) => {
      if (!profile) {
        return;
      }
      const mod = getMathModule(moduleId);
      if (mod.status !== 'available') {
        return;
      }

      soundEngine.unlock();

      const modality = modalityOverride ?? profile.selectedModality;
      let currentProfile = profile;
      if (modality !== profile.selectedModality) {
        currentProfile = await updateSelectedModality(modality);
        setProfile(currentProfile);
      }

      const statsMap = await getFactStatsMap(mod.id, modality);
      const questions = mod.generateQuestions({
        count: mod.questionsPerRound,
        factStats: statsMap,
        modality,
      });

      const modProgress = getModalityProgress(currentProfile, modality);
      const level = modProgress.levelProgress.currentLevel;
      const levelConfig = getLevelConfig(level);
      const upcomingAch = getUpcomingAchievementForLevel(
        modProgress.levelProgress,
        modProgress.unlockedAchievementIds,
      );
      const nextLevelLabel = getNextLevelTargetLabel(modProgress.levelProgress);

      setInterruptedNotice(null);
      setPendingSave(null);
      setActivePlay({
        roundId: createRoundId(),
        module: mod,
        modality,
        level,
        timeLimitMs: levelConfig.timeLimitMs,
        questions,
        nextAchievementTitle: upcomingAch?.title,
        nextLevelLabel,
      });
      setView('play');
    },
    [profile],
  );

  const persistRoundAndShowResult = useCallback(
    async (
      moduleId: MathModuleId,
      modality: TrainingModality,
      rawSummary: RoundSummary,
      answers: readonly AnswerRecord[],
    ) => {
      if (savingRoundIdRef.current === rawSummary.id) {
        return;
      }
      savingRoundIdRef.current = rawSummary.id;

      try {
        const saved = await saveCompletedRound({
          moduleId,
          modality,
          summary: rawSummary,
          answers,
        });

        if (saved.summary.promotedToLevel !== null || saved.summary.masteredLevel4InRound) {
          soundEngine.playLevelUp(saved.profile.settings.soundEnabled);
        } else {
          soundEngine.playRoundComplete(saved.profile.settings.soundEnabled);
        }

        const [updatedRounds, updatedStats] = await Promise.all([
          getRounds(moduleId),
          getFactStats(moduleId),
        ]);

        setProfile(saved.profile);
        setRounds(updatedRounds);
        setFactStats(updatedStats);
        setLastResult({ summary: saved.summary, answers });
        setPendingSave(null);
        setActivePlay(null);
        setView('result');
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Erro inesperado ao salvar a rodada.';
        setPendingSave({
          moduleId,
          modality,
          summary: rawSummary,
          answers,
          errorMessage: msg,
        });
      } finally {
        savingRoundIdRef.current = null;
      }
    },
    [],
  );

  const handleCompleteRound = useCallback(
    async (answers: readonly AnswerRecord[], startedAt: number, completedAt: number) => {
      if (!activePlay || !profile) {
        return;
      }

      const modProgress = getModalityProgress(profile, activePlay.modality);
      const rawSummary = calculateRoundSummary({
        id: activePlay.roundId,
        moduleId: activePlay.module.id,
        modality: activePlay.modality,
        roundNumber: modProgress.totals.completedRounds + 1,
        level: activePlay.level,
        timeLimitMs: activePlay.timeLimitMs,
        answers,
        startedAt,
        completedAt,
      });

      await persistRoundAndShowResult(
        activePlay.module.id,
        activePlay.modality,
        rawSummary,
        answers,
      );
    },
    [activePlay, persistRoundAndShowResult, profile],
  );

  const handleToggleSound = useCallback(async () => {
    if (!profile) {
      return;
    }
    const nextSound = !profile.settings.soundEnabled;
    if (nextSound) {
      soundEngine.unlock();
    }
    const updated = await updateSettings({ soundEnabled: nextSound });
    setProfile(updated);
  }, [profile]);

  const handleToggleReducedMotion = useCallback(async () => {
    if (!profile) {
      return;
    }
    const updated = await updateSettings({
      reducedMotion: !profile.settings.reducedMotion,
    });
    setProfile(updated);
  }, [profile]);

  const handleResetProgress = useCallback(async () => {
    const freshProfile = await resetProgress();
    setProfile(freshProfile);
    setRounds([]);
    setFactStats([]);
    setReinforcementSessions([]);
    setCoachMemories([]);
    setActiveReinforcement(null);
    setAdultSummaryModalData(null);
    setLastResult(null);
    setInterruptedNotice(null);
  }, []);

  const handleStartReinforcement = useCallback(
    (
      targets: readonly ReinforcementTarget[],
      modality: TrainingModality,
      sourceRoundId: string | null,
      returnTo: 'home' | 'result' | 'performance' = 'performance',
      levelOverride?: InterventionLevel,
    ) => {
      if (targets.length === 0) {
        return;
      }
      soundEngine.unlock();
      const modalityMemories = coachMemories.filter((m) => m.modality === modality);
      const plan = createReinforcementPlan({
        targets,
        modality,
        sourceRoundId,
        interventionLevel: levelOverride,
        coachMemories: modalityMemories,
      });
      setReinforcementReturnView(returnTo);
      setActiveReinforcement(plan);
      setView('reinforcement');
    },
    [coachMemories],
  );

  const handleCompleteReinforcement = useCallback(
    async (record: ReinforcementSessionRecord) => {
      await saveReinforcementSession(record);
      const [updatedSessions, updatedMemories] = await Promise.all([
        getReinforcementSessions('multiplication'),
        getCoachMemory('multiplication'),
      ]);
      setReinforcementSessions(updatedSessions);
      setCoachMemories(updatedMemories);
    },
    [],
  );

  const currentModality = profile?.selectedModality ?? 'normal';
  const interruptionDiagnostics = useMemo(() => {
    void rounds;
    void reinforcementSessions;
    void view;
    return getInterruptionDiagnostics();
  }, [rounds, reinforcementSessions, view]);

  const currentLearningMap = useMemo(
    () =>
      buildLearningMap({
        modality: currentModality,
        factStats,
        coachMemories,
        reinforcementSessions,
        rounds,
        interruptionDiagnostics,
      }),
    [
      currentModality,
      factStats,
      coachMemories,
      reinforcementSessions,
      rounds,
      interruptionDiagnostics,
    ],
  );

  const activeReinforcementLearningMap = useMemo(() => {
    if (!activeReinforcement) {
      return null;
    }
    return buildLearningMap({
      modality: activeReinforcement.modality,
      factStats,
      coachMemories,
      reinforcementSessions,
      rounds,
      interruptionDiagnostics,
    });
  }, [
    activeReinforcement,
    factStats,
    coachMemories,
    reinforcementSessions,
    rounds,
    interruptionDiagnostics,
  ]);

  const resultModality =
    lastResult && isValidModality(lastResult.summary.modality)
      ? lastResult.summary.modality
      : currentModality;

  const resultLearningMap = useMemo(() => {
    if (!lastResult) {
      return null;
    }
    return buildLearningMap({
      modality: resultModality,
      factStats,
      coachMemories,
      reinforcementSessions,
      rounds,
      interruptionDiagnostics,
    });
  }, [
    lastResult,
    resultModality,
    factStats,
    coachMemories,
    reinforcementSessions,
    rounds,
    interruptionDiagnostics,
  ]);

  if (loading) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-[#F6F8FC] px-6 text-center">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-blue-200 border-t-[#2457D6]" />
        <p className="font-display text-xl font-bold text-slate-800">
          Carregando Tabuada Turbo...
        </p>
      </div>
    );
  }

  if (storageError || !profile) {
    return (
      <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col items-center justify-center gap-4 bg-[#F6F8FC] px-6 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Não foi possível carregar seus dados
        </h1>
        <p className="text-sm font-semibold text-slate-600">
          {storageError ?? 'Verifique se o navegador permite armazenamento local (IndexedDB).'}
        </p>
        <button
          type="button"
          onClick={() => void loadAppData()}
          className="rounded-2xl bg-[#2457D6] px-6 py-3 font-extrabold text-white"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  if (pendingSave) {
    return (
      <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col items-center justify-center gap-4 bg-[#F6F8FC] px-6 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Erro ao salvar sua rodada
        </h1>
        <p className="text-sm font-semibold text-slate-600">{pendingSave.errorMessage}</p>
        <div className="flex w-full flex-col gap-3">
          <button
            type="button"
            onClick={() =>
              void persistRoundAndShowResult(
                pendingSave.moduleId,
                pendingSave.modality,
                pendingSave.summary,
                pendingSave.answers,
              )
            }
            className="rounded-2xl bg-[#2457D6] px-6 py-3 font-extrabold text-white"
          >
            Tentar salvar novamente
          </button>
          <button
            type="button"
            onClick={() => {
              clearActiveRoundMarker();
              setPendingSave(null);
              setActivePlay(null);
              setView('home');
            }}
            className="rounded-2xl border-2 border-slate-200 bg-white px-6 py-3 font-extrabold text-slate-700"
          >
            Voltar ao início sem salvar
          </button>
        </div>
      </div>
    );
  }

  const rootClass = profile.settings.reducedMotion
    ? 'min-h-[100dvh] overflow-x-hidden bg-[#F6F8FC] reduce-motion'
    : 'min-h-[100dvh] overflow-x-hidden bg-[#F6F8FC]';

  const showBottomNav =
    view === 'home' ||
    view === 'selection' ||
    view === 'performance' ||
    view === 'achievements';

  const selectedModality = profile.selectedModality;

  return (
    <div className={rootClass}>
      {pwaStatus.updateAvailable && view !== 'play' && view !== 'reinforcement' && (
        <div
          role="status"
          className="mx-auto flex max-w-lg items-center justify-between gap-2 bg-[#2457D6] px-4 py-2 text-xs font-extrabold text-white"
        >
          <span>Nova versão pronta para usar offline!</span>
          <button
            type="button"
            onClick={pwaStatus.applyUpdate}
            className="rounded-xl bg-[#FFC928] px-3 py-1 text-slate-950"
          >
            Atualizar
          </button>
        </div>
      )}

      {view === 'landing' && (
        <LandingPage pwaStatus={pwaStatus} onEnterApp={enterAppFromLanding} />
      )}

      {view === 'home' && (
        <HomeScreen
          profile={profile}
          factStats={factStats}
          coachMemories={coachMemories}
          learningMap={currentLearningMap}
          pwaStatus={pwaStatus}
          selectedModality={selectedModality}
          onSelectModality={(mod) => void handleSelectModality(mod)}
          interruptedNotice={interruptedNotice}
          onDismissInterruptedNotice={() => setInterruptedNotice(null)}
          onStartSelection={() => setView('selection')}
          onStartCoachIntervention={(targets, level) =>
            handleStartReinforcement(targets, selectedModality, null, 'home', level)
          }
          onOpenAchievements={() => setView('achievements')}
          onToggleSound={() => void handleToggleSound()}
          onOpenLanding={openLandingPage}
        />
      )}

      {view === 'selection' && (
        <TrainingSelectScreen
          profile={profile}
          selectedModality={selectedModality}
          onSelectModality={(mod) => void handleSelectModality(mod)}
          onStartModule={(moduleId, mod) => void handleStartModule(moduleId, mod)}
          onBackHome={() => setView('home')}
        />
      )}

      {view === 'play' && activePlay && (
        <TrainingPlayScreen
          key={activePlay.roundId}
          roundId={activePlay.roundId}
          module={activePlay.module}
          modality={activePlay.modality}
          level={activePlay.level}
          timeLimitMs={activePlay.timeLimitMs}
          questions={activePlay.questions}
          nextAchievementTitle={activePlay.nextAchievementTitle}
          nextLevelLabel={activePlay.nextLevelLabel}
          soundEnabled={profile.settings.soundEnabled}
          reducedMotion={profile.settings.reducedMotion}
          onCompleteRound={(answers, startedAt, completedAt) =>
            void handleCompleteRound(answers, startedAt, completedAt)
          }
          onAbortRound={() => {
            clearActiveRoundMarker();
            setActivePlay(null);
            setView('selection');
          }}
          onExitToLanding={() => {
            clearActiveRoundMarker();
            setActivePlay(null);
            openLandingPage();
          }}
          onRestartRound={() => {
            const { module: mod, modality } = activePlay;
            clearActiveRoundMarker();
            void handleStartModule(mod.id, modality);
          }}
          onRestartAfterInterruption={() => {
            const { module: mod, modality } = activePlay;
            clearActiveRoundMarker();
            setActivePlay(null);
            void handleStartModule(mod.id, modality);
          }}
        />
      )}

      {view === 'result' && lastResult && (
        <RoundResultScreen
          summary={lastResult.summary}
          answers={lastResult.answers}
          profile={profile}
          factStats={factStats}
          coachMemories={coachMemories}
          loadSignals={resultLearningMap?.loadSignals}
          adultSupportNotice={resultLearningMap?.adultSupportNotice ?? null}
          onStartReinforcement={(targets, level) => {
            const mod = isValidModality(lastResult.summary.modality)
              ? lastResult.summary.modality
              : selectedModality;
            handleStartReinforcement(
              targets,
              mod,
              lastResult.summary.id,
              'result',
              level,
            );
          }}
          onOpenAdultSummary={() => {
            if (resultLearningMap?.adultSupportNotice) {
              setAdultSummaryModalData(resultLearningMap.adultSupportNotice);
            }
          }}
          onPlayAgain={() => {
            const mod = isValidModality(lastResult.summary.modality)
              ? lastResult.summary.modality
              : selectedModality;
            void handleStartModule(lastResult.summary.moduleId, mod);
          }}
          onViewPerformance={() => setView('performance')}
          onGoHome={() => setView('home')}
        />
      )}

      {view === 'reinforcement' && activeReinforcement && (
        <ReinforcementScreen
          key={activeReinforcement.id}
          plan={activeReinforcement}
          soundEnabled={profile.settings.soundEnabled}
          adultSupportNotice={activeReinforcementLearningMap?.adultSupportNotice ?? null}
          onOpenAdultSummary={() => {
            if (activeReinforcementLearningMap?.adultSupportNotice) {
              setAdultSummaryModalData(activeReinforcementLearningMap.adultSupportNotice);
            }
          }}
          onCompleteSession={(record) => void handleCompleteReinforcement(record)}
          onStartNewRound={() => {
            const mod = activeReinforcement.modality;
            setActiveReinforcement(null);
            void handleStartModule('multiplication', mod);
          }}
          onExit={() => {
            setActiveReinforcement(null);
            if (reinforcementReturnView === 'result' && !lastResult) {
              setView('home');
            } else {
              setView(reinforcementReturnView);
            }
          }}
        />
      )}

      {view === 'performance' && (
        <PerformanceScreen
          profile={profile}
          rounds={rounds}
          factStats={factStats}
          reinforcementSessions={reinforcementSessions}
          coachMemories={coachMemories}
          interruptionDiagnostics={interruptionDiagnostics}
          selectedModality={selectedModality}
          onSelectModality={(mod) => void handleSelectModality(mod)}
          onStartReinforcement={(targets, level) =>
            handleStartReinforcement(
              targets,
              selectedModality,
              null,
              'performance',
              level,
            )
          }
          onToggleSound={() => void handleToggleSound()}
          onToggleReducedMotion={() => void handleToggleReducedMotion()}
          onResetProgress={() => void handleResetProgress()}
          onStartTraining={() => setView('selection')}
        />
      )}

      {view === 'achievements' && (
        <AchievementsScreen
          profile={profile}
          factStats={factStats}
          selectedModality={selectedModality}
          onSelectModality={(mod) => void handleSelectModality(mod)}
        />
      )}

      {showBottomNav && <BottomNav activeTab={view} onNavigate={(tab) => setView(tab)} />}

      <AdultSupportSummaryModal
        open={adultSummaryModalData !== null}
        summary={adultSummaryModalData}
        onClose={() => setAdultSummaryModalData(null)}
      />
    </div>
  );
}

export default App;
