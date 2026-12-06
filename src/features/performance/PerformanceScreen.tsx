import {
  AlertCircle,
  Brain,
  Clock,
  Flame,
  History,
  Power,
  Sparkles,
  Trash2,
  TrendingUp,
  Trophy,
  Volume2,
  Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ActionButton } from '../../components/ui/ActionButton';
import { AdultSupportSummaryModal } from '../../components/ui/AdultSupportSummaryModal';
import { Card } from '../../components/ui/Card';
import { CloseAppModal } from '../../components/ui/CloseAppModal';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { LearningMapCard } from '../../components/ui/LearningMapCard';
import { LevelBadge } from '../../components/ui/LevelBadge';
import { ModalitySelector } from '../../components/ui/ModalitySelector';
import { getMasteryLabel } from '../../core/adaptiveIntelligence';
import { buildLearningMap } from '../../core/learningMap';
import { TRAINING_LEVELS } from '../../core/levels';
import {
  formatModalityLabel,
  getModalityConfig,
  getModalityProgress,
} from '../../core/modalities';
import {
  identifyReinforcementTargets,
  type ReinforcementTarget,
} from '../../core/reinforcement';
import type {
  FactCoachMemoryRecord,
  FactStatRecord,
  InterruptionDiagnosticEntry,
  InterventionLevel,
  QuestionOutcome,
  ReinforcementSessionRecord,
  RoundSummary,
  TrainingModality,
  UserProfile,
} from '../../core/types';
import { MULTIPLICATION_TABLES } from '../../modules/multiplication/generator';

export interface PerformanceScreenProps {
  profile: UserProfile;
  rounds: readonly RoundSummary[];
  factStats: readonly FactStatRecord[];
  reinforcementSessions?: readonly ReinforcementSessionRecord[];
  coachMemories?: readonly FactCoachMemoryRecord[];
  interruptionDiagnostics?: readonly InterruptionDiagnosticEntry[];
  selectedModality?: TrainingModality;
  onSelectModality?: (modality: TrainingModality) => void;
  onStartReinforcement?: (
    targets: ReinforcementTarget[],
    level?: InterventionLevel,
  ) => void;
  onToggleSound: () => void;
  onToggleReducedMotion: () => void;
  onResetProgress: () => void;
  onStartTraining: () => void;
}

interface TableSummary {
  table: number;
  attempts: number;
  accuracyPercent: number | null;
  avgResponseMs: number | null;
}

function formatMs(ms: number | null): string {
  if (ms === null) {
    return '—';
  }
  return `${(ms / 1000).toFixed(2).replace('.', ',')}s`;
}

function formatDateTime(ts: number): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts));
}

function formatLastOutcomeLabel(outcome: QuestionOutcome | null): string {
  switch (outcome) {
    case 'correct':
      return 'Última: acerto';
    case 'wrong':
      return 'Última: erro';
    case 'timeout':
      return 'Última: sem tempo';
    default:
      return 'Sem registro';
  }
}

export function PerformanceScreen({
  profile,
  rounds,
  factStats,
  reinforcementSessions = [],
  coachMemories = [],
  interruptionDiagnostics = [],
  selectedModality = profile.selectedModality,
  onSelectModality,
  onStartReinforcement,
  onToggleSound,
  onToggleReducedMotion,
  onResetProgress,
  onStartTraining,
}: PerformanceScreenProps) {
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [adultModalOpen, setAdultModalOpen] = useState(false);

  const modalityConfig = getModalityConfig(selectedModality);
  const modalityData = getModalityProgress(profile, selectedModality);
  const { records, levelProgress } = modalityData;
  const { settings } = profile;

  const modalityRounds = useMemo(
    () => rounds.filter((round) => round.modality === selectedModality),
    [rounds, selectedModality],
  );

  const legacyRounds = useMemo(
    () => rounds.filter((round) => round.modality === null || round.modality === undefined),
    [rounds],
  );

  const modalityStats = useMemo(
    () => factStats.filter((stat) => stat.modality === selectedModality),
    [factStats, selectedModality],
  );

  const modalityReinforcements = useMemo(
    () => reinforcementSessions.filter((s) => s.modality === selectedModality),
    [reinforcementSessions, selectedModality],
  );

  const modalityMemories = useMemo(
    () => coachMemories.filter((m) => m.modality === selectedModality),
    [coachMemories, selectedModality],
  );

  const learningMap = useMemo(
    () =>
      buildLearningMap({
        modality: selectedModality,
        factStats,
        coachMemories,
        reinforcementSessions,
        rounds,
        interruptionDiagnostics,
      }),
    [
      selectedModality,
      factStats,
      coachMemories,
      reinforcementSessions,
      rounds,
      interruptionDiagnostics,
    ],
  );

  const reinforcementTargets = useMemo(
    () =>
      identifyReinforcementTargets({
        factStats: modalityStats,
        coachMemories: modalityMemories,
        maxTargets: 4,
      }),
    [modalityStats, modalityMemories],
  );

  const tableSummaries = useMemo<TableSummary[]>(() => {
    return MULTIPLICATION_TABLES.map((table) => {
      let attempts = 0;
      let correct = 0;
      let weightedMs = 0;
      let timedAttempts = 0;

      for (const stat of modalityStats) {
        const [aStr, bStr] = stat.factKey.split('x');
        const a = Number(aStr);
        const b = Number(bStr);
        if (a === table || b === table) {
          attempts += stat.attempts;
          correct += stat.correctCount;
          const effectiveAvg =
            stat.avgResponseMs > 0 ? stat.avgResponseMs : stat.avgRecentResponseMs;
          if (effectiveAvg > 0 && stat.attempts > 0) {
            weightedMs += effectiveAvg * stat.attempts;
            timedAttempts += stat.attempts;
          }
        }
      }

      return {
        table,
        attempts,
        accuracyPercent: attempts > 0 ? Math.round((correct / attempts) * 100) : null,
        avgResponseMs: timedAttempts > 0 ? Math.round(weightedMs / timedAttempts) : null,
      };
    });
  }, [modalityStats]);

  const masteryCounts = useMemo(() => {
    let mastered = 0;
    let developing = 0;
    let needsReinforcement = 0;

    for (const stat of modalityStats) {
      if (stat.attempts === 0) continue;
      if (stat.masteryStatus === 'mastered') mastered += 1;
      else if (stat.masteryStatus === 'needs_reinforcement') needsReinforcement += 1;
      else developing += 1;
    }

    return { mastered, developing, needsReinforcement };
  }, [modalityStats]);

  const reinforcementFacts = useMemo(() => {
    return modalityStats
      .filter(
        (stat) =>
          stat.attempts > 0 &&
          (stat.masteryStatus === 'needs_reinforcement' ||
            stat.wrongCount + stat.timeoutCount > 0 ||
            stat.difficultyScore >= 0.3),
      )
      .sort((a, b) => b.difficultyScore - a.difficultyScore)
      .slice(0, 6);
  }, [modalityStats]);

  const evolutionRounds = useMemo(() => {
    return modalityRounds.slice(0, 10).reverse();
  }, [modalityRounds]);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 pb-24 pt-4 safe-pt">
      <header className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Desempenho</h1>
          <p className="text-sm font-bold text-slate-500">
            Histórico e estatísticas do modo {modalityConfig.name}
          </p>
        </div>
        <LevelBadge level={levelProgress.currentLevel} compact />
      </header>

      {onSelectModality && (
        <ModalitySelector
          profile={profile}
          selectedModality={selectedModality}
          onSelectModality={onSelectModality}
          variant="tabs"
        />
      )}

      {modalityRounds.length === 0 ? (
        <>
          <Card tone="amber" className="text-center">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Nenhuma rodada registrada ainda
            </h2>
            <p className="mt-1.5 text-sm font-semibold text-amber-900">
              Complete sua primeira rodada na modalidade {modalityConfig.name} para acompanhar seu
              tempo, recordes e tabuadas para reforçar!
            </p>
            <div className="mt-4">
              <ActionButton variant="primary" size="lg" fullWidth onClick={onStartTraining}>
                Começar primeira rodada
              </ActionButton>
            </div>
          </Card>

          {modalityReinforcements.length > 0 && (
            <LearningMapCard
              learningMap={learningMap}
              onStartIntervention={onStartReinforcement}
              onOpenAdultSummary={() => setAdultModalOpen(true)}
            />
          )}
        </>
      ) : (
        <>
          <LearningMapCard
            learningMap={learningMap}
            onStartIntervention={onStartReinforcement}
            onOpenAdultSummary={() => setAdultModalOpen(true)}
          />

          {/* Recordes Pessoais */}
          <div className="grid grid-cols-2 gap-2.5">
            <Card className="p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-700">
                <Trophy className="h-4 w-4" />
                <span>Melhor pontuação</span>
              </div>
              <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums-strict">
                {records.bestCorrect}/30
              </p>
            </Card>

            <Card className="p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-blue-700">
                <Clock className="h-4 w-4" />
                <span>Melhor tempo médio</span>
              </div>
              <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums-strict">
                {formatMs(records.bestAvgResponseMs)}
              </p>
            </Card>

            <Card className="p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-orange-600">
                <Flame className="h-4 w-4" />
                <span>Maior sequência</span>
              </div>
              <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums-strict">
                {records.bestStreak} acertos
              </p>
            </Card>

            <Card className="p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-700">
                <Zap className="h-4 w-4" />
                <span>No prazo (máx.)</span>
              </div>
              <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums-strict">
                {records.bestCorrectWithinTime}/30
              </p>
            </Card>
          </div>

          {/* Treinamento Inteligente: Domínio das Operações */}
          <Card>
            <div className="flex items-center gap-2">
              <Brain className="h-5 w-5 text-violet-600" />
              <h2 className="font-display text-lg font-bold text-slate-900">
                Treinamento Inteligente
              </h2>
            </div>
            <p className="mt-1 text-xs font-bold text-slate-500">
              Classificação automática por precisão e velocidade na modalidade{' '}
              {modalityConfig.name}
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50 p-2.5">
                <p className="font-display text-2xl font-bold text-emerald-800 tabular-nums-strict">
                  {masteryCounts.mastered}
                </p>
                <p className="text-[11px] font-extrabold text-emerald-700">Dominadas</p>
              </div>
              <div className="rounded-2xl border-2 border-sky-200 bg-sky-50 p-2.5">
                <p className="font-display text-2xl font-bold text-sky-800 tabular-nums-strict">
                  {masteryCounts.developing}
                </p>
                <p className="text-[11px] font-extrabold text-sky-700">Em evolução</p>
              </div>
              <div className="rounded-2xl border-2 border-amber-200 bg-amber-50 p-2.5">
                <p className="font-display text-2xl font-bold text-amber-900 tabular-nums-strict">
                  {masteryCounts.needsReinforcement}
                </p>
                <p className="text-[11px] font-extrabold text-amber-800">Para reforçar</p>
              </div>
            </div>
          </Card>

          {/* Gráfico de Evolução do Tempo Médio */}
          {evolutionRounds.length >= 2 && (
            <Card>
              <div className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-blue-600" />
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Evolução do Tempo Médio
                </h2>
              </div>
              <p className="mt-0.5 text-xs font-bold text-slate-500">
                Últimas {evolutionRounds.length} rodadas concluídas ({modalityConfig.name})
              </p>
              <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <svg
                  viewBox="0 0 300 100"
                  className="h-28 w-full overflow-visible"
                  role="img"
                  aria-label="Gráfico de evolução do tempo médio por pergunta"
                >
                  {(() => {
                    const maxMs = Math.max(
                      ...evolutionRounds.map((r) => r.avgEffectiveResponseMs),
                      3000,
                    );
                    const minMs = 0;
                    const points = evolutionRounds.map((r, idx) => {
                      const x =
                        evolutionRounds.length === 1
                          ? 150
                          : 16 + (idx / (evolutionRounds.length - 1)) * 268;
                      const ratio = (r.avgEffectiveResponseMs - minMs) / (maxMs - minMs || 1);
                      const y = 84 - ratio * 68;
                      return { x, y, round: r };
                    });
                    const polyline = points.map((p) => `${p.x},${p.y}`).join(' ');

                    return (
                      <>
                        <line x1="12" y1="84" x2="288" y2="84" stroke="#CBD5E1" strokeWidth="1.5" />
                        <line
                          x1="12"
                          y1="16"
                          x2="288"
                          y2="16"
                          stroke="#E2E8F0"
                          strokeDasharray="4 4"
                          strokeWidth="1"
                        />
                        <polyline
                          fill="none"
                          stroke="#2563EB"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={polyline}
                        />
                        {points.map((p) => (
                          <g key={p.round.id}>
                            <circle
                              cx={p.x}
                              cy={p.y}
                              r="4.5"
                              fill="#FFFFFF"
                              stroke="#2563EB"
                              strokeWidth="2.5"
                            />
                            <text
                              x={p.x}
                              y={Math.max(11, p.y - 8)}
                              textAnchor="middle"
                              fontSize="9"
                              fontWeight="700"
                              fill="#1E293B"
                            >
                              {(p.round.avgEffectiveResponseMs / 1000).toFixed(1)}s
                            </text>
                          </g>
                        ))}
                      </>
                    );
                  })()}
                </svg>
              </div>
            </Card>
          )}

          {/* Evolução por Nível */}
          <Card>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Evolução por Nível ({modalityConfig.name})
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {TRAINING_LEVELS.map((lvl) => {
                const best = records.bestByLevel[lvl.level];
                const isCurrent = lvl.level === levelProgress.currentLevel;
                return (
                  <div
                    key={lvl.level}
                    className={[
                      'rounded-2xl border-2 p-3',
                      isCurrent
                        ? 'border-blue-400 bg-blue-50/70'
                        : 'border-slate-200 bg-slate-50/70',
                    ].join(' ')}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-bold text-slate-900">
                        {lvl.shortLabel} ({lvl.timeLimitSeconds}s)
                      </span>
                      {isCurrent && (
                        <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                          Atual
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs font-bold text-slate-600">
                      Rodadas: {best.roundsPlayed}
                    </p>
                    <p className="text-xs font-bold text-slate-600">
                      Recorde: {best.roundsPlayed > 0 ? `${best.bestCorrect}/30` : '—'}
                    </p>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Desempenho por Tabuada (2 ao 10) */}
          <Card>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Desempenho por Tabuada (2 ao 10)
            </h2>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {tableSummaries.map((item) => {
                const tone =
                  item.accuracyPercent === null
                    ? 'border-slate-200 bg-slate-50 text-slate-500'
                    : item.accuracyPercent >= 85
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : item.accuracyPercent >= 65
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : 'border-rose-300 bg-rose-50 text-rose-900';

                return (
                  <div
                    key={item.table}
                    className={`rounded-2xl border-2 p-2.5 text-center ${tone}`}
                  >
                    <p className="font-display text-base font-bold">Tab. {item.table}</p>
                    <p className="mt-0.5 font-display text-xl font-bold tabular-nums-strict">
                      {item.accuracyPercent !== null ? `${item.accuracyPercent}%` : '—'}
                    </p>
                    <p className="text-[11px] font-bold opacity-80 tabular-nums-strict">
                      {item.avgResponseMs !== null ? formatMs(item.avgResponseMs) : 'Sem dados'}
                    </p>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Multiplicações para reforçar */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-amber-600" />
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Para Reforçar
                </h2>
              </div>
              {modalityReinforcements.length > 0 && (
                <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-extrabold text-violet-800">
                  Reforços concluídos: {modalityReinforcements.length}
                </span>
              )}
            </div>
            {reinforcementFacts.length === 0 ? (
              <p className="mt-2 text-sm font-semibold text-emerald-700">
                Ótimo! Nenhuma multiplicação precisando de atenção especial até aqui.
              </p>
            ) : (
              <>
                <div className="mt-3 flex flex-col gap-2">
                  {reinforcementFacts.map((stat) => {
                    const acc = Math.round((stat.correctCount / stat.attempts) * 100);
                    const badgeTone =
                      stat.masteryStatus === 'needs_reinforcement'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-sky-100 text-sky-900';

                    return (
                      <div
                        key={stat.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-display text-lg font-bold text-slate-900">
                              {stat.prompt}
                            </p>
                            <span className={`rounded-lg px-2 py-0.5 text-[10px] font-extrabold ${badgeTone}`}>
                              {getMasteryLabel(stat.masteryStatus)}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-slate-500">
                            {stat.attempts} tentativas • Média{' '}
                            {formatMs(stat.avgResponseMs > 0 ? stat.avgResponseMs : null)} •{' '}
                            {formatLastOutcomeLabel(stat.lastOutcome)}
                          </p>
                        </div>
                        <span className="rounded-xl border border-slate-200 bg-white px-2.5 py-1 font-display text-sm font-bold text-slate-800">
                          {acc}%
                        </span>
                      </div>
                    );
                  })}
                </div>
                {onStartReinforcement && reinforcementTargets.length > 0 && (
                  <div className="mt-3">
                    <ActionButton
                      variant="primary"
                      size="md"
                      fullWidth
                      onClick={() => {
                        const maxLvl = reinforcementTargets.reduce<InterventionLevel>(
                          (max, item) =>
                            (item.recommendedLevel ?? 1) > max
                              ? (item.recommendedLevel ?? 1)
                              : max,
                          1,
                        );
                        onStartReinforcement(reinforcementTargets, maxLvl);
                      }}
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>Fazer reforço direcionado</span>
                    </ActionButton>
                  </div>
                )}
              </>
            )}
          </Card>

          {/* Histórico de Rodadas */}
          <Card>
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-blue-600" />
              <h2 className="font-display text-lg font-bold text-slate-900">
                Últimas Rodadas ({modalityRounds.length})
              </h2>
            </div>
            <div className="mt-3 flex flex-col gap-2">
              {modalityRounds.slice(0, 10).map((round) => (
                <div
                  key={round.id}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-base font-bold text-slate-900">
                        Rodada #{round.roundNumber}
                      </span>
                      <LevelBadge level={round.level} compact />
                    </div>
                    <p className="mt-0.5 text-xs font-bold text-slate-500">
                      {formatDateTime(round.completedAt)} • Média{' '}
                      {formatMs(round.avgEffectiveResponseMs)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-lg font-bold text-blue-700 tabular-nums-strict">
                      {round.correctCount}/30
                    </p>
                    <p className="text-[11px] font-bold text-slate-500">
                      {round.correctWithinTimeCount} no prazo
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}

      {/* Registros antigos sem modalidade (compatibilidade fiel sem inventar origem) */}
      {legacyRounds.length > 0 && (
        <Card>
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-slate-500" />
            <h2 className="font-display text-base font-bold text-slate-900">
              Histórico anterior preservado ({legacyRounds.length})
            </h2>
          </div>
          <p className="mt-1 text-xs font-semibold text-slate-600">
            Estas rodadas foram salvas antes da divisão em modalidades e permanecem intactas neste
            aparelho.
          </p>
          <div className="mt-2.5 flex flex-col gap-2">
            {legacyRounds.slice(0, 5).map((round) => (
              <div
                key={round.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2"
              >
                <div>
                  <span className="text-xs font-extrabold text-slate-700">
                    {formatModalityLabel(round.modality)} • Rodada #{round.roundNumber}
                  </span>
                  <p className="text-[11px] font-bold text-slate-500">
                    Nível {round.level} • Média {formatMs(round.avgEffectiveResponseMs)}
                  </p>
                </div>
                <span className="font-display text-base font-bold text-slate-800">
                  {round.correctCount}/{round.totalQuestions}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Ajustes do aparelho */}
      <Card>
        <h2 className="font-display text-lg font-bold text-slate-900">Preferências</h2>
        <div className="mt-3 flex flex-col gap-3">
          <button
            type="button"
            onClick={onToggleSound}
            className="touch-target flex items-center justify-between rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-3 text-left"
          >
            <div className="flex items-center gap-2.5">
              <Volume2 className="h-5 w-5 text-blue-600" />
              <span className="text-sm font-extrabold text-slate-800">Efeitos sonoros</span>
            </div>
            <span
              className={[
                'rounded-full px-3 py-1 text-xs font-extrabold',
                settings.soundEnabled
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-200 text-slate-600',
              ].join(' ')}
            >
              {settings.soundEnabled ? 'Ligado' : 'Desligado'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleReducedMotion}
            className="touch-target flex items-center justify-between rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-3 text-left"
          >
            <div>
              <span className="text-sm font-extrabold text-slate-800">Modo sem contagem</span>
              <p className="text-xs font-semibold text-slate-500">
                Reduz transições e inicia questões direto
              </p>
            </div>
            <span
              className={[
                'rounded-full px-3 py-1 text-xs font-extrabold',
                settings.reducedMotion
                  ? 'bg-blue-100 text-blue-800'
                  : 'bg-slate-200 text-slate-600',
              ].join(' ')}
            >
              {settings.reducedMotion ? 'Ativo' : 'Normal'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setCloseModalOpen(true)}
            className="touch-target flex items-center justify-center gap-2 rounded-2xl border-2 border-slate-200 bg-white px-4 py-3 text-sm font-extrabold text-slate-700 hover:bg-slate-50"
          >
            <Power className="h-4 w-4 text-slate-600" />
            <span>Como fechar o aplicativo</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="touch-target flex items-center justify-center gap-2 rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-sm font-extrabold text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-4 w-4" />
            <span>Reiniciar todo o progresso</span>
          </button>
        </div>
      </Card>

      <CloseAppModal open={closeModalOpen} onClose={() => setCloseModalOpen(false)} />

      <AdultSupportSummaryModal
        open={adultModalOpen}
        summary={learningMap.adultSupportNotice}
        onClose={() => setAdultModalOpen(false)}
      />

      <ConfirmModal
        open={confirmResetOpen}
        title="Apagar todo o progresso?"
        description="Isso vai zerar todas as rodadas, recordes, conquistas de todas as modalidades e voltar para o Nível 1. Essa ação não pode ser desfeita."
        confirmLabel="Apagar tudo"
        cancelLabel="Cancelar"
        onConfirm={() => {
          setConfirmResetOpen(false);
          onResetProgress();
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
}
