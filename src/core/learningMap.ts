import { MULTIPLICATION_TABLES } from '../modules/multiplication/generator';
import {
  evaluateAdultSupportNotice,
  evaluateFactKnowledge,
  evaluateLearningLoadSignals,
  type AdultSupportSummary,
  type CoachNextStep,
  type FactKnowledgeAssessment,
  type LearningLoadAssessment,
} from './mathCoach';
import type {
  FactCoachMemoryRecord,
  FactMasteryStatus,
  FactStatRecord,
  InterruptionDiagnosticEntry,
  InterventionLevel,
  ReinforcementSessionRecord,
  RoundSummary,
  TrainingModality,
} from './types';

export interface LearningMapTableNode {
  table: number;
  status: FactMasteryStatus | 'not_observed';
  statusLabel: string;
  observedFactsCount: number;
  masteredCount: number;
  needsReinforcementCount: number;
  accuracyPercent: number | null;
  avgResponseMs: number | null;
}

export interface LearningMapGap {
  factKey: string;
  prompt: string;
  description: string;
  recommendedLevel: InterventionLevel;
}

export interface LearningMapInterventionsSummary {
  totalCompleted: number;
  level1Count: number;
  level2Count: number;
  level3Count: number;
  verifiedFactsCount: number;
  lastSessionAt: number | null;
}

export interface LearningMapSnapshot {
  modality: TrainingModality;
  hasEvidence: boolean;
  assessments: FactKnowledgeAssessment[];
  masteredFacts: FactKnowledgeAssessment[];
  developingFacts: FactKnowledgeAssessment[];
  needsReinforcementFacts: FactKnowledgeAssessment[];
  readyForConsolidationFacts: FactKnowledgeAssessment[];
  identifiedGaps: LearningMapGap[];
  tableNodes: LearningMapTableNode[];
  interventionsSummary: LearningMapInterventionsSummary;
  nextRecommendations: CoachNextStep[];
  loadSignals: LearningLoadAssessment;
  adultSupportNotice: AdultSupportSummary | null;
}

export function buildLearningMap(params: {
  modality: TrainingModality;
  factStats: readonly FactStatRecord[];
  coachMemories: readonly FactCoachMemoryRecord[];
  reinforcementSessions: readonly ReinforcementSessionRecord[];
  rounds: readonly RoundSummary[];
  interruptionDiagnostics?: readonly InterruptionDiagnosticEntry[];
  referenceNowMs?: number;
}): LearningMapSnapshot {
  const modalityStats = params.factStats.filter(
    (s) => s.modality === params.modality && s.attempts > 0,
  );
  const modalityMemories = params.coachMemories.filter(
    (m) => m.modality === params.modality,
  );
  const modalitySessions = [...params.reinforcementSessions]
    .filter((s) => s.modality === params.modality)
    .sort((a, b) => b.completedAt - a.completedAt);
  const modalityRounds = [...params.rounds]
    .filter((r) => r.modality === params.modality)
    .sort((a, b) => b.completedAt - a.completedAt);

  const statByKey = new Map<string, FactStatRecord>();
  for (const stat of modalityStats) {
    statByKey.set(stat.factKey, stat);
  }
  const memoryByKey = new Map<string, FactCoachMemoryRecord>();
  for (const mem of modalityMemories) {
    memoryByKey.set(mem.factKey, mem);
  }

  const allFactKeys = new Set<string>([
    ...statByKey.keys(),
    ...memoryByKey.keys(),
  ]);

  const assessments: FactKnowledgeAssessment[] = [];
  for (const factKey of allFactKeys) {
    const assessment = evaluateFactKnowledge({
      factKey,
      stat: statByKey.get(factKey),
      memory: memoryByKey.get(factKey) ?? null,
    });
    if (assessment.observed) {
      assessments.push(assessment);
    }
  }

  const masteredFacts = assessments.filter((a) => a.status === 'mastered');
  const developingFacts = assessments.filter((a) => a.status === 'developing');
  const needsReinforcementFacts = assessments
    .filter((a) => a.status === 'needs_reinforcement')
    .sort(
      (a, b) =>
        (b.recommendedInterventionLevel ?? 1) - (a.recommendedInterventionLevel ?? 1) ||
        a.factKey.localeCompare(b.factKey),
    );
  const readyForConsolidationFacts = assessments.filter(
    (a) => a.readyForConsolidation && a.status === 'developing',
  );

  const identifiedGaps: LearningMapGap[] = needsReinforcementFacts
    .filter(
      (a) =>
        a.pattern === 'possible_prerequisite_gap' ||
        a.pattern === 'recurring_difficulty',
    )
    .map((a) => ({
      factKey: a.factKey,
      prompt: a.prompt,
      description: a.evidenceSummary,
      recommendedLevel: a.recommendedInterventionLevel ?? 2,
    }));

  const tableNodes: LearningMapTableNode[] = MULTIPLICATION_TABLES.map((table) => {
    const related = assessments.filter(
      (a) => a.factorA === table || a.factorB === table,
    );
    const observedFactsCount = related.length;
    const masteredCount = related.filter((a) => a.status === 'mastered').length;
    const needsReinforcementCount = related.filter(
      (a) => a.status === 'needs_reinforcement',
    ).length;

    let attempts = 0;
    let correct = 0;
    let weightedMs = 0;
    let timedAttempts = 0;

    for (const item of related) {
      const stat = statByKey.get(item.factKey);
      if (stat && stat.attempts > 0) {
        attempts += stat.attempts;
        correct += stat.correctCount;
        const avg = stat.avgResponseMs > 0 ? stat.avgResponseMs : stat.avgRecentResponseMs;
        if (avg > 0) {
          weightedMs += avg * stat.attempts;
          timedAttempts += stat.attempts;
        }
      }
    }

    let status: FactMasteryStatus | 'not_observed' = 'not_observed';
    let statusLabel = 'Não praticada';
    if (observedFactsCount > 0) {
      if (needsReinforcementCount > 0) {
        status = 'needs_reinforcement';
        statusLabel = 'Precisa de reforço';
      } else if (masteredCount === observedFactsCount && observedFactsCount >= 3) {
        status = 'mastered';
        statusLabel = 'Dominada';
      } else {
        status = 'developing';
        statusLabel = 'Em desenvolvimento';
      }
    }

    return {
      table,
      status,
      statusLabel,
      observedFactsCount,
      masteredCount,
      needsReinforcementCount,
      accuracyPercent: attempts > 0 ? Math.round((correct / attempts) * 100) : null,
      avgResponseMs: timedAttempts > 0 ? Math.round(weightedMs / timedAttempts) : null,
    };
  });

  let level1Count = 0;
  let level2Count = 0;
  let level3Count = 0;
  const verifiedSet = new Set<string>();

  for (const session of modalitySessions) {
    const lvl = session.interventionLevel ?? 1;
    if (lvl === 1) level1Count += 1;
    else if (lvl === 2) level2Count += 1;
    else if (lvl === 3) level3Count += 1;
    for (const key of session.verifiedFactKeys) {
      verifiedSet.add(key);
    }
  }

  const interventionsSummary: LearningMapInterventionsSummary = {
    totalCompleted: modalitySessions.length,
    level1Count,
    level2Count,
    level3Count,
    verifiedFactsCount: verifiedSet.size,
    lastSessionAt: modalitySessions.length > 0 ? modalitySessions[0].completedAt : null,
  };

  const loadSignals = evaluateLearningLoadSignals({
    rounds: modalityRounds,
    reinforcementSessions: modalitySessions,
    interruptionDiagnostics: params.interruptionDiagnostics,
    referenceNowMs: params.referenceNowMs,
  });

  const adultSupportNotice = evaluateAdultSupportNotice({
    modality: params.modality,
    assessments,
    reinforcementSessions: modalitySessions,
  });

  const nextRecommendations: CoachNextStep[] = [];

  if (needsReinforcementFacts.length > 0) {
    const topTargets = needsReinforcementFacts.slice(0, 4);
    const highestLevel = topTargets.reduce<InterventionLevel>(
      (maxLvl, item) =>
        (item.recommendedInterventionLevel ?? 1) > maxLvl
          ? (item.recommendedInterventionLevel ?? 1)
          : maxLvl,
      1,
    );
    const labelMap: Record<InterventionLevel, { title: string; desc: string }> = {
      1: {
        title: 'Nível 1: Reforço direcionado',
        desc: `Fortalecer ${topTargets.map((t) => t.prompt).join(', ')} com exemplos visuais e prática variada.`,
      },
      2: {
        title: 'Nível 2: Explicar de outra maneira',
        desc: `Trabalhar ${topTargets.map((t) => t.prompt).join(', ')} com novas estratégias de raciocínio.`,
      },
      3: {
        title: 'Nível 3: Reconstruir pré-requisitos',
        desc: `Verificar agrupamentos e somas antes de retomar ${topTargets.map((t) => t.prompt).join(', ')}.`,
      },
    };
    nextRecommendations.push({
      id: `rec-intervene-l${highestLevel}`,
      title: labelMap[highestLevel].title,
      description: labelMap[highestLevel].desc,
      actionKind: 'intervention',
      interventionLevel: highestLevel,
      targetFactKeys: topTargets.map((t) => t.factKey),
    });
  }

  if (loadSignals.shouldSuggestBreak && loadSignals.supportiveMessage) {
    nextRecommendations.push({
      id: 'rec-pause',
      title: 'Descanso acolhedor',
      description: loadSignals.supportiveMessage,
      actionKind: 'pause',
    });
  }

  if (readyForConsolidationFacts.length > 0) {
    const sample = readyForConsolidationFacts.slice(0, 4);
    nextRecommendations.push({
      id: 'rec-consolidate',
      title: 'Prontas para consolidar',
      description: `${sample.map((s) => s.prompt).join(', ')} tiveram acertos iniciais e podem ser confirmadas na próxima rodada.`,
      actionKind: 'consolidation',
      targetFactKeys: sample.map((s) => s.factKey),
    });
  }

  if (adultSupportNotice) {
    nextRecommendations.push({
      id: 'rec-adult-support',
      title: 'Acompanhamento de pais ou professor',
      description: adultSupportNotice.guidanceText,
      actionKind: 'adult_support',
    });
  }

  const hasEvidence =
    assessments.length > 0 || modalityRounds.length > 0 || modalitySessions.length > 0;

  return {
    modality: params.modality,
    hasEvidence,
    assessments,
    masteredFacts,
    developingFacts,
    needsReinforcementFacts,
    readyForConsolidationFacts,
    identifiedGaps,
    tableNodes,
    interventionsSummary,
    nextRecommendations,
    loadSignals,
    adultSupportNotice,
  };
}
