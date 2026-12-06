import { describe, expect, it } from 'vitest';
import {
  CURRICULUM_GRAPH,
  evaluateNodeReadiness,
  getActiveMultiplicationGroups,
  getNodePrerequisites,
  getPlannedCurriculumModules,
  type CurriculumNodeId,
} from '../../src/core/curriculumGraph';
import {
  COACH_LIMITS_DISCLAIMER,
  NON_CLINICAL_LOAD_DISCLAIMER,
  evaluateAdultSupportNotice,
  evaluateFactKnowledge,
  evaluateLearningLoadSignals,
} from '../../src/core/mathCoach';
import type {
  AnswerRecord,
  FactCoachMemoryRecord,
  FactStatRecord,
  InterruptionDiagnosticEntry,
  ReinforcementSessionRecord,
  RoundSummary,
} from '../../src/core/types';

function makeStat(overrides: Partial<FactStatRecord> = {}): FactStatRecord {
  return {
    id: 'multiplication:normal:7x8',
    moduleId: 'multiplication',
    modality: 'normal',
    factKey: '7x8',
    categoryKey: 'table_7',
    prompt: '7 × 8',
    attempts: 1,
    correctCount: 1,
    wrongCount: 0,
    timeoutCount: 0,
    totalResponseTimeMs: 1500,
    avgResponseMs: 1500,
    recentResults: [
      { outcome: 'correct', responseTimeMs: 1500, timeLimitMs: 10_000, answeredAt: 1000 },
    ],
    avgRecentResponseMs: 1500,
    lastOutcome: 'correct',
    lastResponseTimeMs: 1500,
    difficultyFrequency: 0,
    difficultyScore: 0.05,
    masteryStatus: 'developing',
    lastSeenRoundNumber: 1,
    updatedAt: 1000,
    ...overrides,
  };
}

function makeMemory(
  overrides: Partial<FactCoachMemoryRecord> = {},
): FactCoachMemoryRecord {
  return {
    id: 'multiplication:normal:7x8',
    moduleId: 'multiplication',
    modality: 'normal',
    factKey: '7x8',
    interventionsCount: 0,
    level1Count: 0,
    level2Count: 0,
    level3Count: 0,
    strategiesTried: [],
    verificationAttempts: 0,
    verificationPasses: 0,
    consecutiveVerificationPasses: 0,
    lastInterventionLevel: null,
    lastVerificationPassed: null,
    lastPrerequisiteCheck: null,
    distinctSessionDays: [],
    updatedAt: 1000,
    ...overrides,
  };
}

function makeRoundSummary(overrides: Partial<RoundSummary> = {}): RoundSummary {
  return {
    id: 'r1',
    moduleId: 'multiplication',
    modality: 'normal',
    roundNumber: 1,
    level: 1,
    timeLimitMs: 10_000,
    totalQuestions: 30,
    correctCount: 28,
    wrongCount: 2,
    timeoutCount: 0,
    correctWithinTimeCount: 28,
    accuracyPercent: 93,
    avgResponseMs: 2500,
    avgEffectiveResponseMs: 2500,
    bestResponseMs: 1200,
    maxStreak: 15,
    qualifiedForPromotion: false,
    promotedToLevel: null,
    masteredLevel4InRound: false,
    brokenRecords: [],
    newlyUnlockedAchievements: [],
    startedAt: 1000,
    completedAt: 50_000,
    ...overrides,
  };
}

describe('Treinador Matemático Inteligente (mathCoach e curriculumGraph)', () => {
  it('não comprova domínio com 1 único acerto rápido', () => {
    const assessment = evaluateFactKnowledge({
      factKey: '7x8',
      stat: makeStat({
        attempts: 1,
        correctCount: 1,
        avgResponseMs: 900,
        recentResults: [
          { outcome: 'correct', responseTimeMs: 900, timeLimitMs: 10_000, answeredAt: 1000 },
        ],
      }),
    });

    expect(assessment.observed).toBe(true);
    expect(assessment.status).toBe('developing');
    expect(assessment.pattern).toBe('partial_understanding');
    expect(assessment.readyForConsolidation).toBe(true);
  });

  it('trata respostas corretas e mais lentas como conhecimento legítimo e consolida em múltiplos momentos', () => {
    const day1 = new Date('2026-04-01T10:00:00Z').getTime();
    const day2 = new Date('2026-04-02T10:00:00Z').getTime();

    const slowConsistent = evaluateFactKnowledge({
      factKey: '6x8',
      stat: makeStat({
        factKey: '6x8',
        attempts: 3,
        correctCount: 3,
        wrongCount: 0,
        timeoutCount: 0,
        avgResponseMs: 8400,
        recentResults: [
          { outcome: 'correct', responseTimeMs: 8300, timeLimitMs: 10_000, answeredAt: day1 },
          { outcome: 'correct', responseTimeMs: 8500, timeLimitMs: 10_000, answeredAt: day1 + 5000 },
          { outcome: 'correct', responseTimeMs: 8400, timeLimitMs: 10_000, answeredAt: day2 },
        ],
        lastSeenRoundNumber: 2,
      }),
    });

    expect(slowConsistent.status).toBe('mastered');
    expect(slowConsistent.pattern).toBe('consolidated');
    expect(slowConsistent.recommendedInterventionLevel).toBeNull();
  });

  it('seleciona progressivamente Nível 1, Nível 2 e Nível 3 conforme histórico de intervenções', () => {
    // Dificuldade inicial -> Nível 1
    const level1 = evaluateFactKnowledge({
      factKey: '7x8',
      stat: makeStat({
        attempts: 2,
        correctCount: 1,
        wrongCount: 1,
        recentResults: [
          { outcome: 'correct', responseTimeMs: 3000, timeLimitMs: 10_000, answeredAt: 1000 },
          { outcome: 'wrong', responseTimeMs: 4200, timeLimitMs: 10_000, answeredAt: 2000 },
        ],
      }),
    });
    expect(level1.status).toBe('needs_reinforcement');
    expect(level1.recommendedInterventionLevel).toBe(1);

    // Já fez Nível 1 sem passar na verificação -> escala para Nível 2
    const level2 = evaluateFactKnowledge({
      factKey: '7x8',
      stat: makeStat({
        attempts: 4,
        correctCount: 2,
        wrongCount: 2,
        recentResults: [
          { outcome: 'wrong', responseTimeMs: 4000, timeLimitMs: 10_000, answeredAt: 1000 },
          { outcome: 'wrong', responseTimeMs: 4200, timeLimitMs: 10_000, answeredAt: 2000 },
        ],
      }),
      memory: makeMemory({
        interventionsCount: 1,
        level1Count: 1,
        verificationAttempts: 1,
        verificationPasses: 0,
        lastInterventionLevel: 1,
        lastVerificationPassed: false,
      }),
    });
    expect(level2.pattern).toBe('recurring_difficulty');
    expect(level2.recommendedInterventionLevel).toBe(2);

    // Já fez Nível 2 sem passar na verificação -> escala para Nível 3 e sinaliza apoio adulto após persistência
    const level3 = evaluateFactKnowledge({
      factKey: '7x8',
      stat: makeStat({
        attempts: 5,
        correctCount: 2,
        wrongCount: 3,
        recentResults: [
          { outcome: 'wrong', responseTimeMs: 4000, timeLimitMs: 10_000, answeredAt: 1000 },
          { outcome: 'wrong', responseTimeMs: 4500, timeLimitMs: 10_000, answeredAt: 2000 },
        ],
      }),
      memory: makeMemory({
        interventionsCount: 2,
        level1Count: 1,
        level2Count: 1,
        verificationAttempts: 2,
        verificationPasses: 0,
        lastInterventionLevel: 2,
        lastVerificationPassed: false,
      }),
    });
    expect(level3.pattern).toBe('possible_prerequisite_gap');
    expect(level3.recommendedInterventionLevel).toBe(3);
    expect(level3.needsAdultSupport).toBe(true);
  });

  it('identifica sinais de sobrecarga/cansaço e sugere pausa sem diagnóstico clínico', () => {
    const now = 2_000_000;
    const rounds: RoundSummary[] = [
      makeRoundSummary({
        id: 'r3',
        roundNumber: 3,
        accuracyPercent: 60,
        wrongCount: 9,
        timeoutCount: 3,
        avgEffectiveResponseMs: 6500,
        completedAt: now,
      }),
      makeRoundSummary({
        id: 'r2',
        roundNumber: 2,
        accuracyPercent: 90,
        wrongCount: 3,
        avgEffectiveResponseMs: 3200,
        completedAt: now - 100_000,
      }),
      makeRoundSummary({
        id: 'r1',
        roundNumber: 1,
        accuracyPercent: 93,
        wrongCount: 2,
        avgEffectiveResponseMs: 3000,
        completedAt: now - 200_000,
      }),
    ];

    const diagnostics: InterruptionDiagnosticEntry[] = [1, 2, 3].map((idx) => ({
      id: `d-${idx}`,
      timestamp: now - idx * 60_000,
      reason: 'background_resume',
      moduleId: 'multiplication',
      modality: 'normal',
      level: 1,
      questionIndex: idx,
    }));

    const latestAnswers: AnswerRecord[] = [0, 1, 2].map((idx) => ({
      id: `a-${idx}`,
      roundId: 'r3',
      moduleId: 'multiplication',
      modality: 'normal',
      level: 1,
      questionIndex: idx,
      questionId: `q-${idx}`,
      prompt: '7 × 8',
      factKey: '7x8',
      categoryKey: 'table_7',
      options: [56, 54, 48, 64],
      correctAnswer: 56,
      selectedAnswer: 54,
      outcome: 'wrong',
      withinTimeLimit: true,
      responseTimeMs: 5000,
      timeLimitMs: 10_000,
      answeredAt: now - 1000,
    }));

    const load = evaluateLearningLoadSignals({
      rounds,
      interruptionDiagnostics: diagnostics,
      latestAnswers,
      referenceNowMs: now,
    });

    expect(load.shouldReducePressure).toBe(true);
    expect(load.shouldSuggestBreak).toBe(true);
    expect(load.signals).toContain('recent_error_rise');
    expect(load.signals).toContain('response_slowdown');
    expect(load.signals).toContain('repeated_round_errors');
    expect(load.signals).toContain('frequent_interruptions');
    expect(load.supportiveMessage).toContain('Uma pausa também faz parte da aprendizagem');
    expect(load.disclaimer).toBe(NON_CLINICAL_LOAD_DISCLAIMER);
  });

  it('gera resumo objetivo para responsáveis/professor respeitando os limites do treinador', () => {
    const assessment = evaluateFactKnowledge({
      factKey: '7x8',
      stat: makeStat({
        attempts: 6,
        correctCount: 2,
        wrongCount: 3,
        timeoutCount: 1,
        recentResults: [
          { outcome: 'wrong', responseTimeMs: 4500, timeLimitMs: 10_000, answeredAt: 1000 },
          { outcome: 'timeout', responseTimeMs: 10_000, timeLimitMs: 10_000, answeredAt: 2000 },
        ],
      }),
      memory: makeMemory({
        interventionsCount: 2,
        level1Count: 1,
        level2Count: 1,
        strategiesTried: ['Separe em 5 + 2', 'Quebre o 8 ao meio (4 + 4)'],
        verificationAttempts: 2,
        verificationPasses: 0,
        lastInterventionLevel: 2,
        lastVerificationPassed: false,
      }),
    });

    const sessions: ReinforcementSessionRecord[] = [
      {
        id: 's2',
        moduleId: 'multiplication',
        modality: 'normal',
        sourceRoundId: null,
        interventionLevel: 2,
        strategiesUsed: ['Quebre o 8 ao meio (4 + 4)'],
        targetFactKeys: ['7x8'],
        practiceTotal: 3,
        practiceCorrect: 1,
        verificationTotal: 1,
        verificationCorrect: 0,
        verifiedFactKeys: [],
        stillNeedsAttentionFactKeys: ['7x8'],
        completedAt: 20_000,
      },
      {
        id: 's1',
        moduleId: 'multiplication',
        modality: 'normal',
        sourceRoundId: null,
        interventionLevel: 1,
        strategiesUsed: ['Separe em 5 + 2'],
        targetFactKeys: ['7x8'],
        practiceTotal: 3,
        practiceCorrect: 1,
        verificationTotal: 1,
        verificationCorrect: 0,
        verifiedFactKeys: [],
        stillNeedsAttentionFactKeys: ['7x8'],
        completedAt: 10_000,
      },
    ];

    const notice = evaluateAdultSupportNotice({
      modality: 'normal',
      assessments: [assessment],
      reinforcementSessions: sessions,
    });

    expect(notice).not.toBeNull();
    expect(notice?.shouldNotifyAdult).toBe(true);
    expect(notice?.observedDifficulties[0].factKey).toBe('7x8');
    expect(notice?.strategiesUsed).toContain('Separe em 5 + 2');
    expect(notice?.strategiesUsed).toContain('Quebre o 8 ao meio (4 + 4)');
    expect(notice?.limitsDisclaimer).toBe(COACH_LIMITS_DISCLAIMER);
  });

  it('mantém grafo curricular com pré-requisitos e módulos futuros planejados sem implementá-los', () => {
    expect(CURRICULUM_GRAPH.length).toBeGreaterThanOrEqual(8);
    expect(getActiveMultiplicationGroups()).toHaveLength(3);
    const planned = getPlannedCurriculumModules();
    expect(planned.map((m) => m.moduleId)).toContain('division');
    expect(planned.every((m) => m.status === 'planned')).toBe(true);

    const divPrereqs = getNodePrerequisites('mod_division').map((p) => p.id);
    expect(divPrereqs).toContain('mul_foundations');

    const mastered = new Set<CurriculumNodeId>([
      'prereq_quantity_grouping',
      'prereq_basic_addition',
      'prereq_repeated_addition',
      'mul_foundations',
    ]);
    const readinessBuilding = evaluateNodeReadiness('mul_building', mastered);
    expect(readinessBuilding.ready).toBe(true);

    const readinessSynthesis = evaluateNodeReadiness('mul_synthesis', mastered);
    expect(readinessSynthesis.ready).toBe(false);
    expect(readinessSynthesis.missingPrerequisites.map((p) => p.id)).toContain('mul_building');
  });
});
