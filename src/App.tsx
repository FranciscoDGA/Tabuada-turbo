import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomNav, type NavTab } from './components/ui/BottomNav';
import { getUpcomingAchievementForLevel } from './core/achievements';
import { soundEngine } from './core/audio/soundEngine';
import { getLevelConfig, getNextLevelTargetLabel } from './core/levels';
import { getModalityProgress, isValidModality } from './core/modalities';
import { calculateRoundSummary } from './core/scoring';
import {
  clearActiveRoundMarker,
  peekActiveRoundMarker,
  recordInterruptionDiagnostic,
} from './core/storage/localPrefs';
import {
  getFactStats,
  getFactStatsMap,
  getProfile,
  getRounds,
  requestPersistentStorage,
  resetProgress,
  saveCompletedRound,
  updateSelectedModality,
  updateSettings,
} from './core/storage/repository';
import type {
  AnswerRecord,
  FactStatRecord,
  LevelNumber,
  MathModuleDefinition,
  MathModuleId,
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
import { RoundResultScreen } from './features/result/RoundResultScreen';
import { TrainingSelectScreen } from './features/selection/TrainingSelectScreen';
import { getMathModule } from './modules/registry';
import { usePwaStatus } from './pwa/pwaInfo';

export type AppView = 'landing' | NavTab | 'play' | 'result';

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
  const [activePlay, setActivePlay] = useState<ActivePlayData | null>(null);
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
    const [loadedProfile, loadedRounds, loadedStats] = await Promise.all([
      getProfile(),
      getRounds('multiplication'),
      getFactStats('multiplication'),
    ]);
    return { loadedProfile, loadedRounds, loadedStats };
  }, []);

  const loadAppData = useCallback(async () => {
    setStorageError(null);
    setLoading(true);
    try {
      const { loadedProfile, loadedRounds, loadedStats } = await fetchStoredData();
      setProfile(loadedProfile);
      setRounds(loadedRounds);
      setFactStats(loadedStats);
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
      .then(({ loadedProfile, loadedRounds, loadedStats }) => {
        if (cancelled) return;
        setProfile(loadedProfile);
        setRounds(loadedRounds);
        setFactStats(loadedStats);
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
    setLastResult(null);
    setInterruptedNotice(null);
  }, []);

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
      {pwaStatus.updateAvailable && view !== 'play' && (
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
          pwaStatus={pwaStatus}
          selectedModality={selectedModality}
          onSelectModality={(mod) => void handleSelectModality(mod)}
          interruptedNotice={interruptedNotice}
          onDismissInterruptedNotice={() => setInterruptedNotice(null)}
          onStartSelection={() => setView('selection')}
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

      {view === 'performance' && (
        <PerformanceScreen
          profile={profile}
          rounds={rounds}
          factStats={factStats}
          selectedModality={selectedModality}
          onSelectModality={(mod) => void handleSelectModality(mod)}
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
    </div>
  );
}

export default App;
