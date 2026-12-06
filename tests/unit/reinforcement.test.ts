import { describe, expect, it } from 'vitest';
import {
  buildFactExplanation,
  createReinforcementPlan,
  createRetryReinforcementPlan,
  identifyReinforcementTargets,
} from '../../src/core/reinforcement';
import { createSeededRng } from '../../src/core/rng';
import type { AnswerRecord, FactStatRecord } from '../../src/core/types';

function makeStat(overrides: Partial<FactStatRecord> & { factKey: string }): FactStatRecord {
  const [a, b] = overrides.factKey.split('x').map(Number);
  return {
    id: `multiplication:normal:${overrides.factKey}`,
    moduleId: 'multiplication',
    modality: 'normal',
    categoryKey: `table_${a}`,
    prompt: `${a} × ${b}`,
    attempts: 4,
    correctCount: 4,
    wrongCount: 0,
    timeoutCount: 0,
    totalResponseTimeMs: 8000,
    avgResponseMs: 2000,
    recentResults: [
      { outcome: 'correct', responseTimeMs: 2000, timeLimitMs: 10_000, answeredAt: 1000 },
      { outcome: 'correct', responseTimeMs: 2000, timeLimitMs: 10_000, answeredAt: 2000 },
    ],
    avgRecentResponseMs: 2000,
    lastOutcome: 'correct',
    lastResponseTimeMs: 2000,
    difficultyFrequency: 0,
    difficultyScore: 0.05,
    masteryStatus: 'mastered',
    lastSeenRoundNumber: 1,
    updatedAt: 5000,
    ...overrides,
  };
}

function makeRoundAnswer(
  overrides: Partial<AnswerRecord> & {
    questionIndex: number;
    factKey: string;
    outcome: 'correct' | 'wrong' | 'timeout';
  },
): AnswerRecord {
  const [a, b] = overrides.factKey.split('x').map(Number);
  const product = a * b;
  return {
    id: `r1:a:${overrides.questionIndex}`,
    roundId: 'r1',
    moduleId: 'multiplication',
    modality: 'normal',
    level: 1,
    questionId: `q-${overrides.questionIndex}`,
    prompt: `${a} × ${b}`,
    categoryKey: `table_${a}`,
    options: [product, product + 2, product + 4, Math.max(2, product - 2)],
    correctAnswer: product,
    selectedAnswer:
      overrides.outcome === 'correct'
        ? product
        : overrides.outcome === 'wrong'
          ? product + 2
          : null,
    withinTimeLimit: overrides.outcome !== 'timeout',
    responseTimeMs: overrides.outcome === 'timeout' ? 10_000 : 2500,
    timeLimitMs: 10_000,
    answeredAt: 1000 + overrides.questionIndex * 1000,
    ...overrides,
  };
}

describe('Motor de Reforço Direcionado (reinforcement)', () => {
  it('prioriza dificuldades por erros, timeouts, lentidão, precisão, reincidência e preserva classificação adaptativa', () => {
    const factStats: FactStatRecord[] = [
      makeStat({
        factKey: '2x3',
        masteryStatus: 'mastered',
        attempts: 5,
        correctCount: 5,
        avgResponseMs: 1600,
        difficultyScore: 0,
      }),
      makeStat({
        factKey: '6x8',
        masteryStatus: 'developing',
        attempts: 4,
        correctCount: 3,
        wrongCount: 1,
        avgResponseMs: 7500,
        avgRecentResponseMs: 7600,
        difficultyFrequency: 0.5,
        difficultyScore: 0.45,
        recentResults: [
          { outcome: 'correct', responseTimeMs: 7800, timeLimitMs: 10_000, answeredAt: 1000 },
          { outcome: 'wrong', responseTimeMs: 6500, timeLimitMs: 10_000, answeredAt: 2000 },
          { outcome: 'correct', responseTimeMs: 8000, timeLimitMs: 10_000, answeredAt: 3000 },
        ],
      }),
      makeStat({
        factKey: '7x8',
        masteryStatus: 'needs_reinforcement',
        attempts: 5,
        correctCount: 2,
        wrongCount: 2,
        timeoutCount: 1,
        avgResponseMs: 7200,
        avgRecentResponseMs: 7500,
        difficultyFrequency: 0.8,
        difficultyScore: 0.78,
        recentResults: [
          { outcome: 'wrong', responseTimeMs: 5200, timeLimitMs: 10_000, answeredAt: 1000 },
          { outcome: 'timeout', responseTimeMs: 10_000, timeLimitMs: 10_000, answeredAt: 2000 },
          { outcome: 'wrong', responseTimeMs: 6200, timeLimitMs: 10_000, answeredAt: 3000 },
        ],
      }),
      makeStat({
        factKey: '7x9',
        masteryStatus: 'needs_reinforcement',
        attempts: 3,
        correctCount: 2,
        wrongCount: 0,
        timeoutCount: 1,
        avgResponseMs: 6800,
        avgRecentResponseMs: 7000,
        difficultyFrequency: 0.5,
        difficultyScore: 0.55,
      }),
    ];

    const roundAnswers: AnswerRecord[] = [
      makeRoundAnswer({ questionIndex: 0, factKey: '2x3', outcome: 'correct', responseTimeMs: 1500 }),
      makeRoundAnswer({ questionIndex: 1, factKey: '7x8', outcome: 'wrong', responseTimeMs: 4100 }),
      makeRoundAnswer({ questionIndex: 2, factKey: '7x9', outcome: 'timeout', responseTimeMs: 10_000 }),
      makeRoundAnswer({ questionIndex: 3, factKey: '4x9', outcome: 'correct', responseTimeMs: 8200 }),
    ];

    const targets = identifyReinforcementTargets({
      roundAnswers,
      factStats,
      maxTargets: 4,
    });

    // Fato dominado sem falhas na rodada não entra; fatos com dificuldade entram por prioridade
    expect(targets.map((t) => t.factKey)).not.toContain('2x3');
    expect(targets[0].factKey).toBe('7x8');
    expect(targets[0].reasons).toContain('round_error');
    expect(targets[0].reasons).toContain('recurring_difficulty');
    expect(targets[0].masteryStatus).toBe('needs_reinforcement');

    const timeoutTarget = targets.find((t) => t.factKey === '7x9');
    expect(timeoutTarget?.reasons).toContain('round_timeout');

    const slowTarget = targets.find((t) => t.factKey === '4x9');
    expect(slowTarget?.reasons).toContain('slow_response');

    const developingTarget = targets.find((t) => t.factKey === '6x8');
    expect(developingTarget?.masteryStatus).toBe('developing');
  });

  it('constrói exemplos matematicamente corretos com grupos visuais, adição repetida e comutatividade para 2..10', () => {
    for (let a = 2; a <= 10; a++) {
      for (let b = a; b <= 10; b++) {
        const example = buildFactExplanation(a, b);
        expect(example.product).toBe(a * b);
        expect(example.title).toBe(`${a} × ${b} = ${a * b}`);
        expect(example.visualGroups.groupCount).toBe(Math.min(a, b));
        expect(example.visualGroups.itemsPerGroup).toBe(Math.max(a, b));
        expect(example.strategySteps.length).toBeGreaterThanOrEqual(2);
        expect(example.alternativeStrategy.strategyTitle).not.toBe(example.strategyTitle);
        expect(example.alternativeStrategy.strategySteps.length).toBeGreaterThanOrEqual(2);
        expect(example.repeatedAdditionText).toContain(`= ${a * b}`);
        expect(example.commutativeHint).toContain(String(a * b));
      }
    }

    const ex7x8 = buildFactExplanation(7, 8);
    expect(ex7x8.alternativeStrategy.strategySteps.join(' ')).toContain('7 × 4 = 28');
  });

  it('gera plano variado sem repetição mecânica consecutiva mesmo com 1 ou mais contas alvo', () => {
    const singleTarget = identifyReinforcementTargets({
      roundAnswers: [makeRoundAnswer({ questionIndex: 0, factKey: '7x8', outcome: 'wrong' })],
      factStats: [],
    });

    const singlePlan = createReinforcementPlan({
      targets: singleTarget,
      modality: 'normal',
      sourceRoundId: 'r-single',
      rng: createSeededRng(10),
    });

    expect(singlePlan.examples).toHaveLength(1);
    expect(singlePlan.practiceQuestions).toHaveLength(3);
    expect(singlePlan.verificationQuestions).toHaveLength(1);
    for (let i = 1; i < singlePlan.practiceQuestions.length; i++) {
      expect(singlePlan.practiceQuestions[i].factKey).not.toBe(
        singlePlan.practiceQuestions[i - 1].factKey,
      );
    }

    const multiTargets = identifyReinforcementTargets({
      roundAnswers: [
        makeRoundAnswer({ questionIndex: 0, factKey: '7x8', outcome: 'wrong' }),
        makeRoundAnswer({ questionIndex: 1, factKey: '8x9', outcome: 'timeout' }),
        makeRoundAnswer({ questionIndex: 2, factKey: '6x7', outcome: 'wrong' }),
      ],
      factStats: [],
    });

    const multiPlan = createReinforcementPlan({
      targets: multiTargets,
      modality: 'hard',
      sourceRoundId: 'r-multi',
      rng: createSeededRng(42),
    });

    expect(multiPlan.examples).toHaveLength(3);
    expect(multiPlan.practiceQuestions).toHaveLength(6);
    expect(multiPlan.verificationQuestions).toHaveLength(3);

    const formatsUsed = new Set(multiPlan.practiceQuestions.map((q) => q.format));
    expect(formatsUsed.size).toBeGreaterThanOrEqual(2);
    expect(formatsUsed.has('missing_factor')).toBe(true);

    for (let i = 1; i < multiPlan.practiceQuestions.length; i++) {
      expect(multiPlan.practiceQuestions[i].factKey).not.toBe(
        multiPlan.practiceQuestions[i - 1].factKey,
      );
    }

    const practicePromptsByKey = new Map<string, Set<string>>();
    for (const q of [...multiPlan.practiceQuestions, ...multiPlan.verificationQuestions]) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(q.correctAnswer);
      for (const opt of q.options) {
        expect(Number.isInteger(opt)).toBe(true);
        expect(opt).toBeGreaterThan(0);
      }
      if (q.stage === 'practice') {
        const set = practicePromptsByKey.get(q.factKey) ?? new Set<string>();
        set.add(q.prompt);
        practicePromptsByKey.set(q.factKey, set);
      } else {
        expect(q.helperText).toBeUndefined();
        expect(practicePromptsByKey.get(q.factKey)?.has(q.prompt)).toBe(false);
      }
    }

    const retryPlan = createRetryReinforcementPlan(multiPlan, ['8x9'], createSeededRng(77));
    expect(retryPlan.id).not.toBe(multiPlan.id);
    expect(retryPlan.targets.map((t) => t.factKey)).toEqual(['8x9']);
    expect(retryPlan.interventionLevel).toBe(2);
    expect(retryPlan.strategiesUsed.length).toBeGreaterThanOrEqual(2);

    const level3Plan = createRetryReinforcementPlan(retryPlan, ['8x9'], createSeededRng(88));
    expect(level3Plan.interventionLevel).toBe(3);
    expect(level3Plan.prerequisiteQuestions).toHaveLength(3);
    expect(level3Plan.prerequisiteQuestions.map((p) => p.kind)).toEqual([
      'grouping',
      'addition',
      'repeated_addition',
    ]);
    for (const prereq of level3Plan.prerequisiteQuestions) {
      expect(prereq.options).toHaveLength(4);
      expect(new Set(prereq.options).size).toBe(4);
      expect(prereq.options).toContain(prereq.correctAnswer);
    }
  });
});
