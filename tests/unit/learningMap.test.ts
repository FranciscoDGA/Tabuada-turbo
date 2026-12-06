import { describe, expect, it } from 'vitest';
import { buildLearningMap } from '../../src/core/learningMap';
import type {
  FactCoachMemoryRecord,
  FactStatRecord,
  ReinforcementSessionRecord,
  RoundSummary,
} from '../../src/core/types';

describe('Mapa de Aprendizagem Matemática (learningMap)', () => {
  it('não inventa percentuais, conquistas ou domínios quando não há evidência', () => {
    const emptyMap = buildLearningMap({
      modality: 'normal',
      factStats: [],
      coachMemories: [],
      reinforcementSessions: [],
      rounds: [],
    });

    expect(emptyMap.hasEvidence).toBe(false);
    expect(emptyMap.masteredFacts).toHaveLength(0);
    expect(emptyMap.developingFacts).toHaveLength(0);
    expect(emptyMap.needsReinforcementFacts).toHaveLength(0);
    expect(emptyMap.interventionsSummary.totalCompleted).toBe(0);
    expect(emptyMap.tableNodes).toHaveLength(9);
    for (const node of emptyMap.tableNodes) {
      expect(node.status).toBe('not_observed');
      expect(node.accuracyPercent).toBeNull();
      expect(node.avgResponseMs).toBeNull();
    }
  });

  it('atualiza domínios, recomendações, intervenções e isola modalidades com evidências reais', () => {
    const day1 = new Date('2026-04-01T12:00:00Z').getTime();
    const day2 = new Date('2026-04-02T12:00:00Z').getTime();

    const stats: FactStatRecord[] = [
      {
        id: 'multiplication:normal:2x3',
        moduleId: 'multiplication',
        modality: 'normal',
        factKey: '2x3',
        categoryKey: 'table_2',
        prompt: '2 × 3',
        attempts: 4,
        correctCount: 4,
        wrongCount: 0,
        timeoutCount: 0,
        totalResponseTimeMs: 8000,
        avgResponseMs: 2000,
        recentResults: [
          { outcome: 'correct', responseTimeMs: 2000, timeLimitMs: 10_000, answeredAt: day1 },
          { outcome: 'correct', responseTimeMs: 2000, timeLimitMs: 10_000, answeredAt: day2 },
        ],
        avgRecentResponseMs: 2000,
        lastOutcome: 'correct',
        lastResponseTimeMs: 2000,
        difficultyFrequency: 0,
        difficultyScore: 0.02,
        masteryStatus: 'mastered',
        lastSeenRoundNumber: 2,
        updatedAt: day2,
      },
      {
        id: 'multiplication:normal:7x8',
        moduleId: 'multiplication',
        modality: 'normal',
        factKey: '7x8',
        categoryKey: 'table_7',
        prompt: '7 × 8',
        attempts: 3,
        correctCount: 1,
        wrongCount: 2,
        timeoutCount: 0,
        totalResponseTimeMs: 15_000,
        avgResponseMs: 5000,
        recentResults: [
          { outcome: 'wrong', responseTimeMs: 5000, timeLimitMs: 10_000, answeredAt: day1 },
          { outcome: 'wrong', responseTimeMs: 5000, timeLimitMs: 10_000, answeredAt: day2 },
        ],
        avgRecentResponseMs: 5000,
        lastOutcome: 'wrong',
        lastResponseTimeMs: 5000,
        difficultyFrequency: 0.67,
        difficultyScore: 0.72,
        masteryStatus: 'needs_reinforcement',
        lastSeenRoundNumber: 2,
        updatedAt: day2,
      },
      // Modalidade hard separada não deve contaminar normal
      {
        id: 'multiplication:hard:9x9',
        moduleId: 'multiplication',
        modality: 'hard',
        factKey: '9x9',
        categoryKey: 'table_9',
        prompt: '9 × 9',
        attempts: 2,
        correctCount: 0,
        wrongCount: 2,
        timeoutCount: 0,
        totalResponseTimeMs: 10_000,
        avgResponseMs: 5000,
        recentResults: [
          { outcome: 'wrong', responseTimeMs: 5000, timeLimitMs: 10_000, answeredAt: day2 },
        ],
        avgRecentResponseMs: 5000,
        lastOutcome: 'wrong',
        lastResponseTimeMs: 5000,
        difficultyFrequency: 1,
        difficultyScore: 0.9,
        masteryStatus: 'needs_reinforcement',
        lastSeenRoundNumber: 1,
        updatedAt: day2,
      },
    ];

    const memories: FactCoachMemoryRecord[] = [
      {
        id: 'multiplication:normal:7x8',
        moduleId: 'multiplication',
        modality: 'normal',
        factKey: '7x8',
        interventionsCount: 1,
        level1Count: 1,
        level2Count: 0,
        level3Count: 0,
        strategiesTried: ['Separe em 5 + 2'],
        verificationAttempts: 1,
        verificationPasses: 0,
        consecutiveVerificationPasses: 0,
        lastInterventionLevel: 1,
        lastVerificationPassed: false,
        lastPrerequisiteCheck: null,
        distinctSessionDays: ['2026-04-02'],
        updatedAt: day2,
      },
    ];

    const sessions: ReinforcementSessionRecord[] = [
      {
        id: 'reinf-1',
        moduleId: 'multiplication',
        modality: 'normal',
        sourceRoundId: 'r1',
        interventionLevel: 1,
        strategiesUsed: ['Separe em 5 + 2'],
        targetFactKeys: ['7x8'],
        practiceTotal: 3,
        practiceCorrect: 2,
        verificationTotal: 1,
        verificationCorrect: 0,
        verifiedFactKeys: [],
        stillNeedsAttentionFactKeys: ['7x8'],
        completedAt: day2,
      },
    ];

    const rounds: RoundSummary[] = [
      {
        id: 'r1',
        moduleId: 'multiplication',
        modality: 'normal',
        roundNumber: 1,
        level: 1,
        timeLimitMs: 10_000,
        totalQuestions: 30,
        correctCount: 27,
        wrongCount: 3,
        timeoutCount: 0,
        correctWithinTimeCount: 27,
        accuracyPercent: 90,
        avgResponseMs: 3000,
        avgEffectiveResponseMs: 3000,
        bestResponseMs: 1400,
        maxStreak: 12,
        qualifiedForPromotion: false,
        promotedToLevel: null,
        masteredLevel4InRound: false,
        brokenRecords: [],
        newlyUnlockedAchievements: [],
        startedAt: day1,
        completedAt: day1 + 60_000,
      },
    ];

    const normalMap = buildLearningMap({
      modality: 'normal',
      factStats: stats,
      coachMemories: memories,
      reinforcementSessions: sessions,
      rounds,
    });

    expect(normalMap.hasEvidence).toBe(true);
    expect(normalMap.masteredFacts.map((f) => f.factKey)).toEqual(['2x3']);
    expect(normalMap.needsReinforcementFacts.map((f) => f.factKey)).toEqual(['7x8']);
    expect(normalMap.interventionsSummary.totalCompleted).toBe(1);
    expect(normalMap.interventionsSummary.level1Count).toBe(1);
    expect(normalMap.nextRecommendations[0].actionKind).toBe('intervention');
    expect(normalMap.nextRecommendations[0].interventionLevel).toBe(2);

    const table9Node = normalMap.tableNodes.find((t) => t.table === 9);
    expect(table9Node?.status).toBe('not_observed');

    const mediumMap = buildLearningMap({
      modality: 'intermediate',
      factStats: stats,
      coachMemories: memories,
      reinforcementSessions: sessions,
      rounds,
    });
    expect(mediumMap.hasEvidence).toBe(false);
  });
});
