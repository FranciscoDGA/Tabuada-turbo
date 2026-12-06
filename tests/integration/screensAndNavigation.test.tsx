import { fireEvent, render, screen, within } from '@testing-library/react';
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
import type { AnswerRecord, LevelNumber, TrainingModality } from '../../src/core/types';
import { RoundResultScreen } from '../../src/features/result/RoundResultScreen';
import { multiplicationModule } from '../../src/modules/multiplication';

function buildMixedRoundAnswers(params: {
  roundId: string;
  seed: number;
  level: LevelNumber;
  modality?: TrainingModality;
  correctCount?: number;
}): AnswerRecord[] {
  const modality = params.modality ?? 'normal';
  const correctCount = params.correctCount ?? 28;
  const qs = multiplicationModule.generateQuestions({
    count: 30,
    factStats: {},
    modality,
    rng: createSeededRng(params.seed),
  });

  return qs.map((q, idx) => {
    if (idx >= correctCount && idx === 28 && correctCount === 28) {
      const wrongOpt = q.options.find((o) => o !== q.correctAnswer) ?? q.correctAnswer + 1;
      return {
        id: `${params.roundId}:a:${idx}`,
        roundId: params.roundId,
        moduleId: 'multiplication',
        modality,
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

    if (idx >= correctCount) {
      return {
        id: `${params.roundId}:a:${idx}`,
        roundId: params.roundId,
        moduleId: 'multiplication',
        modality,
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
      modality,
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

describe('Telas de Resultado, Desempenho, Modalidades e Navegação', () => {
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

  it('navega por todas as abas principais, abre orientação para fechar o app e exibe estado inicial honesto', async () => {
    render(<App initialView="home" />);

    expect(await screen.findByText(/Desafio dos 7 Segundos/i)).toBeInTheDocument();

    // Abre modal honesto de orientação para fechar o aplicativo
    fireEvent.click(screen.getAllByRole('button', { name: /Como fechar o/i })[0]);
    expect(await screen.findByText('Como fechar o aplicativo')).toBeInTheDocument();
    expect(screen.getByText(/não consegue encerrar a janela/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Entendi' }));

    const nav = screen.getByRole('navigation', { name: /Navegação principal/i });
    const navButtons = Array.from(nav.querySelectorAll('button'));
    const findNav = (name: string) =>
      navButtons.find((btn) => btn.textContent?.trim() === name)!;

    fireEvent.click(findNav('Treinar'));
    expect(await screen.findByText('Escolha seu Treino')).toBeInTheDocument();

    fireEvent.click(findNav('Desempenho'));
    expect(await screen.findByText('Nenhuma rodada registrada ainda')).toBeInTheDocument();

    fireEvent.click(findNav('Conquistas'));
    expect(await screen.findByText(/Missão da Bicicleta/i)).toBeInTheDocument();
    expect(
      screen.getByText(/não é um prêmio entregue pelo aplicativo/i),
    ).toBeInTheDocument();
    expect(screen.getByText('0 / 11')).toBeInTheDocument();

    fireEvent.click(findNav('Início'));
    expect(await screen.findByRole('button', { name: /Escolher Treinamento/i })).toBeInTheDocument();

    // Navega do painel de volta para a Landing Page
    fireEvent.click(screen.getByRole('button', { name: /Voltar para a página inicial/i }));
    expect(
      await screen.findByText('30 perguntas. 30 acertos. Todas dentro do tempo.'),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
  });

  it('renderiza RoundResultScreen reprovada (VOCÊ ESTÁ APRENDENDO!) com explicação exata e revisão de erros', async () => {
    await getProfile();
    const answers = buildMixedRoundAnswers({
      roundId: 'res-round-fail',
      seed: 15,
      level: 1,
      modality: 'normal',
      correctCount: 28,
    });
    const rawSummary = calculateRoundSummary({
      id: 'res-round-fail',
      moduleId: 'multiplication',
      modality: 'normal',
      roundNumber: 1,
      level: 1,
      timeLimitMs: 10_000,
      answers,
      startedAt: 1000,
      completedAt: 95_000,
    });

    const saved = await saveCompletedRound({
      moduleId: 'multiplication',
      modality: 'normal',
      summary: rawSummary,
      answers,
    });

    render(
      <RoundResultScreen
        summary={saved.summary}
        answers={answers}
        profile={saved.profile}
        onPlayAgain={vi.fn()}
        onViewPerformance={vi.fn()}
        onGoHome={vi.fn()}
      />,
    );

    expect(screen.getByText('VOCÊ ESTÁ APRENDENDO!')).toBeInTheDocument();
    expect(screen.getAllByText('28').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('93%')).toBeInTheDocument();
    expect(screen.getByText('1,50s')).toBeInTheDocument();
    expect(screen.getByText(/28 seguidas/i)).toBeInTheDocument();
    expect(screen.getByText('Erro de cálculo')).toBeInTheDocument();
    expect(screen.getAllByText(/Tempo esgotado/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/O que faltou para aprovar nesta rodada/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Nível 2 \(9s\)/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: /Tentar novamente/i })).toBeInTheDocument();
  });

  it('renderiza RoundResultScreen aprovada com 30/30 no prazo (INCRÍVEL! VOCÊ CONSEGUIU!)', async () => {
    await getProfile();
    const answers = buildMixedRoundAnswers({
      roundId: 'res-round-pass',
      seed: 19,
      level: 1,
      modality: 'intermediate',
      correctCount: 30,
    });
    const rawSummary = calculateRoundSummary({
      id: 'res-round-pass',
      moduleId: 'multiplication',
      modality: 'intermediate',
      roundNumber: 1,
      level: 1,
      timeLimitMs: 10_000,
      answers,
      startedAt: 1000,
      completedAt: 65_000,
    });

    const saved = await saveCompletedRound({
      moduleId: 'multiplication',
      modality: 'intermediate',
      summary: rawSummary,
      answers,
    });

    render(
      <RoundResultScreen
        summary={saved.summary}
        answers={answers}
        profile={saved.profile}
        onPlayAgain={vi.fn()}
        onViewPerformance={vi.fn()}
        onGoHome={vi.fn()}
      />,
    );

    expect(screen.getByText('INCRÍVEL! VOCÊ CONSEGUIU!')).toBeInTheDocument();
    expect(screen.getByText('Modo Médio')).toBeInTheDocument();
    expect(screen.getByText('Aprovada • 30/30 no prazo')).toBeInTheDocument();
    expect(screen.getByText(/Conquistas Desbloqueadas!/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Rodada Perfeita/i).length).toBeGreaterThanOrEqual(1);
  });

  it('exibe dados reais separados por modalidade no Desempenho e permite reiniciar progresso', async () => {
    const answers1 = buildMixedRoundAnswers({
      roundId: 'dash-1',
      seed: 1,
      level: 1,
      modality: 'normal',
      correctCount: 28,
    });
    await saveCompletedRound({
      moduleId: 'multiplication',
      modality: 'normal',
      summary: calculateRoundSummary({
        id: 'dash-1',
        moduleId: 'multiplication',
        modality: 'normal',
        roundNumber: 1,
        level: 1,
        timeLimitMs: 10_000,
        answers: answers1,
        startedAt: 1000,
        completedAt: 80_000,
      }),
      answers: answers1,
    });

    const answers2 = buildMixedRoundAnswers({
      roundId: 'dash-2',
      seed: 2,
      level: 1,
      modality: 'normal',
      correctCount: 28,
    });
    await saveCompletedRound({
      moduleId: 'multiplication',
      modality: 'normal',
      summary: calculateRoundSummary({
        id: 'dash-2',
        moduleId: 'multiplication',
        modality: 'normal',
        roundNumber: 2,
        level: 1,
        timeLimitMs: 10_000,
        answers: answers2,
        startedAt: 90_000,
        completedAt: 170_000,
      }),
      answers: answers2,
    });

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

    // Trocar aba para Difícil no Desempenho mostra histórico vazio separado
    const tabsGroup = screen.getByRole('group', { name: 'Selecionar modalidade' });
    fireEvent.click(within(tabsGroup).getByRole('button', { name: /Difícil/i }));
    expect(await screen.findByText('Nenhuma rodada registrada ainda')).toBeInTheDocument();

    // Volta para Normal e reinicia todo o progresso
    fireEvent.click(within(tabsGroup).getByRole('button', { name: /Normal/i }));
    expect(await screen.findByText('Últimas Rodadas (2)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reiniciar todo o progresso/i }));
    expect(await screen.findByText('Apagar todo o progresso?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Apagar tudo/i }));

    expect(await screen.findByText('Nenhuma rodada registrada ainda')).toBeInTheDocument();
    expect(await getRounds('multiplication')).toHaveLength(0);
  });
});
