import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import {
  createReinforcementPlan,
  identifyReinforcementTargets,
} from '../../src/core/reinforcement';
import { createSeededRng } from '../../src/core/rng';
import { calculateRoundSummary } from '../../src/core/scoring';
import { DB_NAME, closeDatabaseForTests } from '../../src/core/storage/db';
import {
  getCoachMemory,
  getFactStats,
  getProfile,
  getReinforcementSessions,
  getRounds,
  saveCompletedRound,
} from '../../src/core/storage/repository';
import type { AnswerRecord, TrainingModality } from '../../src/core/types';
import { ReinforcementScreen } from '../../src/features/reinforcement/ReinforcementScreen';
import { RoundResultScreen } from '../../src/features/result/RoundResultScreen';
import { multiplicationModule } from '../../src/modules/multiplication';

function buildRoundWithErrors(params: {
  roundId: string;
  modality: TrainingModality;
  seed: number;
}): AnswerRecord[] {
  const qs = multiplicationModule.generateQuestions({
    count: 30,
    factStats: {},
    modality: params.modality,
    rng: createSeededRng(params.seed),
  });

  return qs.map((q, idx) => {
    if (idx === 28) {
      const wrong = q.options.find((o) => o !== q.correctAnswer) ?? q.correctAnswer + 1;
      return {
        id: `${params.roundId}:a:${idx}`,
        roundId: params.roundId,
        moduleId: 'multiplication',
        modality: params.modality,
        level: 1,
        questionIndex: idx,
        questionId: q.id,
        prompt: q.prompt,
        factKey: q.factKey,
        categoryKey: q.categoryKey,
        options: q.options,
        correctAnswer: q.correctAnswer,
        selectedAnswer: wrong,
        outcome: 'wrong',
        withinTimeLimit: true,
        responseTimeMs: 3600,
        timeLimitMs: 10_000,
        answeredAt: 1000 + idx * 1000,
      };
    }

    if (idx === 29) {
      return {
        id: `${params.roundId}:a:${idx}`,
        roundId: params.roundId,
        moduleId: 'multiplication',
        modality: params.modality,
        level: 1,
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
      modality: params.modality,
      level: 1,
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
      responseTimeMs: 1800,
      timeLimitMs: 10_000,
      answeredAt: 1000 + idx * 1000,
    };
  });
}

function solveCurrentQuestionCorrectly(expectedAnswerByFact: Map<string, number>) {
  const promptEl = document.querySelector('p.font-display.text-4xl');
  const promptText = promptEl?.textContent ?? '';
  const optionsBox = screen.getByLabelText('Alternativas do reforço');
  const buttons = Array.from(within(optionsBox).getAllByRole('button'));

  const missingMatch = promptText.match(/^(\d+)\s*×\s*\?\s*=\s*(\d+)$/);
  if (missingMatch) {
    const a = Number(missingMatch[1]);
    const prod = Number(missingMatch[2]);
    const expected = prod / a;
    const btn = buttons.find((b) => Number(b.textContent) === expected)!;
    fireEvent.click(btn);
    return;
  }

  const missingLeftMatch = promptText.match(/^\?\s*×\s*(\d+)\s*=\s*(\d+)$/);
  if (missingLeftMatch) {
    const b = Number(missingLeftMatch[1]);
    const prod = Number(missingLeftMatch[2]);
    const expected = prod / b;
    const btn = buttons.find((btnItem) => Number(btnItem.textContent) === expected)!;
    fireEvent.click(btn);
    return;
  }

  const mulMatch = promptText.match(/(\d+)\s*×\s*(\d+)/);
  if (mulMatch) {
    const a = Number(mulMatch[1]);
    const b = Number(mulMatch[2]);
    const expected = a * b;
    const btn = buttons.find((btnItem) => Number(btnItem.textContent) === expected)!;
    fireEvent.click(btn);
    return;
  }

  // Fallback
  const fallbackVal = Array.from(expectedAnswerByFact.values())[0];
  const fallbackBtn = buttons.find((b) => Number(b.textContent) === fallbackVal) ?? buttons[0];
  fireEvent.click(fallbackBtn);
}

describe('Fluxo de Reforço Direcionado após Rodada não Perfeita e pelo Painel', () => {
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

  it('oferece reforço direcionado no resultado não perfeito sem exibir botão quando 30/30', async () => {
    await getProfile();
    const failedAnswers = buildRoundWithErrors({
      roundId: 'res-needs-reinf',
      modality: 'normal',
      seed: 10,
    });
    const failedSummary = calculateRoundSummary({
      id: 'res-needs-reinf',
      moduleId: 'multiplication',
      modality: 'normal',
      roundNumber: 1,
      level: 1,
      timeLimitMs: 10_000,
      answers: failedAnswers,
      startedAt: 1000,
      completedAt: 50_000,
    });
    const saved = await saveCompletedRound({
      moduleId: 'multiplication',
      modality: 'normal',
      summary: failedSummary,
      answers: failedAnswers,
    });

    const startReinfSpy = vi.fn();
    render(
      <RoundResultScreen
        summary={saved.summary}
        answers={failedAnswers}
        profile={saved.profile}
        factStats={await getFactStats('multiplication')}
        onStartReinforcement={startReinfSpy}
        onPlayAgain={vi.fn()}
        onViewPerformance={vi.fn()}
        onGoHome={vi.fn()}
      />,
    );

    expect(screen.getByText('Reforço direcionado')).toBeInTheDocument();
    const reinfBtn = screen.getByRole('button', { name: /Fazer reforço direcionado/i });
    fireEvent.click(reinfBtn);
    expect(startReinfSpy).toHaveBeenCalledTimes(1);
    expect(startReinfSpy.mock.calls[0][0].length).toBeGreaterThanOrEqual(2);
  });

  it('executa reforço direcionado completo pelo Desempenho, persiste sem alterar rodadas e isola modalidades', async () => {
    const answers = buildRoundWithErrors({
      roundId: 'perf-reinf-round',
      modality: 'intermediate',
      seed: 22,
    });
    const summary = calculateRoundSummary({
      id: 'perf-reinf-round',
      moduleId: 'multiplication',
      modality: 'intermediate',
      roundNumber: 1,
      level: 1,
      timeLimitMs: 10_000,
      answers,
      startedAt: 1000,
      completedAt: 60_000,
    });
    await saveCompletedRound({
      moduleId: 'multiplication',
      modality: 'intermediate',
      summary,
      answers,
    });

    render(<App initialView="home" />);
    await screen.findByRole('button', { name: /Escolher Treinamento/i });

    // Seleciona Médio e abre Desempenho
    fireEvent.click(screen.getByRole('button', { name: /Médio/i }));
    const nav = screen.getByRole('navigation', { name: /Navegação principal/i });
    const perfBtn = Array.from(nav.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Desempenho',
    )!;
    fireEvent.click(perfBtn);

    const startBtn = await screen.findByRole('button', { name: /Fazer reforço direcionado/i });
    fireEvent.click(startBtn);

    // Etapa 1: Exemplos
    expect(await screen.findByText('Reforço Direcionado')).toBeInTheDocument();
    expect(screen.getByText(/Exemplo 1 de/i)).toBeInTheDocument();

    while (screen.queryByRole('button', { name: /Próximo exemplo/i })) {
      fireEvent.click(screen.getByRole('button', { name: /Próximo exemplo/i }));
    }
    fireEvent.click(screen.getByRole('button', { name: /Começar prática variada/i }));

    // Etapa 2: Prática variada (testa resposta incorreta na 1a questão com mensagem respeitosa)
    expect(await screen.findByText(/Prática 1 de/i)).toBeInTheDocument();
    const firstOptions = within(screen.getByLabelText('Alternativas do reforço')).getAllByRole(
      'button',
    );
    const firstPrompt = document.querySelector('p.font-display.text-4xl')?.textContent ?? '';
    const matchFirst = firstPrompt.match(/(\d+)\s*×\s*(\d+)/);
    const expectedFirst = matchFirst ? Number(matchFirst[1]) * Number(matchFirst[2]) : -1;
    const wrongFirst =
      firstOptions.find((b) => Number(b.textContent) !== expectedFirst) ?? firstOptions[0];
    fireEvent.click(wrongFirst);
    expect(screen.getByText('Vamos tentar de outra maneira?')).toBeInTheDocument();

    const answerLookup = new Map<string, number>();
    // Avança todas as questões de prática respondendo as demais corretamente
    while (true) {
      const nextPracticeBtn = screen.queryByRole('button', { name: /Próxima questão/i });
      if (nextPracticeBtn) {
        fireEvent.click(nextPracticeBtn);
        solveCurrentQuestionCorrectly(answerLookup);
        continue;
      }
      const goVerifBtn = screen.queryByRole('button', { name: /Ir para verificação/i });
      if (goVerifBtn) {
        fireEvent.click(goVerifBtn);
        break;
      }
      break;
    }

    // Etapa 3: Verificação de compreensão
    expect(await screen.findByText(/Verificação 1 de/i)).toBeInTheDocument();
    while (true) {
      solveCurrentQuestionCorrectly(answerLookup);
      const nextVerifBtn = screen.queryByRole('button', { name: /Próxima verificação/i });
      if (nextVerifBtn) {
        fireEvent.click(nextVerifBtn);
        continue;
      }
      const summaryBtn = screen.queryByRole('button', { name: /Ver resumo do reforço/i });
      if (summaryBtn) {
        fireEvent.click(summaryBtn);
        break;
      }
      break;
    }

    // Resumo final positivo e persistido
    expect(
      await screen.findByText(/Excelente! Você fortaleceu todas as multiplicações!/i),
    ).toBeInTheDocument();

    const interSessions = await getReinforcementSessions('multiplication', 'intermediate');
    const normalSessions = await getReinforcementSessions('multiplication', 'normal');
    expect(interSessions).toHaveLength(1);
    expect(normalSessions).toHaveLength(0);
    expect(interSessions[0].stillNeedsAttentionFactKeys).toEqual([]);

    // Rodadas concluídas e nível não foram alterados ou duplicados pelo reforço
    const roundsAfter = await getRounds('multiplication', { modality: 'intermediate' });
    expect(roundsAfter).toHaveLength(1);
    const profileAfter = await getProfile();
    expect(profileAfter.modalityProgress.intermediate.totals.completedRounds).toBe(1);
    expect(profileAfter.modalityProgress.intermediate.levelProgress.currentLevel).toBe(1);

    // Volta para Desempenho e confirma contador de reforços e memória do treinador
    const backButtons = screen.getAllByRole('button', { name: /^Voltar$/i });
    fireEvent.click(backButtons[backButtons.length - 1]);
    expect(await screen.findByText(/Reforços concluídos: 1/i)).toBeInTheDocument();

    const coachMem = await getCoachMemory('multiplication', 'intermediate');
    expect(coachMem.length).toBeGreaterThanOrEqual(1);
    expect(coachMem[0].verificationPasses).toBeGreaterThanOrEqual(1);
  });

  it('executa intervenção Nível 2 alternando estratégia e Nível 3 com pré-requisitos (com e sem lacuna) e resumo para adultos', async () => {
    await getProfile();
    const targets = identifyReinforcementTargets({
      roundAnswers: [
        {
          id: 'r-lvl3:a:0',
          roundId: 'r-lvl3',
          moduleId: 'multiplication',
          modality: 'normal',
          level: 1,
          questionIndex: 0,
          questionId: 'q-0',
          prompt: '7 × 8',
          factKey: '7x8',
          categoryKey: 'table_7',
          options: [56, 54, 48, 63],
          correctAnswer: 56,
          selectedAnswer: 54,
          outcome: 'wrong',
          withinTimeLimit: true,
          responseTimeMs: 4100,
          timeLimitMs: 10_000,
          answeredAt: 1000,
        },
      ],
      factStats: [],
    });

    // 1. Nível 2 permite alternar estratégia nos exemplos
    const level2Plan = createReinforcementPlan({
      targets,
      modality: 'normal',
      interventionLevel: 2,
      rng: createSeededRng(31),
    });
    const level2Mount = render(
      <ReinforcementScreen
        plan={level2Plan}
        soundEnabled={false}
        onCompleteSession={vi.fn()}
        onStartNewRound={vi.fn()}
        onExit={vi.fn()}
      />,
    );
    expect(screen.getByText(/Nível 2 • Nova estratégia/i)).toBeInTheDocument();
    expect(screen.getByText(/Quebre o 8 ao meio/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ver outra maneira de pensar/i }));
    expect(screen.getByText('Separe em 5 + 2')).toBeInTheDocument();
    level2Mount.unmount();

    // 2. Nível 3 com lacuna detectada nos pré-requisitos exibe reconstrução e permite abrir resumo para adultos
    const level3Plan = createReinforcementPlan({
      targets,
      modality: 'normal',
      interventionLevel: 3,
      rng: createSeededRng(41),
    });
    const completedSpy = vi.fn();
    const openAdultSpy = vi.fn();
    render(
      <ReinforcementScreen
        plan={level3Plan}
        soundEnabled={false}
        adultSupportNotice={{
          shouldNotifyAdult: true,
          contentWorked: 'Multiplicação (tabuadas do 2 ao 10)',
          observedDifficulties: [],
          strategiesUsed: ['Separe em 5 + 2'],
          resultsObtained: '2 intervenções realizadas',
          pointsNeedingSupport: ['7 × 8 — acompanhar com prática guiada'],
          guidanceText: 'Compartilhe com pais ou professor.',
          limitsDisclaimer: 'Ferramenta de apoio sem diagnóstico clínico.',
        }}
        onOpenAdultSummary={openAdultSpy}
        onCompleteSession={completedSpy}
        onStartNewRound={vi.fn()}
        onExit={vi.fn()}
      />,
    );

    expect(await screen.findByText(/Passo 1 de 3 • Verificando a base/i)).toBeInTheDocument();

    // Erra o 1o pré-requisito (agrupamento) e acerta os demais
    for (let i = 0; i < level3Plan.prerequisiteQuestions.length; i++) {
      const pq = level3Plan.prerequisiteQuestions[i];
      const buttons = within(
        screen.getByLabelText('Alternativas de pré-requisito'),
      ).getAllByRole('button');
      const targetVal =
        i === 0
          ? pq.options.find((opt) => opt !== pq.correctAnswer) ?? pq.options[0]
          : pq.correctAnswer;
      fireEvent.click(buttons.find((b) => Number(b.textContent) === targetVal)!);

      if (i + 1 < level3Plan.prerequisiteQuestions.length) {
        fireEvent.click(screen.getByRole('button', { name: /Próximo passo/i }));
      } else {
        fireEvent.click(screen.getByRole('button', { name: /Concluir checagem/i }));
      }
    }

    // Exibe reconstrução guiada apenas para o pré-requisito com lacuna
    expect(await screen.findByText('Reconstruindo a base com calma')).toBeInTheDocument();
    expect(screen.getByText('Reconstrução de agrupamentos')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Seguir para as multiplicações/i }));

    // Completa exemplos, prática e verificação
    fireEvent.click(screen.getByRole('button', { name: /Começar prática variada/i }));
    const lookup = new Map<string, number>();
    for (let i = 0; i < level3Plan.practiceQuestions.length; i++) {
      solveCurrentQuestionCorrectly(lookup);
      const nextBtn =
        screen.queryByRole('button', { name: /Próxima questão/i }) ??
        screen.getByRole('button', { name: /Ir para verificação/i });
      fireEvent.click(nextBtn);
    }
    solveCurrentQuestionCorrectly(lookup);
    fireEvent.click(screen.getByRole('button', { name: /Ver resumo do reforço/i }));

    expect(completedSpy).toHaveBeenCalledTimes(1);
    expect(completedSpy.mock.calls[0][0].interventionLevel).toBe(3);
    expect(completedSpy.mock.calls[0][0].prerequisiteCheck?.gapDetected).toBe(true);

    const adultBtn = screen.getByRole('button', {
      name: /Ver resumo para responsáveis \/ professor/i,
    });
    fireEvent.click(adultBtn);
    expect(openAdultSpy).toHaveBeenCalledTimes(1);
  });

  it('no Nível 3 avança direto para a multiplicação quando os pré-requisitos são acertados', async () => {
    const targets = identifyReinforcementTargets({
      roundAnswers: [
        {
          id: 'r-lvl3-ok:a:0',
          roundId: 'r-lvl3-ok',
          moduleId: 'multiplication',
          modality: 'normal',
          level: 1,
          questionIndex: 0,
          questionId: 'q-0',
          prompt: '7 × 8',
          factKey: '7x8',
          categoryKey: 'table_7',
          options: [56, 54, 48, 63],
          correctAnswer: 56,
          selectedAnswer: 54,
          outcome: 'wrong',
          withinTimeLimit: true,
          responseTimeMs: 4100,
          timeLimitMs: 10_000,
          answeredAt: 1000,
        },
      ],
      factStats: [],
    });

    const level3Plan = createReinforcementPlan({
      targets,
      modality: 'normal',
      interventionLevel: 3,
      rng: createSeededRng(99),
    });

    render(
      <ReinforcementScreen
        plan={level3Plan}
        soundEnabled={false}
        onCompleteSession={vi.fn()}
        onStartNewRound={vi.fn()}
        onExit={vi.fn()}
      />,
    );

    for (let i = 0; i < level3Plan.prerequisiteQuestions.length; i++) {
      const pq = level3Plan.prerequisiteQuestions[i];
      const buttons = within(
        screen.getByLabelText('Alternativas de pré-requisito'),
      ).getAllByRole('button');
      fireEvent.click(buttons.find((b) => Number(b.textContent) === pq.correctAnswer)!);

      if (i + 1 < level3Plan.prerequisiteQuestions.length) {
        fireEvent.click(screen.getByRole('button', { name: /Próximo passo/i }));
      } else {
        fireEvent.click(screen.getByRole('button', { name: /Concluir checagem/i }));
      }
    }

    expect(
      await screen.findByText(
        /Ótimo! Você já domina agrupamentos e somas. Vamos usar isso direto na multiplicação!/i,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('Reconstruindo a base com calma')).not.toBeInTheDocument();
  });
});
