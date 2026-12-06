import {
  AlertCircle,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  Gauge,
  HeartHandshake,
  Home,
  Pause,
  Percent,
  RotateCcw,
  Sparkles,
  Target,
  TimerOff,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-react';
import { ActionButton } from '../../components/ui/ActionButton';
import { Card } from '../../components/ui/Card';
import { LevelBadge } from '../../components/ui/LevelBadge';
import {
  ACHIEVEMENTS,
  getUpcomingAchievementForLevel,
} from '../../core/achievements';
import {
  getApprovalMissingRequirement,
  getNextGoalDescription,
  getNextLevelTargetLabel,
} from '../../core/levels';
import type { AdultSupportSummary, LearningLoadAssessment } from '../../core/mathCoach';
import {
  formatModalityLabel,
  getModalityProgress,
  isValidModality,
} from '../../core/modalities';
import {
  identifyReinforcementTargets,
  type ReinforcementTarget,
} from '../../core/reinforcement';
import type {
  AnswerRecord,
  FactCoachMemoryRecord,
  FactStatRecord,
  InterventionLevel,
  RoundSummary,
  UserProfile,
} from '../../core/types';

export interface RoundResultScreenProps {
  summary: RoundSummary;
  answers: readonly AnswerRecord[];
  profile: UserProfile;
  factStats?: readonly FactStatRecord[];
  coachMemories?: readonly FactCoachMemoryRecord[];
  loadSignals?: LearningLoadAssessment;
  adultSupportNotice?: AdultSupportSummary | null;
  onStartReinforcement?: (
    targets: ReinforcementTarget[],
    level?: InterventionLevel,
  ) => void;
  onOpenAdultSummary?: () => void;
  onPlayAgain: () => void;
  onViewPerformance: () => void;
  onGoHome: () => void;
}

function formatSeconds(ms: number | null): string {
  if (ms === null) {
    return '—';
  }
  return `${(ms / 1000).toFixed(2).replace('.', ',')}s`;
}

export function RoundResultScreen({
  summary,
  answers,
  profile,
  factStats = [],
  coachMemories = [],
  loadSignals,
  adultSupportNotice = null,
  onStartReinforcement,
  onOpenAdultSummary,
  onPlayAgain,
  onViewPerformance,
  onGoHome,
}: RoundResultScreenProps) {
  const missedAnswers = answers.filter((a) => a.outcome !== 'correct');
  const unlockedDefs = ACHIEVEMENTS.filter((def) =>
    summary.newlyUnlockedAchievements.includes(def.id),
  );

  const modality = isValidModality(summary.modality)
    ? summary.modality
    : profile.selectedModality;
  const modalityData = getModalityProgress(profile, modality);
  const { levelProgress, unlockedAchievementIds } = modalityData;
  const modalityLabel = formatModalityLabel(summary.modality ?? modality);
  const modalityFactStats = factStats.filter((stat) => stat.modality === modality);
  const modalityMemories = coachMemories.filter((mem) => mem.modality === modality);

  const isRoundApproved =
    summary.qualifiedForPromotion ||
    (summary.totalQuestions >= 30 &&
      summary.correctCount === 30 &&
      summary.correctWithinTimeCount === 30 &&
      summary.wrongCount === 0 &&
      summary.timeoutCount === 0);

  const reinforcementTargets = !isRoundApproved
    ? identifyReinforcementTargets({
        roundAnswers: answers,
        factStats: modalityFactStats,
        coachMemories: modalityMemories,
        maxTargets: 4,
      })
    : [];

  const recommendedLevel: InterventionLevel = reinforcementTargets.reduce<InterventionLevel>(
    (maxLvl, item) =>
      (item.recommendedLevel ?? 1) > maxLvl ? (item.recommendedLevel ?? 1) : maxLvl,
    1,
  );

  const missingRequirementText = getApprovalMissingRequirement(summary);
  const nextGoalText = getNextGoalDescription(levelProgress);
  const nextLevelTarget = getNextLevelTargetLabel(levelProgress);
  const upcomingAchievement = getUpcomingAchievementForLevel(
    levelProgress,
    unlockedAchievementIds,
  );

  let headline = 'VOCÊ ESTÁ APRENDENDO!';
  let subtitle =
    missingRequirementText ??
    'Continue praticando cada pergunta com atenção e calma para chegar aos 30/30 no prazo!';

  if (isRoundApproved) {
    headline = 'INCRÍVEL! VOCÊ CONSEGUIU!';
    if (summary.promotedToLevel !== null) {
      subtitle = `Parabéns! Com duas rodadas seguidas de 30/30 no prazo, você desbloqueou o Nível ${summary.promotedToLevel} no modo ${modalityLabel}!`;
    } else if (summary.masteredLevel4InRound) {
      subtitle = `Desafio dos 7 Segundos dominado no modo ${modalityLabel}! Ritmo olímpico conquistado!`;
    } else if (levelProgress.level4Mastered) {
      subtitle = 'Rodada perfeita de 30/30 dentro do tempo no Nível Máximo!';
    } else {
      subtitle = `Rodada perfeita de 30/30 dentro do tempo! Falta apenas mais 1 rodada assim para avançar ao próximo nível!`;
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 pb-10 pt-5 safe-pt safe-pb">
      {/* Banner principal */}
      <Card tone={isRoundApproved ? 'emerald' : 'blue'} className="text-center">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            className={[
              'rounded-full px-3 py-1 text-xs font-extrabold uppercase',
              isRoundApproved
                ? 'bg-emerald-900/10 text-emerald-950'
                : 'bg-white/20 text-white',
            ].join(' ')}
          >
            Modo {modalityLabel}
          </span>
          <LevelBadge level={summary.level} />
          <span
            className={[
              'rounded-full px-3 py-1 text-xs font-extrabold uppercase',
              isRoundApproved
                ? 'bg-white text-emerald-800'
                : 'bg-[#FFC928] text-slate-950',
            ].join(' ')}
          >
            {isRoundApproved ? 'Aprovada • 30/30 no prazo' : 'Meta: 30/30 no prazo'}
          </span>
        </div>

        <h1
          className={[
            'mt-3 font-display text-3xl font-bold leading-tight',
            isRoundApproved ? 'text-emerald-950' : 'text-white',
          ].join(' ')}
        >
          {headline}
        </h1>
        <p
          className={[
            'mt-1.5 text-sm font-bold',
            isRoundApproved ? 'text-emerald-900' : 'text-blue-100',
          ].join(' ')}
        >
          {subtitle}
        </p>

        <div className="mt-4 inline-flex items-baseline gap-2 rounded-3xl bg-white px-6 py-3 text-slate-900 shadow-md">
          <span className="font-display text-5xl font-bold text-blue-700 tabular-nums-strict">
            {summary.correctCount}
          </span>
          <span className="font-display text-2xl font-bold text-slate-400">
            / {summary.totalQuestions}
          </span>
          <span className="ml-1 text-sm font-extrabold uppercase text-emerald-700">
            acertos
          </span>
        </div>
      </Card>

      {/* O que faltou para aprovação quando não aprovada */}
      {!isRoundApproved && missingRequirementText && (
        <Card tone="amber" className="py-3.5">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF8738]" />
            <div>
              <h2 className="font-display text-base font-bold text-amber-950">
                O que faltou para aprovar nesta rodada
              </h2>
              <p className="mt-0.5 text-xs font-bold leading-relaxed text-amber-900">
                {missingRequirementText}
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Reforço direcionado antes de repetir 30 perguntas */}
      {!isRoundApproved && reinforcementTargets.length > 0 && (
        <Card tone="purple">
          <div className="flex items-start gap-2.5">
            <BookOpen className="mt-0.5 h-5 w-5 shrink-0 text-[#8B5CF6]" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Reforço direcionado
                </h2>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-[#6D28D9]">
                  Nível {recommendedLevel}
                </span>
              </div>
              <p className="mt-0.5 text-xs font-bold leading-relaxed text-slate-700">
                {recommendedLevel === 3
                  ? 'Vamos verificar agrupamentos e somas de apoio antes de retomar as multiplicações, sem cronômetro!'
                  : recommendedLevel === 2
                    ? 'Vamos explicar estas multiplicações por outro caminho e praticar em formatos variados!'
                    : 'Antes de repetir 30 perguntas, vamos fortalecer as multiplicações que merecem mais atenção com exemplos, prática variada e verificação!'}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {reinforcementTargets.map((target) => (
                  <span
                    key={target.factKey}
                    className="rounded-xl border border-violet-200 bg-white px-2.5 py-1 font-display text-sm font-bold text-slate-900"
                  >
                    {target.prompt}
                  </span>
                ))}
              </div>
              {onStartReinforcement && (
                <div className="mt-3">
                  <ActionButton
                    variant="primary"
                    size="lg"
                    fullWidth
                    onClick={() =>
                      onStartReinforcement(reinforcementTargets, recommendedLevel)
                    }
                  >
                    <Sparkles className="h-5 w-5" />
                    <span>Fazer reforço direcionado</span>
                  </ActionButton>
                </div>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* Aviso acolhedor de pausa/ritmo sem pressão quando indicado */}
      {!isRoundApproved &&
        loadSignals?.shouldReducePressure &&
        loadSignals.supportiveMessage && (
          <Card className="border-blue-200 bg-blue-50/70 py-3.5">
            <div className="flex items-start gap-2.5">
              <Pause className="mt-0.5 h-5 w-5 shrink-0 text-[#2457D6]" />
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Uma pausa também faz parte da aprendizagem.
                </h2>
                <p className="mt-0.5 text-xs font-bold text-slate-700">
                  {loadSignals.supportiveMessage}
                </p>
                <div className="mt-2.5">
                  <ActionButton variant="secondary" size="md" onClick={onGoHome}>
                    <span>Fazer uma pausa</span>
                  </ActionButton>
                </div>
              </div>
            </div>
          </Card>
        )}

      {/* Encaminhamento respeitoso a pais ou professor quando o limite for atingido */}
      {adultSupportNotice && onOpenAdultSummary && (
        <ActionButton
          variant="secondary"
          size="md"
          fullWidth
          onClick={onOpenAdultSummary}
        >
          <HeartHandshake className="h-4 w-4 text-[#8B5CF6]" />
          <span>Resumo para pais ou professor</span>
        </ActionButton>
      )}

      {/* Novos recordes pessoais */}
      {summary.brokenRecords.length > 0 && (
        <Card tone="amber" className="py-3.5">
          <div className="flex items-center gap-2 text-amber-900">
            <Trophy className="h-5 w-5 text-amber-600" />
            <h2 className="font-display text-lg font-bold">Novo Recorde Pessoal!</h2>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {summary.brokenRecords.map((label) => (
              <span
                key={label}
                className="rounded-full bg-amber-400/40 px-3 py-1 text-xs font-extrabold text-amber-950"
              >
                {label}
              </span>
            ))}
          </div>
        </Card>
      )}

      {/* Métricas completas da rodada */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <Card className="p-3">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            <span>No prazo</span>
          </div>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums-strict">
            {summary.correctWithinTimeCount}
          </p>
        </Card>

        <Card className="p-3">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-blue-700">
            <Percent className="h-4 w-4" />
            <span>Precisão</span>
          </div>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums-strict">
            {summary.accuracyPercent}%
          </p>
        </Card>

        <Card className="p-3">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-rose-600">
            <XCircle className="h-4 w-4" />
            <span>Erros de cálculo</span>
          </div>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums-strict">
            {summary.wrongCount}
          </p>
        </Card>

        <Card className="p-3">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-700">
            <TimerOff className="h-4 w-4" />
            <span>Tempo esgotado</span>
          </div>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums-strict">
            {summary.timeoutCount}
          </p>
        </Card>

        <Card className="p-3">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-indigo-700">
            <Clock className="h-4 w-4" />
            <span>Tempo médio</span>
          </div>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums-strict">
            {formatSeconds(summary.avgEffectiveResponseMs)}
          </p>
        </Card>

        <Card className="p-3">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-700">
            <Zap className="h-4 w-4" />
            <span>Melhor tempo</span>
          </div>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums-strict">
            {formatSeconds(summary.bestResponseMs)}
          </p>
        </Card>

        <Card className="col-span-2 p-3 sm:col-span-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-orange-600">
              <Flame className="h-4 w-4" />
              <span>Maior sequência de acertos</span>
            </div>
            <p className="font-display text-xl font-bold text-slate-900 tabular-nums-strict">
              {summary.maxStreak} seguidas
            </p>
          </div>
        </Card>
      </div>

      {/* Próximo nível e conquista correspondente */}
      <Card>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gauge className="h-5 w-5 text-blue-600" />
            <h2 className="font-display text-lg font-bold text-slate-900">
              Próximo Desafio ({modalityLabel})
            </h2>
          </div>
          <LevelBadge level={levelProgress.currentLevel} compact />
        </div>
        <p className="mt-2 text-sm font-bold text-slate-700">{nextGoalText}</p>

        <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
          <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-[#F6F8FC] p-2.5">
            <Target className="mt-0.5 h-4 w-4 shrink-0 text-[#2457D6]" />
            <div>
              <p className="font-extrabold text-slate-700">Próximo nível</p>
              <p className="font-bold text-slate-600">{nextLevelTarget}</p>
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-xl border border-violet-200 bg-violet-50/70 p-2.5">
            <Award className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5CF6]" />
            <div>
              <p className="font-extrabold text-violet-900">Próxima conquista</p>
              <p className="font-bold text-slate-800">
                {upcomingAchievement
                  ? upcomingAchievement.title
                  : 'Todas as medalhas conquistadas!'}
              </p>
            </div>
          </div>
        </div>

        {!levelProgress.level4Mastered && (
          <div className="mt-3 flex items-center gap-2">
            {[0, 1].map((slot) => {
              const filled = slot < levelProgress.consecutiveQualifyingRounds;
              return (
                <div
                  key={slot}
                  className={[
                    'flex h-9 flex-1 items-center justify-center rounded-xl border-2 text-xs font-extrabold',
                    filled
                      ? 'border-emerald-500 bg-emerald-100 text-emerald-800'
                      : 'border-slate-200 bg-slate-50 text-slate-400',
                  ].join(' ')}
                >
                  {filled ? '30/30 no prazo!' : `Rodada ${slot + 1} de 2`}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Novas conquistas desbloqueadas */}
      {unlockedDefs.length > 0 && (
        <Card tone="purple">
          <div className="flex items-center gap-2 text-violet-900">
            <Award className="h-5 w-5 text-violet-600" />
            <h2 className="font-display text-lg font-bold">Conquistas Desbloqueadas!</h2>
          </div>
          <div className="mt-2.5 flex flex-col gap-2">
            {unlockedDefs.map((ach) => (
              <div
                key={ach.id}
                className="flex items-center gap-2.5 rounded-2xl border border-violet-200 bg-white px-3 py-2"
              >
                <Sparkles className="h-5 w-5 shrink-0 text-amber-500" />
                <div>
                  <p className="text-sm font-extrabold text-slate-900">{ach.title}</p>
                  <p className="text-xs font-semibold text-slate-600">{ach.description}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Revisão diferenciando erro matemático e tempo esgotado */}
      {missedAnswers.length > 0 && (
        <Card>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Para revisar agora ({missedAnswers.length})
          </h2>
          <p className="text-xs font-bold text-slate-500">
            Veja onde houve erro de cálculo ou tempo esgotado:
          </p>
          <div className="mt-3 flex flex-col gap-2">
            {missedAnswers.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"
              >
                <div>
                  <span className="font-display text-lg font-bold text-slate-900">
                    {item.prompt} = {item.correctAnswer}
                  </span>
                  <p className="text-xs font-bold text-slate-500">
                    {item.outcome === 'timeout'
                      ? 'Sem resposta dentro do limite'
                      : `Você tocou em ${item.selectedAnswer}`}
                  </p>
                </div>
                <span
                  className={[
                    'rounded-xl px-2.5 py-1 text-[11px] font-extrabold',
                    item.outcome === 'timeout'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-rose-100 text-rose-800',
                  ].join(' ')}
                >
                  {item.outcome === 'timeout' ? 'Tempo esgotado' : 'Erro de cálculo'}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Botões de ação */}
      <div className="mt-1 flex flex-col gap-3">
        <ActionButton variant="success" size="xl" fullWidth onClick={onPlayAgain}>
          <RotateCcw className="h-5 w-5" />
          <span>{isRoundApproved ? 'Treinar de novo' : 'Tentar novamente'}</span>
        </ActionButton>
        <div className="grid grid-cols-2 gap-3">
          <ActionButton variant="secondary" size="lg" fullWidth onClick={onViewPerformance}>
            <BarChart3 className="h-5 w-5 text-blue-600" />
            <span>Desempenho</span>
          </ActionButton>
          <ActionButton variant="secondary" size="lg" fullWidth onClick={onGoHome}>
            <Home className="h-5 w-5 text-slate-600" />
            <span>Início</span>
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
