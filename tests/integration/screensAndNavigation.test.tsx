import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import { createSeededRng } from '../../src/core/rng';
import { calculateRoundSummary } from '../../src/core/scoring';
import { DB_NAME, closeDatabaseForTests } from '../../src/core/storage/db';
import {
  getProfile,
  getRounds,
  saveCompletedRound,
} from '../../src/core/storage/repository';
import type { AnswerRecord, LevelNumber } from '../../src/core/types';
import { RoundResultScreen } from '../../src/features/result/RoundResultScreen';
import { multiplicationModule } from '../../src/modules/multiplication';

function buildMixedRoundAnswers(params: {
  roundId: string;
  seed: number;
  level: LevelNumber;
}): AnswerRecord[] {
  const qs = multiplicationModule.generateQuestions({
    count: 30,
    factStats: {},
    rng: createSeededRng(params.seed),
  });

  return qs.map((q, idx) => {
    // 28 acertos, 1 erro de cálculo (índice 28), 1 tempo esgotado (índice 29)
    if (idx === 28) {
      const wrongOpt = q.options.find((o) => o !== q.correctAnswer) ?? q.correctAnswer + 1;
      return {
        id: `${params.roundId}:a:${idx}`,
        roundId: params.roundId,
        moduleId: 'multiplication',
        level: params.level,
        questionIndex: idx,
        questionId: q.id,
        prompt: q.prompt,
        factKey: q.factKey,
        categoryKey: q.categoryKey,
        options: q.options,
        correctAnswer: q.correctAnswer,
        selectedAnswer: wrongOpt,
        outcome: 'wrong',
        withinTimeLimit: true,
        responseTimeMs: 4200,
        timeLimitMs: 10_000,
        answeredAt: 1000 + idx * 1000,
      };
    }

    if (idx === 29) {
      return {
        id: `${params.roundId}:a:${idx}`,
        roundId: params.roundId,
        moduleId: 'multiplication',
        level: params.level,
        questionIndex: idx,
        questionId: q.id,
        prompt: q.prompt,
        factKey: q.factKey,
        categoryKey: q.categoryKey,
        options: q.options,
        correctAnswer: q.correctAnswer,
        selectedAnswer: null,
        outcome: 'timeout',
        withinTimeLimit: false,
        responseTimeMs: 10_000,
        timeLimitMs: 10_000,
        answeredAt: 1000 + idx * 1000,
      };
    }

    return {
      id: `${params.roundId}:a:${idx}`,
      roundId: params.roundId,
      moduleId: 'multiplication',
      level: params.level,
      questionIndex: idx,
      questionId: q.id,
      prompt: q.prompt,
      factKey: q.factKey,
      categoryKey: q.categoryKey,
      options: q.options,
      correctAnswer: q.correctAnswer,
      selectedAnswer: q.correctAnswer,
      outcome: 'correct',
      withinTimeLimit: true,
      responseTimeMs: 1500 + idx * 40,
      timeLimitMs: 10_000,
      answeredAt: 1000 + idx * 1000,
    };
  });
}

describe('Telas de Resultado, Desempenho e Navegação', () => {
  afterEach(async () => {
    localStorage.clear();
    await closeDatabaseForTests();
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  });

  it('navega por todas as abas principais e exibe estado inicial honesto', async () => {
    render(<App initialView="home" />);

    expect(await screen.findByText(/Desafio dos 7 Segundos/i)).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: /Navegação principal/i });
    const navButtons = Array.from(nav.querySelectorAll('button'));
    const findNav = (name: string) =>
      navButtons.find((btn) => btn.textContent?.trim() === name)!;

    fireEvent.click(findNav('Treinar'));
    expect(await screen.findByText('Escolha seu Treino')).toBeInTheDocument();

    fireEvent.click(findNav('Desempenho'));
    expect(await screen.findByText('Nenhuma rodada registrada ainda')).toBeInTheDocument();

    fireEvent.click(findNav('Conquistas'));
    expect(await screen.findByText('Missão da Bicicleta')).toBeInTheDocument();
    expect(
      screen.getByText(/não é um prêmio entregue pelo aplicativo/i),
    ).toBeInTheDocument();
    expect(screen.getByText('0 / 11')).toBeInTheDocument();

    fireEvent.click(findNav('Início'));
    expect(await screen.findByRole('button', { name: /Escolher Treinamento/i })).toBeInTheDocument();
  });

  it('renderiza RoundResultScreen diferenciando erro de cálculo e tempo esgotado', async () => {
    const profile = await getProfile();
    const answers = buildMixedRoundAnswers({
      roundId: 'res-round-1',
      seed: 15,
      level: 1,
    });
    const rawSummary = calculateRoundSummary({
      id: 'res-round-1',
      moduleId: 'multiplication',
      roundNumber: 1,
      level: 1,
      timeLimitMs: 10_000,
      answers,
      startedAt: 1000,
      completedAt: 95_000,
    });

    const saved = await saveCompletedRound({
      moduleId: 'multiplication',
      summary: rawSummary,
      answers,
    });

    render(
      <RoundResultScreen
        summary={saved.summary}
        answers={answers}
        profile={{ ...profile, levelProgress: saved.profile.levelProgress }}
        onPlayAgain={vi.fn()}
        onViewPerformance={vi.fn()}
        onGoHome={vi.fn()}
      />,
    );

    expect(screen.getAllByText('28').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('93%')).toBeInTheDocument();
    expect(screen.getByText('1,50s')).toBeInTheDocument(); // Melhor tempo
    expect(screen.getByText(/28 seguidas/i)).toBeInTheDocument();
    expect(screen.getByText('Erro de cálculo')).toBeInTheDocument();
    expect(screen.getAllByText(/Tempo esgotado/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Falta 1 rodada elegível/i)).toBeInTheDocument();
    expect(screen.getByText(/Conquistas Desbloqueadas!/i)).toBeInTheDocument();
  });

  it('exibe dados reais, gráfico de evolução e permite reiniciar progresso no Desempenho', async () => {
    const answers1 = buildMixedRoundAnswers({ roundId: 'dash-1', seed: 1, level: 1 });
    const summary1 = calculateRoundSummary({
      id: 'dash-1',
      moduleId: 'multiplication',
      roundNumber: 1,
      level: 1,
      timeLimitMs: 10_000,
      answers: answers1,
      startedAt: 1000,
      completedAt: 80_000,
    });
    await saveCompletedRound({ moduleId: 'multiplication', summary: summary1, answers: answers1 });

    const answers2 = buildMixedRoundAnswers({ roundId: 'dash-2', seed: 2, level: 1 });
    const summary2 = calculateRoundSummary({
      id: 'dash-2',
      moduleId: 'multiplication',
      roundNumber: 2,
      level: 1,
      timeLimitMs: 10_000,
      answers: answers2,
      startedAt: 90_000,
      completedAt: 170_000,
    });
    await saveCompletedRound({ moduleId: 'multiplication', summary: summary2, answers: answers2 });

    render(<App initialView="home" />);
    await screen.findByRole('button', { name: /Escolher Treinamento/i });

    const nav = screen.getByRole('navigation', { name: /Navegação principal/i });
    const perfBtn = Array.from(nav.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Desempenho',
    )!;
    fireEvent.click(perfBtn);

    expect(await screen.findByText('Treinamento Inteligente')).toBeInTheDocument();
    expect(screen.getAllByText('28/30').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Evolução do Tempo Médio')).toBeInTheDocument();
    expect(
      screen.getByRole('img', {
        name: /Gráfico de evolução do tempo médio por pergunta/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('Últimas Rodadas (2)')).toBeInTheDocument();
    expect(screen.getByText('Tab. 2')).toBeInTheDocument();
    expect(screen.getByText('Tab. 10')).toBeInTheDocument();

    // Reiniciar todo o progresso com confirmação dupla
    fireEvent.click(screen.getByRole('button', { name: /Reiniciar todo o progresso/i }));
    expect(await screen.findByText('Apagar todo o progresso?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Apagar tudo/i }));

    expect(await screen.findByText('Nenhuma rodada registrada ainda')).toBeInTheDocument();
    expect(await getRounds('multiplication')).toHaveLength(0);
  });
});
