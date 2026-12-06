import type {
  AnswerRecord,
  FactCoachMemoryRecord,
  FactMasteryStatus,
  FactStatRecord,
  InterruptionDiagnosticEntry,
  InterventionLevel,
  ReinforcementSessionRecord,
  RoundSummary,
  TrainingModality,
} from './types';

export type LearningPattern =
  | 'not_observed'
  | 'consolidated'
  | 'partial_understanding'
  | 'punctual_slip'
  | 'recurring_difficulty'
  | 'possible_prerequisite_gap';

export interface FactKnowledgeAssessment {
  factKey: string;
  factorA: number;
  factorB: number;
  product: number;
  prompt: string;
  categoryKey: string;
  observed: boolean;
  status: FactMasteryStatus;
  pattern: LearningPattern;
  accuracyPercent: number | null;
  avgResponseMs: number | null;
  totalEvidenceCount: number;
  distinctSessionsCount: number;
  interventionsCount: number;
  verifiedAfterIntervention: boolean;
  readyForConsolidation: boolean;
  recommendedInterventionLevel: InterventionLevel | null;
  needsAdultSupport: boolean;
  evidenceSummary: string;
}

export type LoadSignalType =
  | 'recent_error_rise'
  | 'repeated_round_errors'
  | 'response_slowdown'
  | 'frequent_interruptions'
  | 'unresolved_interventions';

export interface LearningLoadAssessment {
  shouldReducePressure: boolean;
  shouldSuggestBreak: boolean;
  signals: LoadSignalType[];
  supportiveMessage: string | null;
  disclaimer: string;
}

export interface AdultSupportDifficultyItem {
  factKey: string;
  prompt: string;
  attempts: number;
  accuracyPercent: number | null;
  detail: string;
}

export interface AdultSupportSummary {
  shouldNotifyAdult: boolean;
  contentWorked: string;
  observedDifficulties: AdultSupportDifficultyItem[];
  strategiesUsed: string[];
  resultsObtained: string;
  pointsNeedingSupport: string[];
  guidanceText: string;
  limitsDisclaimer: string;
}

export interface CoachNextStep {
  id: string;
  title: string;
  description: string;
  actionKind: 'intervention' | 'consolidation' | 'pause' | 'adult_support';
  interventionLevel?: InterventionLevel;
  targetFactKeys?: string[];
}

export const NON_CLINICAL_LOAD_DISCLAIMER =
  'Estes sinais ajudam a adaptar o ritmo do treino com acolhimento e não realizam diagnóstico psicológico, clínico ou cognitivo.';

export const COACH_LIMITS_DISCLAIMER =
  'O Tabuada Turbo é uma ferramenta digital de apoio à aprendizagem matemática e não substitui professores, responsáveis ou avaliações especializadas. Não realiza diagnósticos médicos, psicológicos ou neuropsicológicos.';

function parseFact(factKey: string): { factorA: number; factorB: number } | null {
  const parts = factKey.split('x');
  if (parts.length !== 2) {
    return null;
  }
  const a = Number(parts[0]);
  const b = Number(parts[1]);
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 2 || a > 10 || b < 2 || b > 10) {
    return null;
  }
  return { factorA: a, factorB: b };
}

function toLocalDayKey(timestampMs: number): string {
  const d = new Date(timestampMs);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export interface EvaluateFactKnowledgeInput {
  factKey: string;
  stat?: FactStatRecord;
  memory?: FactCoachMemoryRecord | null;
  roundAnswers?: readonly AnswerRecord[];
}

/**
 * Avalia individualmente o conhecimento de uma multiplicação combinando:
 * - acertos, erros e timeouts em rodadas;
 * - velocidade sem penalizar respostas corretas e legítimas mais lentas;
 * - histórico de intervenções pedagógicas e verificações em formatos variados;
 * - evidência em momentos distintos (nunca comprova domínio com 1 único acerto).
 */
export function evaluateFactKnowledge(
  input: EvaluateFactKnowledgeInput,
): FactKnowledgeAssessment {
  const parsed = parseFact(input.factKey) ?? { factorA: 2, factorB: 2 };
  const product = parsed.factorA * parsed.factorB;
  const prompt = `${parsed.factorA} × ${parsed.factorB}`;
  const stat = input.stat;
  const memory = input.memory ?? null;
  const roundAnswersForFact = (input.roundAnswers ?? []).filter(
    (a) => a.factKey === input.factKey,
  );
  const categoryKey =
    stat?.categoryKey ?? roundAnswersForFact[0]?.categoryKey ?? `table_${parsed.factorA}`;

  const roundAttemptsCount = stat
    ? Math.max(stat.attempts, roundAnswersForFact.length)
    : roundAnswersForFact.length;
  const roundCorrectCount = stat
    ? stat.correctCount
    : roundAnswersForFact.filter((a) => a.outcome === 'correct').length;
  const roundWrongCount = stat
    ? stat.wrongCount
    : roundAnswersForFact.filter((a) => a.outcome === 'wrong').length;
  const roundTimeoutCount = stat
    ? stat.timeoutCount
    : roundAnswersForFact.filter((a) => a.outcome === 'timeout').length;

  const verificationAttempts = memory?.verificationAttempts ?? 0;
  const verificationPasses = memory?.verificationPasses ?? 0;
  const interventionsCount = memory?.interventionsCount ?? 0;
  const totalEvidenceCount = roundAttemptsCount + verificationAttempts;

  const sessionDays = new Set<string>(memory?.distinctSessionDays ?? []);
  if (stat) {
    for (const r of stat.recentResults) {
      if (r.answeredAt > 0) {
        sessionDays.add(toLocalDayKey(r.answeredAt));
      }
    }
  }
  for (const a of roundAnswersForFact) {
    if (a.answeredAt > 0) {
      sessionDays.add(toLocalDayKey(a.answeredAt));
    }
  }
  const distinctSessionsCount =
    sessionDays.size > 0 ? sessionDays.size : totalEvidenceCount > 0 ? 1 : 0;

  const avgResponseMs =
    stat && stat.avgResponseMs > 0
      ? stat.avgResponseMs
      : roundAnswersForFact.length > 0
        ? Math.round(
            roundAnswersForFact.reduce((sum, a) => sum + a.responseTimeMs, 0) /
              roundAnswersForFact.length,
          )
        : null;

  const accuracyPercent =
    roundAttemptsCount > 0
      ? Math.round((roundCorrectCount / roundAttemptsCount) * 100)
      : verificationAttempts > 0
        ? Math.round((verificationPasses / verificationAttempts) * 100)
        : null;

  if (totalEvidenceCount === 0 && interventionsCount === 0) {
    return {
      factKey: input.factKey,
      factorA: parsed.factorA,
      factorB: parsed.factorB,
      product,
      prompt,
      categoryKey,
      observed: false,
      status: 'developing',
      pattern: 'not_observed',
      accuracyPercent: null,
      avgResponseMs: null,
      totalEvidenceCount: 0,
      distinctSessionsCount: 0,
      interventionsCount: 0,
      verifiedAfterIntervention: false,
      readyForConsolidation: false,
      recommendedInterventionLevel: null,
      needsAdultSupport: false,
      evidenceSummary: 'Ainda sem registros suficientes.',
    };
  }

  const verifiedAfterIntervention = memory?.lastVerificationPassed === true;
  const hasCurrentRoundFailure = roundAnswersForFact.some((a) => a.outcome !== 'correct');
  const totalFailures = roundWrongCount + roundTimeoutCount;

  const recentList =
    stat && stat.recentResults.length > 0
      ? stat.recentResults
      : roundAnswersForFact.map((a) => ({
          outcome: a.outcome,
          responseTimeMs: a.responseTimeMs,
          timeLimitMs: a.timeLimitMs,
          answeredAt: a.answeredAt,
        }));
  const lastTwo = recentList.slice(-2);
  const lastFour = recentList.slice(-4);
  const recentFailureInLastTwo =
    lastTwo.some((r) => r.outcome !== 'correct') || hasCurrentRoundFailure;
  const recentFailuresInLastFour = lastFour.filter((r) => r.outcome !== 'correct').length;

  const combinedTotal = roundAttemptsCount + verificationAttempts;
  const combinedCorrect = roundCorrectCount + verificationPasses;
  const combinedAccuracy = combinedTotal > 0 ? combinedCorrect / combinedTotal : 0;

  // Menos de 3 evidências nunca comprova domínio consistente (mesmo com acerto rápido)
  if (totalEvidenceCount < 3) {
    if (totalFailures === 0 && memory?.lastVerificationPassed !== false) {
      return {
        factKey: input.factKey,
        factorA: parsed.factorA,
        factorB: parsed.factorB,
        product,
        prompt,
        categoryKey,
        observed: true,
        status: 'developing',
        pattern: 'partial_understanding',
        accuracyPercent,
        avgResponseMs,
        totalEvidenceCount,
        distinctSessionsCount,
        interventionsCount,
        verifiedAfterIntervention,
        readyForConsolidation: true,
        recommendedInterventionLevel: null,
        needsAdultSupport: false,
        evidenceSummary:
          totalEvidenceCount === 1
            ? '1 acerto inicial registrado; precisa de novas confirmações para consolidar.'
            : `${totalEvidenceCount} acertos iniciais; pronto para consolidar em novos momentos.`,
      };
    }

    const level: InterventionLevel =
      memory && (memory.level2Count > 0 || (memory.level1Count > 0 && memory.lastVerificationPassed === false))
        ? 2
        : 1;
    const isRecurringEarly =
      totalFailures >= 2 || (interventionsCount >= 1 && memory?.lastVerificationPassed === false);

    return {
      factKey: input.factKey,
      factorA: parsed.factorA,
      factorB: parsed.factorB,
      product,
      prompt,
      categoryKey,
      observed: true,
      status: 'needs_reinforcement',
      pattern: isRecurringEarly ? 'recurring_difficulty' : 'punctual_slip',
      accuracyPercent,
      avgResponseMs,
      totalEvidenceCount,
      distinctSessionsCount,
      interventionsCount,
      verifiedAfterIntervention,
      readyForConsolidation: false,
      recommendedInterventionLevel: level,
      needsAdultSupport: false,
      evidenceSummary: isRecurringEarly
        ? 'Dificuldade inicial recorrente; recomendada explicação com nova estratégia.'
        : 'Dificuldade pontual observada; pronto para reforço direcionado.',
    };
  }

  const hasPossiblePrerequisiteGap =
    memory !== null &&
    ((memory.lastPrerequisiteCheck?.gapDetected === true &&
      memory.lastVerificationPassed !== true) ||
      (memory.level2Count >= 1 && memory.lastVerificationPassed === false) ||
      (memory.interventionsCount >= 2 &&
        memory.verificationPasses === 0 &&
        combinedAccuracy < 0.7));

  const hasMultiContextEvidence =
    distinctSessionsCount >= 2 ||
    (roundAttemptsCount >= 2 && verificationPasses >= 1) ||
    (roundAttemptsCount >= 4 && (stat?.lastSeenRoundNumber ?? 1) >= 2);

  const isConsolidated =
    totalEvidenceCount >= 3 &&
    combinedAccuracy >= 0.85 &&
    !recentFailureInLastTwo &&
    (interventionsCount === 0 || memory?.lastVerificationPassed === true) &&
    hasMultiContextEvidence;

  if (isConsolidated) {
    return {
      factKey: input.factKey,
      factorA: parsed.factorA,
      factorB: parsed.factorB,
      product,
      prompt,
      categoryKey,
      observed: true,
      status: 'mastered',
      pattern: 'consolidated',
      accuracyPercent,
      avgResponseMs,
      totalEvidenceCount,
      distinctSessionsCount,
      interventionsCount,
      verifiedAfterIntervention,
      readyForConsolidation: false,
      recommendedInterventionLevel: null,
      needsAdultSupport: false,
      evidenceSummary:
        verifiedAfterIntervention
          ? 'Consolidada após reforço e verificação em formatos variados.'
          : `Conhecimento consistente em ${totalEvidenceCount} evidências (${distinctSessionsCount} ${distinctSessionsCount === 1 ? 'momento' : 'momentos'}).`,
    };
  }

  const needsAdultSupport =
    memory !== null &&
    ((memory.interventionsCount >= 2 &&
      memory.level2Count + memory.level3Count >= 1 &&
      memory.lastVerificationPassed === false) ||
      (memory.level3Count >= 1 &&
        memory.lastVerificationPassed === false &&
        totalFailures >= 2));

  if (hasPossiblePrerequisiteGap) {
    return {
      factKey: input.factKey,
      factorA: parsed.factorA,
      factorB: parsed.factorB,
      product,
      prompt,
      categoryKey,
      observed: true,
      status: 'needs_reinforcement',
      pattern: 'possible_prerequisite_gap',
      accuracyPercent,
      avgResponseMs,
      totalEvidenceCount,
      distinctSessionsCount,
      interventionsCount,
      verifiedAfterIntervention,
      readyForConsolidation: false,
      recommendedInterventionLevel: 3,
      needsAdultSupport,
      evidenceSummary:
        'Dificuldade persistente após estratégias anteriores; verificar pré-requisitos de agrupamento e soma.',
    };
  }

  const hasSignificantErrors =
    (totalFailures >= 2 && combinedAccuracy < 0.8) ||
    recentFailuresInLastFour >= 2 ||
    hasCurrentRoundFailure ||
    memory?.lastVerificationPassed === false;

  if (hasSignificantErrors) {
    const isRecurring =
      totalFailures >= 2 ||
      recentFailuresInLastFour >= 2 ||
      (interventionsCount >= 1 &&
        (hasCurrentRoundFailure || memory?.lastVerificationPassed === false));

    let recommendedLevel: InterventionLevel = 1;
    if (memory && memory.level2Count >= 1 && memory.lastVerificationPassed !== true) {
      recommendedLevel = 3;
    } else if (
      (memory && memory.level1Count >= 1 && memory.lastVerificationPassed !== true) ||
      (isRecurring && interventionsCount >= 1)
    ) {
      recommendedLevel = 2;
    }

    return {
      factKey: input.factKey,
      factorA: parsed.factorA,
      factorB: parsed.factorB,
      product,
      prompt,
      categoryKey,
      observed: true,
      status: 'needs_reinforcement',
      pattern: isRecurring ? 'recurring_difficulty' : 'punctual_slip',
      accuracyPercent,
      avgResponseMs,
      totalEvidenceCount,
      distinctSessionsCount,
      interventionsCount,
      verifiedAfterIntervention,
      readyForConsolidation: false,
      recommendedInterventionLevel: recommendedLevel,
      needsAdultSupport,
      evidenceSummary:
        recommendedLevel === 2
          ? 'Dificuldade recorrente; o treinador vai explicar o raciocínio com estratégias diferentes.'
          : isRecurring
            ? 'Dificuldade recorrente observada; merece atenção com prática variada.'
            : 'Deslize pontual após tentativas anteriores; reforço breve recomendado.',
    };
  }

  const readyForConsolidation = combinedAccuracy >= 0.8 && !recentFailureInLastTwo;
  return {
    factKey: input.factKey,
    factorA: parsed.factorA,
    factorB: parsed.factorB,
    product,
    prompt,
    categoryKey,
    observed: true,
    status: 'developing',
    pattern: 'partial_understanding',
    accuracyPercent,
    avgResponseMs,
    totalEvidenceCount,
    distinctSessionsCount,
    interventionsCount,
    verifiedAfterIntervention,
    readyForConsolidation,
    recommendedInterventionLevel: null,
    needsAdultSupport: false,
    evidenceSummary: readyForConsolidation
      ? 'Acertos consistentes até aqui; falta confirmar em novo momento para consolidar.'
      : 'Compreensão parcial em evolução; continuar praticando com calma.',
  };
}

/**
 * Identifica sinais de sobrecarga, cansaço ou dificuldade momentânea
 * apenas para adaptar o ritmo com acolhimento (sem pretensão clínica).
 */
export function evaluateLearningLoadSignals(params: {
  rounds: readonly RoundSummary[];
  reinforcementSessions?: readonly ReinforcementSessionRecord[];
  interruptionDiagnostics?: readonly InterruptionDiagnosticEntry[];
  latestAnswers?: readonly AnswerRecord[];
  referenceNowMs?: number;
}): LearningLoadAssessment {
  const sortedRounds = [...params.rounds].sort((a, b) => b.completedAt - a.completedAt);
  const sortedSessions = [...(params.reinforcementSessions ?? [])].sort(
    (a, b) => b.completedAt - a.completedAt,
  );
  const referenceNow = params.referenceNowMs ?? Date.now();
  const signals: LoadSignalType[] = [];

  if (sortedRounds.length >= 1) {
    const latest = sortedRounds[0];
    const latestErrors = latest.wrongCount + latest.timeoutCount;
    const prevRounds = sortedRounds.slice(1, 3);
    const prevAvgAccuracy =
      prevRounds.length > 0
        ? prevRounds.reduce((sum, r) => sum + r.accuracyPercent, 0) / prevRounds.length
        : null;

    if (
      latestErrors >= 8 ||
      (prevAvgAccuracy !== null &&
        latest.accuracyPercent <= prevAvgAccuracy - 15 &&
        latestErrors >= 5)
    ) {
      signals.push('recent_error_rise');
    }

    if (prevRounds.length >= 2) {
      const prevAvgTime =
        prevRounds.reduce((sum, r) => sum + r.avgEffectiveResponseMs, 0) / prevRounds.length;
      if (
        prevAvgTime > 0 &&
        latest.avgEffectiveResponseMs >= prevAvgTime * 1.25 &&
        latest.avgEffectiveResponseMs - prevAvgTime >= 700
      ) {
        signals.push('response_slowdown');
      }
    }
  }

  if (params.latestAnswers && params.latestAnswers.length >= 3) {
    let consecutiveErrors = 0;
    let maxConsecutiveErrors = 0;
    for (const ans of params.latestAnswers) {
      if (ans.outcome !== 'correct') {
        consecutiveErrors += 1;
        maxConsecutiveErrors = Math.max(maxConsecutiveErrors, consecutiveErrors);
      } else {
        consecutiveErrors = 0;
      }
    }
    if (maxConsecutiveErrors >= 3) {
      signals.push('repeated_round_errors');
    }
  }

  const thirtyMinutesMs = 30 * 60 * 1000;
  const recentInterruptions = (params.interruptionDiagnostics ?? []).filter(
    (entry) => referenceNow - entry.timestamp <= thirtyMinutesMs && entry.timestamp <= referenceNow + 5000,
  );
  if (recentInterruptions.length >= 3) {
    signals.push('frequent_interruptions');
  }

  if (sortedSessions.length >= 2) {
    const lastTwo = sortedSessions.slice(0, 2);
    if (lastTwo.every((s) => s.stillNeedsAttentionFactKeys.length > 0)) {
      signals.push('unresolved_interventions');
    }
  }

  const shouldReducePressure = signals.length >= 1;
  const shouldSuggestBreak =
    signals.length >= 2 ||
    (signals.includes('recent_error_rise') && signals.includes('frequent_interruptions')) ||
    (signals.includes('recent_error_rise') && signals.includes('response_slowdown'));

  let supportiveMessage: string | null = null;
  if (shouldSuggestBreak) {
    supportiveMessage =
      'Uma pausa também faz parte da aprendizagem. Não precisamos ter pressa — quando quiser, retomamos sem cronômetro no reforço.';
  } else if (shouldReducePressure) {
    supportiveMessage =
      'Você está aprendendo. Podemos praticar um pouco mais com calma, sem pressa.';
  }

  return {
    shouldReducePressure,
    shouldSuggestBreak,
    signals,
    supportiveMessage,
    disclaimer: NON_CLINICAL_LOAD_DISCLAIMER,
  };
}

/**
 * Avalia os limites do treinador e prepara um resumo objetivo para
 * pais, responsáveis e professores quando diferentes intervenções não
 * trouxeram evidência suficiente de avanço.
 */
export function evaluateAdultSupportNotice(params: {
  modality: TrainingModality;
  assessments: readonly FactKnowledgeAssessment[];
  reinforcementSessions: readonly ReinforcementSessionRecord[];
}): AdultSupportSummary | null {
  const modalitySessions = [...params.reinforcementSessions]
    .filter((s) => s.modality === params.modality)
    .sort((a, b) => b.completedAt - a.completedAt);

  const persistentFacts = params.assessments.filter((item) => item.needsAdultSupport);

  const lastTwoSessions = modalitySessions.slice(0, 2);
  const consecutiveUnresolved =
    lastTwoSessions.length === 2 &&
    lastTwoSessions.every((s) => s.stillNeedsAttentionFactKeys.length > 0) &&
    lastTwoSessions.some((s) => (s.interventionLevel ?? 1) >= 2);

  if (persistentFacts.length === 0 && !consecutiveUnresolved) {
    return null;
  }

  const difficultyAssessments =
    persistentFacts.length > 0
      ? persistentFacts
      : params.assessments.filter((a) => a.status === 'needs_reinforcement');

  const observedDifficulties: AdultSupportDifficultyItem[] = difficultyAssessments
    .slice(0, 5)
    .map((item) => ({
      factKey: item.factKey,
      prompt: item.prompt,
      attempts: item.totalEvidenceCount,
      accuracyPercent: item.accuracyPercent,
      detail: item.evidenceSummary,
    }));

  const strategiesSet = new Set<string>();
  for (const session of modalitySessions) {
    for (const strat of session.strategiesUsed ?? []) {
      strategiesSet.add(strat);
    }
  }

  const totalSessions = modalitySessions.length;
  const totalVerifications = modalitySessions.reduce(
    (sum, s) => sum + s.verificationTotal,
    0,
  );
  const totalVerified = modalitySessions.reduce(
    (sum, s) => sum + s.verificationCorrect,
    0,
  );

  const pointsNeedingSupport = difficultyAssessments.slice(0, 5).map((item) =>
    item.pattern === 'possible_prerequisite_gap'
      ? `${item.prompt} — verificar compreensão de agrupamentos e soma repetida`
      : `${item.prompt} — acompanhar com prática guiada e estratégias visuais`,
  );

  return {
    shouldNotifyAdult: true,
    contentWorked: 'Multiplicação (tabuadas do 2 ao 10)',
    observedDifficulties,
    strategiesUsed:
      strategiesSet.size > 0
        ? Array.from(strategiesSet)
        : ['Reforço direcionado com grupos visuais e estratégias passo a passo'],
    resultsObtained: `${totalSessions} ${totalSessions === 1 ? 'intervenção realizada' : 'intervenções realizadas'} e ${totalVerified} de ${totalVerifications} verificações confirmadas.`,
    pointsNeedingSupport:
      pointsNeedingSupport.length > 0
        ? pointsNeedingSupport
        : ['Consolidar multiplicações que ainda apresentam hesitação após reforço.'],
    guidanceText:
      'Após tentar diferentes estratégias no aplicativo, algumas multiplicações ainda precisam de apoio humano. Compartilhar este resumo com pais, responsáveis ou com o professor ajuda a acompanhar a criança com tranquilidade.',
    limitsDisclaimer: COACH_LIMITS_DISCLAIMER,
  };
}
