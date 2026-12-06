import {
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  Flame,
  Gauge,
  Home,
  Percent,
  RotateCcw,
  Sparkles,
  TimerOff,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-react';
import { ActionButton } from '../../components/ui/ActionButton';
import { Card } from '../../components/ui/Card';
import { LevelBadge } from '../../components/ui/LevelBadge';
import { ACHIEVEMENTS } from '../../core/achievements';
import { getNextGoalDescription } from '../../core/levels';
import type { AnswerRecord, RoundSummary, UserProfile } from '../../core/types';

export interface RoundResultScreenProps {
  summary: RoundSummary;
  answers: readonly AnswerRecord[];
  profile: UserProfile;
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
  onPlayAgain,
  onViewPerformance,
  onGoHome,
}: RoundResultScreenProps) {
  const missedAnswers = answers.filter((a) => a.outcome !== 'correct');
  const unlockedDefs = ACHIEVEMENTS.filter((def) =>
    summary.newlyUnlockedAchievements.includes(def.id),
  );
  const nextGoalText = getNextGoalDescription(profile.levelProgress);

  let headline = 'Ótimo treino!';
  let subtitle = 'Cada rodada deixa o seu raciocínio ainda mais rápido.';
  if (summary.promotedToLevel !== null) {
    headline = `Parabéns! Nível ${summary.promotedToLevel} desbloqueado!`;
    subtitle = 'Você manteve foco e velocidade em duas rodadas seguidas!';
  } else if (summary.masteredLevel4InRound) {
    headline = 'Desafio dos 7 Segundos Dominado!';
    subtitle = 'Incrível! Você atingiu o ritmo olímpico máximo!';
  } else if (summary.correctCount === summary.totalQuestions) {
    headline = 'Rodada Perfeita! 30 de 30!';
    subtitle = 'Precisão total do começo ao fim!';
  } else if (summary.qualifiedForPromotion) {
    headline = 'Rodada Elegível Concluída!';
    subtitle = 'Falta apenas mais 1 rodada assim para você subir de nível!';
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 pb-10 pt-5 safe-pt safe-pb">
      {/* Banner principal */}
      <Card
        tone={summary.promotedToLevel || summary.masteredLevel4InRound ? 'emerald' : 'blue'}
        className="text-center"
      >
        <div className="flex justify-center">
          <LevelBadge level={summary.level} />
        </div>
        <h1
          className={[
            'mt-3 font-display text-3xl font-bold leading-tight',
            summary.promotedToLevel || summary.masteredLevel4InRound
              ? 'text-emerald-950'
              : 'text-white',
          ].join(' ')}
        >
          {headline}
        </h1>
        <p
          className={[
            'mt-1.5 text-sm font-bold',
            summary.promotedToLevel || summary.masteredLevel4InRound
              ? 'text-emerald-800'
              : 'text-blue-100',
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

      {/* Situação de promoção e próximo objetivo */}
      <Card>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gauge className="h-5 w-5 text-blue-600" />
            <h2 className="font-display text-lg font-bold text-slate-900">
              Próximo Objetivo
            </h2>
          </div>
          <LevelBadge level={profile.levelProgress.currentLevel} compact />
        </div>
        <p className="mt-2 text-sm font-bold text-slate-700">{nextGoalText}</p>
        {!profile.levelProgress.level4Mastered && (
          <div className="mt-3 flex items-center gap-2">
            {[0, 1].map((slot) => {
              const filled = slot < profile.levelProgress.consecutiveQualifyingRounds;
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
                  {filled ? 'Rodada elegível!' : `Rodada ${slot + 1} de 2`}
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
          <span>Treinar de novo</span>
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
