import {
  BookOpen,
  Compass,
  HeartHandshake,
  Pause,
  Sparkles,
} from 'lucide-react';
import type { LearningMapSnapshot } from '../../core/learningMap';
import type { FactKnowledgeAssessment } from '../../core/mathCoach';
import { getModalityConfig } from '../../core/modalities';
import type { ReinforcementTarget } from '../../core/reinforcement';
import type { InterventionLevel } from '../../core/types';
import { ActionButton } from './ActionButton';
import { Card } from './Card';

export interface LearningMapCardProps {
  learningMap: LearningMapSnapshot;
  onStartIntervention?: (
    targets: ReinforcementTarget[],
    level?: InterventionLevel,
  ) => void;
  onOpenAdultSummary?: () => void;
}

function toReinforcementTargets(
  assessments: readonly FactKnowledgeAssessment[],
): ReinforcementTarget[] {
  return assessments.slice(0, 4).map((item) => ({
    factKey: item.factKey,
    factorA: item.factorA,
    factorB: item.factorB,
    product: item.product,
    prompt: item.prompt,
    categoryKey: item.categoryKey,
    priorityScore:
      (item.recommendedInterventionLevel ?? 1) * 3 +
      (item.accuracyPercent !== null ? (100 - item.accuracyPercent) / 25 : 1),
    reasons:
      item.pattern === 'possible_prerequisite_gap' || item.pattern === 'recurring_difficulty'
        ? ['recurring_difficulty', 'needs_reinforcement']
        : ['needs_reinforcement'],
    reasonLabel: 'Vamos fortalecer essa multiplicação!',
    masteryStatus: item.status,
    recommendedLevel: item.recommendedInterventionLevel ?? 1,
    accuracyPercent: item.accuracyPercent,
    avgResponseMs: item.avgResponseMs,
    roundMistakes: 0,
    roundTimeouts: 0,
  }));
}

export function LearningMapCard({
  learningMap,
  onStartIntervention,
  onOpenAdultSummary,
}: LearningMapCardProps) {
  const modalityConfig = getModalityConfig(learningMap.modality);
  const interventionRec = learningMap.nextRecommendations.find(
    (rec) => rec.actionKind === 'intervention',
  );

  return (
    <section aria-label="Mapa de Aprendizagem">
      <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Compass className="h-5 w-5 text-[#2457D6]" />
          <h2 className="font-display text-lg font-bold text-slate-900">
            Mapa de Aprendizagem
          </h2>
        </div>
        <span className="rounded-full bg-[#2457D6]/10 px-2.5 py-0.5 text-[11px] font-extrabold text-[#1B42A8]">
          {modalityConfig.name}
        </span>
      </div>

      <p className="mt-1 text-xs font-bold text-slate-500">
        Baseado somente nas respostas e verificações reais registradas neste aparelho
      </p>

      {/* Resumo de conhecimentos */}
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50 p-2.5">
          <p className="font-display text-2xl font-bold text-emerald-800 tabular-nums-strict">
            {learningMap.masteredFacts.length}
          </p>
          <p className="text-[11px] font-extrabold text-emerald-700">Dominados</p>
        </div>
        <div className="rounded-2xl border-2 border-sky-200 bg-sky-50 p-2.5">
          <p className="font-display text-2xl font-bold text-sky-800 tabular-nums-strict">
            {learningMap.developingFacts.length}
          </p>
          <p className="text-[11px] font-extrabold text-sky-700">Em evolução</p>
        </div>
        <div className="rounded-2xl border-2 border-amber-200 bg-amber-50 p-2.5">
          <p className="font-display text-2xl font-bold text-amber-900 tabular-nums-strict">
            {learningMap.needsReinforcementFacts.length}
          </p>
          <p className="text-[11px] font-extrabold text-amber-800">Para reforço</p>
        </div>
      </div>

      {/* Mapa das tabuadas do 2 ao 10 */}
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {learningMap.tableNodes.map((node) => {
          const styleMap = {
            mastered: 'border-emerald-300 bg-emerald-50 text-emerald-900',
            developing: 'border-sky-200 bg-sky-50 text-sky-900',
            needs_reinforcement: 'border-amber-300 bg-amber-50 text-amber-950',
            not_observed: 'border-slate-200 bg-slate-50 text-slate-500',
          } as const;

          return (
            <div
              key={node.table}
              className={`rounded-xl border px-2 py-2 text-center ${styleMap[node.status]}`}
            >
              <p className="font-display text-sm font-bold">×{node.table}</p>
              <p className="text-[10px] font-extrabold leading-tight">
                {node.status === 'not_observed'
                  ? 'Sem registro'
                  : node.accuracyPercent !== null
                    ? `${node.accuracyPercent}%`
                    : `${node.observedFactsCount} ${node.observedFactsCount === 1 ? 'conta' : 'contas'}`}
              </p>
            </div>
          );
        })}
      </div>

      {/* Intervenções realizadas */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-[#F6F8FC] px-3 py-2 text-xs font-bold text-slate-700">
        <span className="inline-flex items-center gap-1.5">
          <BookOpen className="h-4 w-4 text-[#8B5CF6]" />
          <span>
            Intervenções: {learningMap.interventionsSummary.totalCompleted} (N1:{' '}
            {learningMap.interventionsSummary.level1Count} • N2:{' '}
            {learningMap.interventionsSummary.level2Count} • N3:{' '}
            {learningMap.interventionsSummary.level3Count})
          </span>
        </span>
        <span className="text-emerald-700 font-extrabold">
          Verificadas: {learningMap.interventionsSummary.verifiedFactsCount}
        </span>
      </div>

      {/* Lacunas ou contas prontas para consolidação */}
      {learningMap.identifiedGaps.length > 0 && (
        <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-3 text-xs">
          <p className="font-extrabold text-amber-950">Lacunas observadas</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {learningMap.identifiedGaps.slice(0, 4).map((gap) => (
              <span
                key={gap.factKey}
                className="rounded-lg border border-amber-200 bg-white px-2 py-0.5 font-display text-sm font-bold text-slate-900"
              >
                {gap.prompt}
              </span>
            ))}
          </div>
        </div>
      )}

      {learningMap.readyForConsolidationFacts.length > 0 && (
        <div className="mt-2.5 rounded-2xl border border-sky-200 bg-sky-50/70 p-3 text-xs">
          <p className="font-extrabold text-sky-900">Prontas para consolidação</p>
          <p className="mt-0.5 font-semibold text-slate-700">
            {learningMap.readyForConsolidationFacts
              .slice(0, 5)
              .map((f) => f.prompt)
              .join(' • ')}
          </p>
        </div>
      )}

      {/* Aviso acolhedor de ritmo / descanso */}
      {learningMap.loadSignals.shouldReducePressure &&
        learningMap.loadSignals.supportiveMessage && (
          <div className="mt-3 flex items-start gap-2 rounded-2xl border border-blue-200 bg-blue-50/70 p-3 text-xs font-bold text-slate-700">
            <Pause className="mt-0.5 h-4 w-4 shrink-0 text-[#2457D6]" />
            <div>
              <p className="text-[#1B42A8]">{learningMap.loadSignals.supportiveMessage}</p>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                {learningMap.loadSignals.disclaimer}
              </p>
            </div>
          </div>
        )}

      {/* Próxima recomendação pedagógica */}
      {interventionRec &&
        learningMap.needsReinforcementFacts.length > 0 &&
        onStartIntervention && (
          <div className="mt-3 rounded-2xl border border-violet-200 bg-violet-50/70 p-3">
            <p className="text-xs font-extrabold text-[#6D28D9]">{interventionRec.title}</p>
            <p className="mt-0.5 text-xs font-semibold text-slate-700">
              {interventionRec.description}
            </p>
            <div className="mt-2.5">
              <ActionButton
                variant="primary"
                size="md"
                fullWidth
                onClick={() =>
                  onStartIntervention(
                    toReinforcementTargets(learningMap.needsReinforcementFacts),
                    interventionRec.interventionLevel,
                  )
                }
              >
                <Sparkles className="h-4 w-4" />
                <span>Iniciar etapa recomendada</span>
              </ActionButton>
            </div>
          </div>
        )}

      {/* Limites do treinador e encaminhamento humano */}
      {learningMap.adultSupportNotice && onOpenAdultSummary && (
        <div className="mt-3">
          <ActionButton
            variant="secondary"
            size="md"
            fullWidth
            onClick={onOpenAdultSummary}
          >
            <HeartHandshake className="h-4 w-4 text-[#8B5CF6]" />
            <span>Ver resumo para responsáveis</span>
          </ActionButton>
        </div>
      )}
      </Card>
    </section>
  );
}
