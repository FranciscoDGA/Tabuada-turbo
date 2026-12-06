import { describe, expect, it } from 'vitest';
import { createSeededRng } from '../../src/core/rng';
import type { FactStatRecord } from '../../src/core/types';
import { multiplicationModule } from '../../src/modules/multiplication';
import { generateMultiplicationOptions } from '../../src/modules/multiplication/distractors';
import { MULTIPLICATION_TABLES } from '../../src/modules/multiplication/generator';

describe('Módulo de Multiplicação - Geração e Alternativas', () => {
  it('gera exatamente 30 perguntas com fatores entre 2 e 10', () => {
    const rng = createSeededRng(101);
    const questions = multiplicationModule.generateQuestions({
      count: multiplicationModule.questionsPerRound,
      factStats: {},
      rng,
    });

    expect(questions).toHaveLength(30);
    for (const q of questions) {
      const factorA = Number(q.metadata.factorA);
      const factorB = Number(q.metadata.factorB);
      expect(factorA).toBeGreaterThanOrEqual(2);
      expect(factorA).toBeLessThanOrEqual(10);
      expect(factorB).toBeGreaterThanOrEqual(2);
      expect(factorB).toBeLessThanOrEqual(10);
      expect(q.correctAnswer).toBe(factorA * factorB);
    }
  });

  it('garante distribuição equilibrada das tabuadas e evita repetições consecutivas em 200 rodadas', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const questions = multiplicationModule.generateQuestions({
        count: 30,
        factStats: {},
        rng: createSeededRng(seed),
      });

      const countsByTable = new Map<number, number>();
      for (const table of MULTIPLICATION_TABLES) {
        countsByTable.set(table, 0);
      }

      for (let i = 0; i < questions.length; i++) {
        const factorA = Number(questions[i].metadata.factorA);
        countsByTable.set(factorA, (countsByTable.get(factorA) ?? 0) + 1);

        if (i > 0) {
          const prevFactorA = Number(questions[i - 1].metadata.factorA);
          expect(factorA).not.toBe(prevFactorA);
          expect(questions[i].factKey).not.toBe(questions[i - 1].factKey);
        }
      }

      for (const table of MULTIPLICATION_TABLES) {
        const count = countsByTable.get(table) ?? 0;
        expect(count).toBeGreaterThanOrEqual(3);
        expect(count).toBeLessThanOrEqual(5);
      }
    }
  });

  it('não gera sequências fixas ou previsíveis entre seeds distintas', () => {
    const roundA = multiplicationModule
      .generateQuestions({ count: 30, factStats: {}, rng: createSeededRng(1) })
      .map((q) => q.prompt);
    const roundB = multiplicationModule
      .generateQuestions({ count: 30, factStats: {}, rng: createSeededRng(2) })
      .map((q) => q.prompt);

    expect(roundA).not.toEqual(roundB);
  });

  it('gera 4 alternativas positivas distintas com apenas 1 correta e embaralha todas as posições', () => {
    const rng = createSeededRng(777);
    const positionCounts = [0, 0, 0, 0];

    for (let i = 0; i < 400; i++) {
      const a = 2 + (i % 9);
      const b = 2 + (Math.floor(i / 9) % 9);
      const { options, correctIndex } = generateMultiplicationOptions(a, b, rng);

      expect(options).toHaveLength(4);
      expect(new Set(options).size).toBe(4);
      for (const opt of options) {
        expect(Number.isInteger(opt)).toBe(true);
        expect(opt).toBeGreaterThan(0);
      }

      const correctMatches = options.filter((opt) => opt === a * b);
      expect(correctMatches).toHaveLength(1);
      expect(options[correctIndex]).toBe(a * b);
      positionCounts[correctIndex] += 1;
    }

    for (const posCount of positionCounts) {
      expect(posCount).toBeGreaterThan(50);
    }
  });

  it('valida matematicamente respostas certas e erradas', () => {
    const [q] = multiplicationModule.generateQuestions({
      count: 30,
      factStats: {},
      rng: createSeededRng(42),
    });

    const factorA = Number(q.metadata.factorA);
    const factorB = Number(q.metadata.factorB);
    const expected = factorA * factorB;

    expect(multiplicationModule.validateAnswer(q, expected)).toBe(true);
    for (const opt of q.options) {
      if (opt !== expected) {
        expect(multiplicationModule.validateAnswer(q, opt)).toBe(false);
      }
    }
    expect(multiplicationModule.validateAnswer(q, -1)).toBe(false);
  });

  it('aumenta frequência de multiplicações com maior dificuldade sem zerar as dominadas', () => {
    const hardStat: FactStatRecord = {
      id: 'multiplication:7x8',
      moduleId: 'multiplication',
      factKey: '7x8',
      categoryKey: 'table_7',
      prompt: '7 × 8',
      attempts: 10,
      correctCount: 2,
      wrongCount: 6,
      timeoutCount: 2,
      totalResponseTimeMs: 85_000,
      avgResponseMs: 8500,
      recentResults: [],
      avgRecentResponseMs: 8500,
      lastOutcome: 'wrong',
      lastResponseTimeMs: 8500,
      difficultyFrequency: 0.8,
      difficultyScore: 0.95,
      masteryStatus: 'needs_reinforcement',
      lastSeenRoundNumber: 1,
      updatedAt: Date.now(),
    };

    const easyStat: FactStatRecord = {
      id: 'multiplication:2x3',
      moduleId: 'multiplication',
      factKey: '2x3',
      categoryKey: 'table_2',
      prompt: '2 × 3',
      attempts: 10,
      correctCount: 10,
      wrongCount: 0,
      timeoutCount: 0,
      totalResponseTimeMs: 12_000,
      avgResponseMs: 1200,
      recentResults: [],
      avgRecentResponseMs: 1200,
      lastOutcome: 'correct',
      lastResponseTimeMs: 1200,
      difficultyFrequency: 0,
      difficultyScore: 0,
      masteryStatus: 'mastered',
      lastSeenRoundNumber: 1,
      updatedAt: Date.now(),
    };

    let hardAppearances = 0;
    let easyAppearances = 0;
    const statsMap = { '7x8': hardStat, '2x3': easyStat };

    for (let seed = 1; seed <= 100; seed++) {
      const qs = multiplicationModule.generateQuestions({
        count: 30,
        factStats: statsMap,
        rng: createSeededRng(seed),
      });
      for (const q of qs) {
        if (q.factKey === '7x8') hardAppearances += 1;
        if (q.factKey === '2x3') easyAppearances += 1;
      }
    }

    expect(hardAppearances).toBeGreaterThan(easyAppearances);
    expect(easyAppearances).toBeGreaterThan(10);
  });

  it('configura um único motor para Normal, Médio e Difícil cobrindo do 2 ao 10', () => {
    const hardStat: FactStatRecord = {
      id: 'multiplication:hard:7x8',
      moduleId: 'multiplication',
      modality: 'hard',
      factKey: '7x8',
      categoryKey: 'table_7',
      prompt: '7 × 8',
      attempts: 8,
      correctCount: 2,
      wrongCount: 5,
      timeoutCount: 1,
      totalResponseTimeMs: 56_000,
      avgResponseMs: 7000,
      recentResults: [],
      avgRecentResponseMs: 7000,
      lastOutcome: 'wrong',
      lastResponseTimeMs: 7000,
      difficultyFrequency: 0.75,
      difficultyScore: 0.9,
      masteryStatus: 'needs_reinforcement',
      lastSeenRoundNumber: 1,
      updatedAt: Date.now(),
    };

    const masteredStat: FactStatRecord = {
      id: 'multiplication:hard:2x3',
      moduleId: 'multiplication',
      modality: 'hard',
      factKey: '2x3',
      categoryKey: 'table_2',
      prompt: '2 × 3',
      attempts: 8,
      correctCount: 8,
      wrongCount: 0,
      timeoutCount: 0,
      totalResponseTimeMs: 9600,
      avgResponseMs: 1200,
      recentResults: [],
      avgRecentResponseMs: 1200,
      lastOutcome: 'correct',
      lastResponseTimeMs: 1200,
      difficultyFrequency: 0,
      difficultyScore: 0,
      masteryStatus: 'mastered',
      lastSeenRoundNumber: 1,
      updatedAt: Date.now(),
    };

    for (const modality of ['normal', 'intermediate', 'hard'] as const) {
      const countsByTable = new Map<number, number>();
      for (const table of MULTIPLICATION_TABLES) countsByTable.set(table, 0);

      const questions = multiplicationModule.generateQuestions({
        count: 30,
        factStats: { '7x8': hardStat, '2x3': masteredStat },
        modality,
        rng: createSeededRng(2026),
      });

      expect(questions).toHaveLength(30);
      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        const a = Number(q.metadata.factorA);
        countsByTable.set(a, (countsByTable.get(a) ?? 0) + 1);
        expect(q.options).toHaveLength(4);
        expect(new Set(q.options).size).toBe(4);
        if (i > 0) {
          expect(a).not.toBe(Number(questions[i - 1].metadata.factorA));
        }
      }

      const minExpectedPerTable = modality === 'hard' ? 2 : 3;
      for (const table of MULTIPLICATION_TABLES) {
        expect(countsByTable.get(table) ?? 0).toBeGreaterThanOrEqual(minExpectedPerTable);
      }
    }

    // No modo Difícil, fatos que precisam de reforço recebem foco ampliado sem eliminar fatos dominados
    let hardModeReinforcementCount = 0;
    let hardModeMasteredCount = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const qs = multiplicationModule.generateQuestions({
        count: 30,
        factStats: { '7x8': hardStat, '2x3': masteredStat },
        modality: 'hard',
        rng: createSeededRng(seed),
      });
      for (const q of qs) {
        if (q.factKey === '7x8') hardModeReinforcementCount += 1;
        if (q.factKey === '2x3') hardModeMasteredCount += 1;
      }
    }
    expect(hardModeReinforcementCount).toBeGreaterThan(hardModeMasteredCount);
    expect(hardModeMasteredCount).toBeGreaterThan(0);
  });

  it('oferece diferença pedagógica real entre Normal, Médio e Difícil usando o mesmo motor único', () => {
    const isCoreChallenging = (a: number, b: number) =>
      a >= 6 && a <= 9 && b >= 6 && b <= 9;

    const countChallenging = (modality: 'normal' | 'intermediate' | 'hard') => {
      let total = 0;
      for (let seed = 1; seed <= 80; seed++) {
        const qs = multiplicationModule.generateQuestions({
          count: 30,
          factStats: {},
          modality,
          rng: createSeededRng(seed),
        });
        for (const q of qs) {
          const a = Number(q.metadata.factorA);
          const b = Number(q.metadata.factorB);
          if (isCoreChallenging(a, b)) {
            total += 1;
          }
        }
      }
      return total;
    };

    const normalCount = countChallenging('normal');
    const intermediateCount = countChallenging('intermediate');
    const hardCount = countChallenging('hard');

    expect(hardCount).toBeGreaterThan(normalCount);
    expect(intermediateCount).toBeGreaterThanOrEqual(normalCount);

    // No modo Difícil, os distratores priorizam até 3 vizinhos de tabuadas adjacentes (a±1)×b ou a×(b±1)
    const rng = createSeededRng(999);
    let threeAdjacentMatches = 0;
    for (let i = 0; i < 60; i++) {
      const a = 6 + (i % 4);
      const b = 6 + (Math.floor(i / 4) % 4);
      const adjacentSet = new Set([
        (a - 1) * b,
        (a + 1) * b,
        a * (b - 1),
        a * (b + 1),
      ]);
      const { options } = generateMultiplicationOptions(a, b, rng, undefined, 'hard');
      expect(options).toHaveLength(4);
      expect(new Set(options).size).toBe(4);
      const adjCount = options.filter((opt) => adjacentSet.has(opt)).length;
      if (adjCount === 3) {
        threeAdjacentMatches += 1;
      }
    }
    expect(threeAdjacentMatches).toBeGreaterThan(40);
  });
});
