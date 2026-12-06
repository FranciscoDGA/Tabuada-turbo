import {
  Bike,
  CalendarCheck,
  CheckCircle2,
  Crown,
  Flame,
  Gauge,
  Grid3x3,
  Lock,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { BicycleTrackIllustration } from '../../components/ui/BicycleTrackIllustration';
import { Card } from '../../components/ui/Card';
import { ModalitySelector } from '../../components/ui/ModalitySelector';
import {
  calculateBicycleMissionForProgress,
  getAchievementStatuses,
} from '../../core/achievements';
import { getModalityConfig, getModalityProgress } from '../../core/modalities';
import type {
  AchievementDefinition,
  FactStatRecord,
  TrainingModality,
  UserProfile,
} from '../../core/types';

export interface AchievementsScreenProps {
  profile: UserProfile;
  factStats: readonly FactStatRecord[];
  selectedModality?: TrainingModality;
  onSelectModality?: (modality: TrainingModality) => void;
}

function renderAchievementIcon(iconKey: AchievementDefinition['iconKey'], unlocked: boolean) {
  const cls = unlocked ? 'h-6 w-6 text-amber-600' : 'h-6 w-6 text-slate-400';
  switch (iconKey) {
    case 'bike':
      return <Bike className={cls} />;
    case 'flame':
      return <Flame className={cls} />;
    case 'zap':
      return <Zap className={cls} />;
    case 'target':
      return <Target className={cls} />;
    case 'crown':
      return <Crown className={cls} />;
    case 'calendar':
      return <CalendarCheck className={cls} />;
    case 'gauge':
      return <Gauge className={cls} />;
    case 'trophy':
      return <Trophy className={cls} />;
    case 'grid':
      return <Grid3x3 className={cls} />;
  }
}

export function AchievementsScreen({
  profile,
  factStats,
  selectedModality = profile.selectedModality,
  onSelectModality,
}: AchievementsScreenProps) {
  const modalityConfig = getModalityConfig(selectedModality);
  const modalityData = getModalityProgress(profile, selectedModality);
  const modalityStats = factStats.filter((stat) => stat.modality === selectedModality);

  const mission = calculateBicycleMissionForProgress(modalityData, modalityStats);
  const achievements = getAchievementStatuses(modalityData.unlockedAchievementIds);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 pb-24 pt-4 safe-pt">
      <header>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Conquistas &amp; Missão
        </h1>
        <p className="text-sm font-bold text-slate-500">
          Medalhas e evolução independentes na modalidade {modalityConfig.name}
        </p>
      </header>

      {onSelectModality && (
        <ModalitySelector
          profile={profile}
          selectedModality={selectedModality}
          onSelectModality={onSelectModality}
          variant="tabs"
        />
      )}

      {/* Área da Missão da Bicicleta */}
      <Card tone="amber">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-amber-900">
            <Bike className="h-6 w-6 text-amber-700" />
            <h2 className="font-display text-xl font-bold">
              Missão da Bicicleta ({modalityConfig.name})
            </h2>
          </div>
          <span className="rounded-full bg-amber-400/50 px-3 py-1 font-display text-base font-bold text-amber-950">
            {mission.progressPercent}%
          </span>
        </div>

        <div className="mt-3 overflow-hidden rounded-2xl border border-blue-200 bg-white">
          <BicycleTrackIllustration progressPercent={mission.progressPercent} />
        </div>

        <h3 className="mt-3 font-display text-lg font-bold text-slate-900">
          Etapa atual: {mission.stageTitle}
        </h3>
        <p className="mt-1 text-sm font-semibold text-slate-700">{mission.stageDescription}</p>

        <div className="mt-3 rounded-2xl border border-amber-300/80 bg-white/80 px-3.5 py-2.5 text-xs font-bold text-amber-950">
          A bicicleta simboliza a sua meta pessoal na competição e o seu esforço nos treinos — ela
          não é um prêmio entregue pelo aplicativo.
        </div>
      </Card>

      {/* Quadro de Medalhas */}
      <section aria-labelledby="medals-title">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 id="medals-title" className="font-display text-lg font-bold text-slate-900">
            Medalhas — {modalityConfig.name}
          </h2>
          <span className="rounded-full bg-blue-100 px-3 py-0.5 text-xs font-extrabold text-blue-800">
            {mission.unlockedAchievementsCount} / {mission.totalAchievementsCount}
          </span>
        </div>

        <div className="flex flex-col gap-2.5">
          {achievements.map(({ definition, unlocked }) => (
            <div
              key={definition.id}
              className={[
                'flex items-center gap-3 rounded-2xl border-2 p-3.5 transition-colors',
                unlocked
                  ? 'border-amber-300 bg-white shadow-xs'
                  : 'border-slate-200 bg-slate-50/80 opacity-80',
              ].join(' ')}
            >
              <div
                className={[
                  'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl',
                  unlocked ? 'bg-amber-100' : 'bg-slate-200',
                ].join(' ')}
              >
                {renderAchievementIcon(definition.iconKey, unlocked)}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    {definition.title}
                  </h3>
                  {unlocked ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  )}
                </div>
                <p className="text-xs font-bold text-slate-600">{definition.description}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
