import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import { createSeededRng } from '../../src/core/rng';
import { calculateRoundSummary } from '../../src/core/scoring';
import { DB_NAME, closeDatabaseForTests } from '../../src/core/storage/db';
import { getInterruptionDiagnostics } from '../../src/core/storage/localPrefs';
import { getRounds, saveCompletedRound } from '../../src/core/storage/repository';
import type { AnswerRecord, Clock } from '../../src/core/types';
import { TrainingPlayScreen } from '../../src/features/play/TrainingPlayScreen';
import { multiplicationModule } from '../../src/modules/multiplication';

function createControlledClock(startMs: number = 1000): Clock & {
  advance: (ms: number) => void;
} {
  let current = startMs;
  return {
    now: () => current,
    advance: (ms: number) => {
      current += ms;
    },
  };
}

function setDocumentVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => state,
  });
}

describe('Fluxo de Treinamento, Pausa, Reinício, Concentração, Saída e Interrupções', () => {
  beforeEach(() => {
    setDocumentVisibility('visible');
  });

  afterEach(async () => {
    vi.useRealTimers();
    setDocumentVisibility('visible');
    localStorage.clear();
    await closeDatabaseForTests();
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  });

  it('dispara timeout automático, exibe indicadores discretos de concentração sem interromper e conclui 30 perguntas', () => {
    vi.useFakeTimers();
    const clock = createControlledClock(0);
    const questions = multiplicationModule.generateQuestions({
      count: 30,
      factStats: {},
      rng: createSeededRng(33),
    });

    const completedSpy = vi.fn<
      (answers: readonly AnswerRecord[], startedAt: number, completedAt: number) => void
    >();
    const abortSpy = vi.fn();

    render(
      <TrainingPlayScreen
        roundId="round-full-30"
        module={multiplicationModule}
        modality="normal"
        level={1}
        timeLimitMs={10_000}
        questions={questions}
        nextAchievementTitle="Marcha 9 Segundos"
        soundEnabled={false}
        reducedMotion
        clock={clock}
        onCompleteRound={completedSpy}
        onAbortRound={abortSpy}
        onRestartAfterInterruption={abortSpy}
      />,
    );

    // Pergunta 1/30: libera após rAF inicial + mensagem inicial de concentração
    act(() => {
      vi.advanceTimersByTime(30);
    });
    expect(screen.getByText('1 / 30')).toBeInTheDocument();
    expect(screen.getByText('Respire, pense e responda!')).toBeInTheDocument();
    expect(screen.getByText(/Próxima conquista: Marcha 9 Segundos/i)).toBeInTheDocument();

    // Antes do limite (9,95s): pergunta ainda ativa
    act(() => {
      clock.advance(9950);
      vi.advanceTimersByTime(50);
    });
    expect(screen.getByText('1 / 30')).toBeInTheDocument();
    expect(screen.queryByText(/Tempo esgotado!/i)).not.toBeInTheDocument();

    // Cruza os 10s (10,05s): dispara timeout automático e exibe feedback
    act(() => {
      clock.advance(100);
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByText(/Tempo esgotado!/i)).toBeInTheDocument();

    // Avança automaticamente para pergunta 2 após janela de feedback (800ms)
    act(() => {
      vi.advanceTimersByTime(850);
    });
    expect(screen.getByText('2 / 30')).toBeInTheDocument();

    const observedConcentrationMessages = new Set<string>();

    // Responde perguntas 2..30 clicando 2x rapidamente na resposta certa
    for (let index = 1; index < 30; index++) {
      act(() => {
        vi.advanceTimersByTime(30);
      });

      const q = questions[index];
      expect(screen.getByText(`${index + 1} / 30`)).toBeInTheDocument();

      for (const msg of [
        'Continue concentrado!',
        'Você está evoluindo!',
        'Mais uma etapa concluída!',
        'Você está quase lá!',
      ]) {
        if (screen.queryByText(msg)) {
          observedConcentrationMessages.add(msg);
        }
      }

      const optionButtons = screen
        .getByLabelText('Alternativas de resposta')
        .querySelectorAll('button');
      expect(optionButtons).toHaveLength(4);
      for (const btn of optionButtons) {
        expect(btn).not.toBeDisabled();
      }

      const correctButton = screen.getByRole('button', {
        name: String(q.correctAnswer),
      });

      act(() => {
        clock.advance(1200);
        fireEvent.click(correctButton);
        fireEvent.click(correctButton);
      });

      act(() => {
        vi.advanceTimersByTime(500);
      });
    }

    expect(observedConcentrationMessages.has('Continue concentrado!')).toBe(true);
    expect(observedConcentrationMessages.has('Você está evoluindo!')).toBe(true);
    expect(observedConcentrationMessages.has('Mais uma etapa concluída!')).toBe(true);
    expect(observedConcentrationMessages.has('Você está quase lá!')).toBe(true);

    expect(completedSpy).toHaveBeenCalledTimes(1);
    const [answers] = completedSpy.mock.calls[0];
    expect(answers).toHaveLength(30);
    expect(answers[0].outcome).toBe('timeout');
    expect(answers.filter((a) => a.outcome === 'correct')).toHaveLength(29);
    expect(new Set(answers.map((a) => a.questionIndex)).size).toBe(30);
  });

  it('pausa cronômetro preservando pergunta e tempo restante, bloqueia alternativas e retoma sem duplicar timers', () => {
    vi.useFakeTimers();
    const clock = createControlledClock(0);
    const questions = multiplicationModule.generateQuestions({
      count: 30,
      factStats: {},
      rng: createSeededRng(77),
    });

    const completedSpy = vi.fn<
      (answers: readonly AnswerRecord[], startedAt: number, completedAt: number) => void
    >();

    render(
      <TrainingPlayScreen
        roundId="round-pause-test"
        module={multiplicationModule}
        modality="intermediate"
        level={1}
        timeLimitMs={10_000}
        questions={questions}
        soundEnabled={false}
        reducedMotion
        clock={clock}
        onCompleteRound={completedSpy}
        onAbortRound={vi.fn()}
        onRestartAfterInterruption={vi.fn()}
      />,
    );

    act(() => {
      vi.advanceTimersByTime(30);
    });
    expect(screen.getByText('1 / 30')).toBeInTheDocument();

    // Avança 3,5s -> restante 6,5s
    act(() => {
      clock.advance(3500);
      vi.advanceTimersByTime(50);
    });
    expect(screen.getByText('6,5s')).toBeInTheDocument();

    // Clica em Pausar
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /Pausar rodada/i }));
    });

    expect(screen.getByText('Treinamento pausado')).toBeInTheDocument();
    expect(screen.getByText(/Pergunta 1 de 30 preservada/i)).toBeInTheDocument();
    expect(screen.getAllByText('6,5s').length).toBeGreaterThanOrEqual(1);

    // Alternativas bloqueadas durante a pausa
    const lockedButtons = screen
      .getByLabelText('Alternativas de resposta')
      .querySelectorAll('button');
    expect(lockedButtons).toHaveLength(4);
    for (const btn of lockedButtons) {
      expect(btn).toBeDisabled();
    }

    // Passa 25 segundos com o treino pausado: não ocorre timeout e tempo continua 6,5s
    act(() => {
      clock.advance(25_000);
      vi.advanceTimersByTime(25_000);
    });
    expect(screen.queryByText(/Tempo esgotado!/i)).not.toBeInTheDocument();
    expect(screen.getAllByText('6,5s').length).toBeGreaterThanOrEqual(1);

    // Retoma treinamento
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /Continuar treinamento/i }));
      vi.advanceTimersByTime(30);
    });

    expect(screen.getByText('1 / 30')).toBeInTheDocument();
    expect(screen.queryByText('Treinamento pausado')).not.toBeInTheDocument();
    expect(screen.getByText(`${questions[0].prompt} = ?`)).toBeInTheDocument();

    // Avança 2s e responde: tempo restante antes do clique ~ 4,5s e tempo gasto = 5,5s
    act(() => {
      clock.advance(2000);
      vi.advanceTimersByTime(40);
    });

    const correctBtn = screen.getByRole('button', {
      name: String(questions[0].correctAnswer),
    });
    expect(correctBtn).not.toBeDisabled();

    act(() => {
      fireEvent.click(correctBtn);
    });

    expect(screen.getByText(/5\.5s/i)).toBeInTheDocument();

    // Avança para pergunta 2 e garante que timer antigo não disparou timeout fantasma
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByText('2 / 30')).toBeInTheDocument();

    act(() => {
      clock.advance(20_000);
      vi.advanceTimersByTime(10_500);
    });
    // Somente Q2 expirou naturalmente; Q1 continuou registrada 1 única vez
    expect(screen.getByText(/Acertos: 1\/30/i)).toBeInTheDocument();
  });

  it('descarta rodada quando o app volta de suspensão sem usar pausa e sem salvar no IndexedDB', async () => {
    render(<App initialView="home" />);

    await screen.findByRole('button', { name: /Escolher Treinamento/i });
    fireEvent.click(screen.getByRole('button', { name: /Escolher Treinamento/i }));
    await screen.findByText('Escolha seu Treino');
    fireEvent.click(screen.getByRole('button', { name: /Iniciar Treinamento/i }));

    const skipBtn = await screen.findByRole('button', { name: /Começar agora/i });
    fireEvent.click(skipBtn);
    await screen.findByText('1 / 30');

    act(() => {
      setDocumentVisibility('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
    });

    act(() => {
      setDocumentVisibility('visible');
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(await screen.findByText('Treino interrompido')).toBeInTheDocument();
    expect(
      screen.getByText(/Esta rodada foi descartada e todo o seu histórico anterior continua salvo/i),
    ).toBeInTheDocument();

    const storedRounds = await getRounds('multiplication');
    expect(storedRounds).toHaveLength(0);

    const diagnostics = getInterruptionDiagnostics();
    expect(diagnostics.length).toBeGreaterThanOrEqual(1);
    expect(diagnostics[0].reason).toBe('background_resume');
  });

  it('pede confirmação exata ao sair da rodada, descarta sem gravar e retorna à landing page', async () => {
    render(<App initialView="home" />);

    await screen.findByRole('button', { name: /Escolher Treinamento/i });
    fireEvent.click(screen.getByRole('button', { name: /Escolher Treinamento/i }));
    await screen.findByText('Escolha seu Treino');
    fireEvent.click(screen.getByRole('button', { name: /Iniciar Treinamento/i }));

    const skipBtn = await screen.findByRole('button', { name: /Começar agora/i });
    fireEvent.click(skipBtn);
    await screen.findByText('1 / 30');

    fireEvent.click(screen.getByRole('button', { name: 'Sair para a página inicial' }));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText('Você deseja sair desta rodada? O progresso desta rodada será perdido.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Continuar treinando' })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Sair para a página inicial' }));

    expect(
      await screen.findByText('30 perguntas. 30 acertos. Todas dentro do tempo.'),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
    expect(await getRounds('multiplication')).toHaveLength(0);
  });

  it('reinicia rodada com nova sequência de 30 perguntas, mesma modalidade e nível, sem apagar histórico', async () => {
    // Pré-popula 1 rodada concluída no modo Difícil para garantir preservação integral
    const qSeed = multiplicationModule.generateQuestions({
      count: 30,
      factStats: {},
      modality: 'hard',
      rng: createSeededRng(404),
    });
    const prevAnswers: AnswerRecord[] = qSeed.map((q, idx) => ({
      id: `prev-h:a:${idx}`,
      roundId: 'prev-hard-round',
      moduleId: 'multiplication',
      modality: 'hard',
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
      responseTimeMs: 2000,
      timeLimitMs: 10_000,
      answeredAt: 1000 + idx * 100,
    }));
    await saveCompletedRound({
      moduleId: 'multiplication',
      modality: 'hard',
      summary: calculateRoundSummary({
        id: 'prev-hard-round',
        moduleId: 'multiplication',
        modality: 'hard',
        roundNumber: 1,
        level: 1,
        timeLimitMs: 10_000,
        answers: prevAnswers,
        startedAt: 1000,
        completedAt: 50_000,
      }),
      answers: prevAnswers,
    });

    render(<App initialView="home" />);
    await screen.findByRole('button', { name: /Escolher Treinamento/i });
    fireEvent.click(screen.getByRole('button', { name: /Difícil/i }));
    fireEvent.click(screen.getByRole('button', { name: /Escolher Treinamento/i }));
    await screen.findByText('Escolha seu Treino');
    fireEvent.click(screen.getByRole('button', { name: /Iniciar Treinamento \(Difícil\)/i }));

    fireEvent.click(await screen.findByRole('button', { name: /Começar agora/i }));
    await screen.findByText('1 / 30');

    // Responde Q1 para avançar antes de reiniciar
    const firstOpts = screen.getByLabelText('Alternativas de resposta').querySelectorAll('button');
    fireEvent.click(firstOpts[0]);

    // Aguarda passar feedback breve ou abre Reiniciar direto
    fireEvent.click(screen.getByRole('button', { name: 'Reiniciar rodada' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Reiniciar rodada?')).toBeInTheDocument();
    expect(within(dialog).getByText(/modo Difícil/i)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Reiniciar rodada' }));

    // Inicia nova rodada na contagem 3..2..1 mantendo Difícil e Nível 1
    expect(await screen.findByText('Modo Difícil')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: /Começar agora/i }));
    expect(await screen.findByText('1 / 30')).toBeInTheDocument();
    expect(screen.getByText(/Acertos: 0\/30/i)).toBeInTheDocument();

    // Histórico anterior permanece intacto
    const hardRounds = await getRounds('multiplication', { modality: 'hard' });
    expect(hardRounds).toHaveLength(1);
    expect(hardRounds[0].id).toBe('prev-hard-round');
  });

  it('congela avanço do feedback ao abrir modal de confirmação e retoma ao cancelar', () => {
    vi.useFakeTimers();
    const clock = createControlledClock(0);
    const questions = multiplicationModule.generateQuestions({
      count: 30,
      factStats: {},
      rng: createSeededRng(51),
    });

    render(
      <TrainingPlayScreen
        roundId="round-feedback-modal"
        module={multiplicationModule}
        modality="normal"
        level={1}
        timeLimitMs={10_000}
        questions={questions}
        soundEnabled={false}
        reducedMotion
        clock={clock}
        onCompleteRound={vi.fn()}
        onAbortRound={vi.fn()}
        onRestartAfterInterruption={vi.fn()}
      />,
    );

    act(() => {
      vi.advanceTimersByTime(30);
    });

    const correctBtn = screen.getByRole('button', {
      name: String(questions[0].correctAnswer),
    });
    act(() => {
      clock.advance(1100);
      fireEvent.click(correctBtn);
    });

    // Durante a janela de feedback, abre modal de Reiniciar
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Reiniciar rodada' }));
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Mesmo após 5 segundos, não avança para pergunta 2 atrás do modal
    act(() => {
      clock.advance(5000);
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText('1 / 30')).toBeInTheDocument();

    // Cancela o modal -> avança com segurança para pergunta 2
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Continuar treinando' }));
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('2 / 30')).toBeInTheDocument();
  });

  it('descarta rodada em andamento ao acionar Voltar do navegador (popstate)', async () => {
    render(<App initialView="home" />);

    await screen.findByRole('button', { name: /Escolher Treinamento/i });
    fireEvent.click(screen.getByRole('button', { name: /Escolher Treinamento/i }));
    await screen.findByText('Escolha seu Treino');
    fireEvent.click(screen.getByRole('button', { name: /Iniciar Treinamento/i }));

    fireEvent.click(await screen.findByRole('button', { name: /Começar agora/i }));
    await screen.findByText('1 / 30');

    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(
      await screen.findByText(/A rodada foi encerrada ao voltar de página e descartada/i),
    ).toBeInTheDocument();
    expect(await getRounds('multiplication')).toHaveLength(0);
  });
});
