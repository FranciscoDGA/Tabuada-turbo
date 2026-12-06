import {
  AlertTriangle,
  Award,
  Bike,
  Compass,
  Flame,
  Home,
  Play,
  Power,
  Smartphone,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { ActionButton } from '../../components/ui/ActionButton';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { Card } from '../../components/ui/Card';
import { CloseAppModal } from '../../components/ui/CloseAppModal';
import { InstallPwaModal } from '../../components/ui/InstallPwaModal';
import { LevelBadge } from '../../components/ui/LevelBadge';
import { ModalitySelector } from '../../components/ui/ModalitySelector';
import {
  calculateBicycleMissionForProgress,
  getUpcomingAchievementForLevel,
} from '../../core/achievements';
import type { LearningMapSnapshot } from '../../core/learningMap';
import {
  TRAINING_LEVELS,
  getLevelConfig,
  getNextLevelTargetLabel,
} from '../../core/levels';
import { getModalityConfig, getModalityProgress } from '../../core/modalities';
import {
  identifyReinforcementTargets,
  type ReinforcementTarget,
} from '../../core/reinforcement';
import type {
  FactCoachMemoryRecord,
  FactStatRecord,
  InterventionLevel,
  TrainingModality,
  UserProfile,
} from '../../core/types';
import type { PwaStatus } from '../../pwa/pwaInfo';

export interface HomeScreenProps {
  profile: UserProfile;
  factStats: readonly FactStatRecord[];
  coachMemories?: readonly FactCoachMemoryRecord[];
  learningMap?: LearningMapSnapshot;
  pwaStatus: PwaStatus;
  selectedModality: TrainingModality;
  onSelectModality: (modality: TrainingModality) => void;
  interruptedNotice?: string | null;
  onDismissInterruptedNotice?: () => void;
  onStartSelection: () => void;
  onStartCoachIntervention?: (
    targets: ReinforcementTarget[],
    level?: InterventionLevel,
  ) => void;
  onOpenAchievements: () => void;
  onToggleSound: () => void;
  onOpenLanding?: () => void;
}

export function HomeScreen({
  profile,
  factStats,
  coachMemories = [],
  learningMap,
  pwaStatus,
  selectedModality,
  onSelectModality,
  interruptedNotice = null,
  onDismissInterruptedNotice,
  onStartSelection,
  onStartCoachIntervention,
  onOpenAchievements,
  onToggleSound,
  onOpenLanding,
}: HomeScreenProps) {
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [closeModalOpen, setCloseModalOpen] = useState(false);

  const modalityConfig = getModalityConfig(selectedModality);
  const modalityData = getModalityProgress(profile, selectedModality);
  const modalityFactStats = factStats.filter((stat) => stat.modality === selectedModality);
  const modalityMemories = coachMemories.filter((mem) => mem.modality === selectedModality);
  const { levelProgress, records, totals, unlockedAchievementIds } = modalityData;
  const { settings } = profile;

  const primaryCoachStep = learningMap?.nextRecommendations[0] ?? null;
  const coachTargets =
    learningMap && learningMap.needsReinforcementFacts.length > 0
      ? identifyReinforcementTargets({
          factStats: modalityFactStats,
          coachMemories: modalityMemories,
          maxTargets: 4,
        })
      : [];

  const currentConfig = getLevelConfig(levelProgress.currentLevel);
  const mission = calculateBicycleMissionForProgress(modalityData, modalityFactStats);
  const upcomingAchievement = getUpcomingAchievementForLevel(
    levelProgress,
    unlockedAchievementIds,
  );
  const nextLevelLabel = getNextLevelTargetLabel(levelProgress);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 pb-24 pt-4 safe-pt">
      {/* Cabeçalho com marca oficial e ações rápidas */}
      <header className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <BrandLogo subtitle="Rumo ao Desafio dos 7s" />
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-600">
              {totals.completedRounds === 0
                ? `Modalidade ${modalityConfig.name}: pronto para começar?`
                : `${modalityConfig.name}: ${totals.completedRounds} ${totals.completedRounds === 1 ? 'rodada concluída' : 'rodadas concluídas'}.`}
            </span>
            {(!pwaStatus.isOnline || pwaStatus.offlineReady) && (
              <span
                className={[
                  'rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase',
                  pwaStatus.isOnline
                    ? 'bg-emerald-100 text-[#127A54]'
                    : 'bg-amber-100 text-amber-900',
                ].join(' ')}
              >
                {pwaStatus.isOnline ? 'Pronto offline' : 'Modo offline'}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {onOpenLanding && (
            <button
              type="button"
              onClick={onOpenLanding}
              aria-label="Voltar para a página inicial"
              title="Página inicial do Tabuada Turbo"
              className="touch-target flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-slate-200 bg-white text-slate-600 shadow-xs hover:bg-slate-50"
            >
              <Home className="h-5 w-5 text-[#2457D6]" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setCloseModalOpen(true)}
            aria-label="Como fechar o aplicativo"
            title="Como fechar o aplicativo"
            className="touch-target flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-slate-200 bg-white text-slate-600 shadow-xs hover:bg-slate-50"
          >
            <Power className="h-5 w-5 text-slate-600" />
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={settings.soundEnabled ? 'Desativar sons' : 'Ativar sons'}
            className="touch-target flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-slate-200 bg-white text-slate-700 shadow-xs hover:bg-slate-50"
          >
            {settings.soundEnabled ? (
              <Volume2 className="h-5 w-5 text-[#2457D6]" />
            ) : (
              <VolumeX className="h-5 w-5 text-slate-400" />
            )}
          </button>
        </div>
      </header>

      {interruptedNotice && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border-2 border-[#FFC928] bg-amber-50 px-3.5 py-3 text-amber-950 shadow-xs"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF8738]" />
          <p className="flex-1 text-xs font-bold leading-relaxed">{interruptedNotice}</p>
          {onDismissInterruptedNotice && (
            <button
              type="button"
              onClick={onDismissInterruptedNotice}
              aria-label="Fechar aviso"
              className="touch-target rounded-xl p-1 text-amber-800 hover:bg-amber-200/60"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {/* Seleção rápida das 3 modalidades independentes */}
      <section aria-label="Modalidades de treinamento">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-display text-sm font-bold uppercase tracking-wide text-slate-700">
            Modalidade de treino
          </h2>
          <span className="text-[11px] font-bold text-slate-500">
            Todas liberadas • Progresso separado
          </span>
        </div>
        <ModalitySelector
          profile={profile}
          selectedModality={selectedModality}
          onSelectModality={onSelectModality}
          variant="cards"
        />
      </section>

      {/* Banner do Desafio dos 7 Segundos */}
      <Card tone="blue" className="relative overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[#FFC928]">
            <Zap className="h-3.5 w-3.5" fill="currentColor" />
            Desafio dos 7 Segundos • {modalityConfig.name}
          </span>
          <LevelBadge level={levelProgress.currentLevel} compact />
        </div>

        <h1 className="mt-3 font-display text-2xl font-bold leading-snug text-white">
          {levelProgress.level4Mastered
            ? `Você dominou os 7 segundos no modo ${modalityConfig.name}!`
            : `${currentConfig.shortLabel}: ${currentConfig.title}`}
        </h1>
        <p className="mt-1 text-sm font-semibold text-blue-100">
          {modalityConfig.goal} Responda 30 perguntas em{' '}
          <strong className="text-white">{currentConfig.timeLimitSeconds}s por conta</strong>.
        </p>

        {/* Escada dos 4 níveis */}
        <div className="mt-4 grid grid-cols-4 gap-2">
          {TRAINING_LEVELS.map((lvl) => {
            const isCurrent = lvl.level === levelProgress.currentLevel;
            const isPassed =
              lvl.level < levelProgress.currentLevel || levelProgress.level4Mastered;
            return (
              <div
                key={lvl.level}
                className={[
                  'flex flex-col items-center rounded-2xl border-2 px-2 py-2 text-center',
                  isCurrent
                    ? 'border-[#FFC928] bg-white text-[#1B42A8] shadow-md'
                    : isPassed
                      ? 'border-[#20B981]/70 bg-[#20B981]/25 text-white'
                      : 'border-white/20 bg-white/10 text-blue-100',
                ].join(' ')}
              >
                <span className="text-[11px] font-extrabold uppercase">N{lvl.level}</span>
                <span className="font-display text-lg font-bold leading-tight">
                  {lvl.timeLimitSeconds}s
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/15 px-3.5 py-2 text-xs font-bold text-white">
          <span>Critério para avançar: 30/30 acertos no prazo</span>
          <span className="rounded-full bg-[#FFC928] px-2.5 py-0.5 text-slate-950">
            {levelProgress.consecutiveQualifyingRounds}/2 seguidas
          </span>
        </div>

        <div className="mt-2.5 flex items-center gap-2 rounded-2xl bg-black/15 px-3.5 py-2 text-xs font-semibold text-blue-50">
          <Award className="h-4 w-4 shrink-0 text-[#FFC928]" />
          <span>
            Próximo objetivo: <strong className="text-white">{nextLevelLabel}</strong>
            {upcomingAchievement ? ` • Conquista: ${upcomingAchievement.title}` : ''}
          </span>
        </div>
      </Card>

      {/* Botão principal */}
      <ActionButton variant="warning" size="xl" fullWidth onClick={onStartSelection}>
        <Play className="h-6 w-6" fill="currentColor" />
        <span>Escolher Treinamento</span>
      </ActionButton>

      {/* Orientação breve do Treinador Matemático */}
      {primaryCoachStep &&
        (primaryCoachStep.actionKind === 'intervention' ||
          primaryCoachStep.actionKind === 'pause') && (
          <Card tone="purple" className="py-3.5">
            <div className="flex items-start gap-2.5">
              <Compass className="mt-0.5 h-5 w-5 shrink-0 text-[#8B5CF6]" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#6D28D9]">
                  Treinador Matemático
                </p>
                <p className="font-display text-base font-bold text-slate-900">
                  {primaryCoachStep.title}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-slate-700">
                  {primaryCoachStep.description}
                </p>
                {primaryCoachStep.actionKind === 'intervention' &&
                  coachTargets.length > 0 &&
                  onStartCoachIntervention && (
                    <div className="mt-2.5">
                      <ActionButton
                        variant="primary"
                        size="md"
                        fullWidth
                        onClick={() =>
                          onStartCoachIntervention(
                            coachTargets,
                            primaryCoachStep.interventionLevel,
                          )
                        }
                      >
                        <Sparkles className="h-4 w-4" />
                        <span>Praticar com o treinador</span>
                      </ActionButton>
                    </div>
                  )}
              </div>
            </div>
          </Card>
        )}

      {/* Missão da Bicicleta */}
      <button
        type="button"
        onClick={onOpenAchievements}
        className="touch-target text-left transition-transform active:scale-[0.99]"
      >
        <Card tone="amber" className="hover:border-[#FF8738]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFC928]/35 text-amber-900">
                <Bike className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wide text-amber-900">
                  Missão da Bicicleta • {modalityConfig.name}
                </p>
                <p className="font-display text-lg font-bold text-slate-900">
                  {mission.stageTitle}
                </p>
              </div>
            </div>
            <span className="font-display text-xl font-bold text-[#D97706]">
              {mission.progressPercent}%
            </span>
          </div>

          <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-amber-200/80">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FFC928] to-[#FF8738] transition-all duration-300"
              style={{ width: `${Math.max(4, mission.progressPercent)}%` }}
            />
          </div>
          <p className="mt-2 text-xs font-bold text-amber-950/80">{mission.nextMilestoneLabel}</p>
        </Card>
      </button>

      {/* Resumo real rápido */}
      <div className="grid grid-cols-3 gap-2.5">
        <Card className="p-3 text-center">
          <p className="text-[11px] font-extrabold uppercase text-slate-500">Rodadas</p>
          <p className="mt-0.5 font-display text-2xl font-bold text-slate-900 tabular-nums-strict">
            {totals.completedRounds}
          </p>
        </Card>
        <Card className="p-3 text-center">
          <div className="flex items-center justify-center gap-1 text-[11px] font-extrabold uppercase text-slate-500">
            <Trophy className="h-3.5 w-3.5 text-[#FFC928]" />
            <span>Recorde</span>
          </div>
          <p className="mt-0.5 font-display text-2xl font-bold text-slate-900 tabular-nums-strict">
            {records.bestCorrect}/30
          </p>
        </Card>
        <Card className="p-3 text-center">
          <div className="flex items-center justify-center gap-1 text-[11px] font-extrabold uppercase text-slate-500">
            <Flame className="h-3.5 w-3.5 text-[#FF8738]" />
            <span>Sequência</span>
          </div>
          <p className="mt-0.5 font-display text-2xl font-bold text-slate-900 tabular-nums-strict">
            {records.bestStreak}
          </p>
        </Card>
      </div>

      {/* Instalar ou fechar aplicativo */}
      <div className="flex flex-col gap-2">
        {!pwaStatus.isStandalone && (
          <ActionButton
            variant="secondary"
            size="md"
            fullWidth
            onClick={() => setInstallModalOpen(true)}
          >
            <Smartphone className="h-5 w-5 text-[#2457D6]" />
            <span>
              {pwaStatus.canInstall
                ? 'Instalar Tabuada Turbo no celular'
                : 'Como instalar no celular Android'}
            </span>
          </ActionButton>
        )}

        <div className="grid grid-cols-2 gap-2">
          {onOpenLanding && (
            <ActionButton variant="ghost" size="md" fullWidth onClick={onOpenLanding}>
              <Home className="h-4 w-4 text-[#2457D6]" />
              <span className="text-xs font-extrabold">Página inicial</span>
            </ActionButton>
          )}
          <ActionButton
            variant="ghost"
            size="md"
            fullWidth
            onClick={() => setCloseModalOpen(true)}
            className={!onOpenLanding ? 'col-span-2' : ''}
          >
            <Power className="h-4 w-4 text-slate-600" />
            <span className="text-xs font-extrabold">Como fechar o app</span>
          </ActionButton>
        </div>
      </div>

      <InstallPwaModal
        open={installModalOpen}
        pwaStatus={pwaStatus}
        onClose={() => setInstallModalOpen(false)}
      />

      <CloseAppModal open={closeModalOpen} onClose={() => setCloseModalOpen(false)} />
    </div>
  );
}
