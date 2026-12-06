import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import { createSeededRng } from '../../src/core/rng';
import { DB_NAME, closeDatabaseForTests } from '../../src/core/storage/db';
import { getInterruptionDiagnostics } from '../../src/core/storage/localPrefs';
import { getRounds } from '../../src/core/storage/repository';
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

describe('Fluxo de Treinamento, Cronômetro e Política de Interrupção', () => {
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

  it('dispara timeout automático, bloqueia duplo clique e conclui 30 perguntas com avanço automático', () => {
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
        level={1}
        timeLimitMs={10_000}
        questions={questions}
        soundEnabled={false}
        reducedMotion
        clock={clock}
        onCompleteRound={completedSpy}
        onAbortRound={abortSpy}
        onRestartAfterInterruption={abortSpy}
      />,
    );

    // Pergunta 1/30: libera após rAF inicial
    act(() => {
      vi.advanceTimersByTime(30);
    });
    expect(screen.getByText('1 / 30')).toBeInTheDocument();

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

    // Responde perguntas 2..30 clicando 2x rapidamente na resposta certa (testa trava de duplicidade)
    for (let index = 1; index < 30; index++) {
      act(() => {
        vi.advanceTimersByTime(30);
      });

      const q = questions[index];
      expect(screen.getByText(`${index + 1} / 30`)).toBeInTheDocument();

      const correctButton = screen.getByRole('button', {
        name: String(q.correctAnswer),
      });

      act(() => {
        clock.advance(1200);
        fireEvent.click(correctButton);
        fireEvent.click(correctButton); // segundo toque bloqueado
      });

      act(() => {
        vi.advanceTimersByTime(500);
      });
    }

    expect(completedSpy).toHaveBeenCalledTimes(1);
    const [answers] = completedSpy.mock.calls[0];
    expect(answers).toHaveLength(30);
    expect(answers[0].outcome).toBe('timeout');
    expect(answers.filter((a) => a.outcome === 'correct')).toHaveLength(29);
    expect(new Set(answers.map((a) => a.questionIndex)).size).toBe(30);
  });

  it('descarta rodada quando o app volta de suspensão sem salvar no IndexedDB', async () => {
    render(<App initialView="home" />);

    await screen.findByRole('button', { name: /Escolher Treinamento/i });
    fireEvent.click(screen.getByRole('button', { name: /Escolher Treinamento/i }));
    await screen.findByText('Escolha seu Treino');
    fireEvent.click(screen.getByRole('button', { name: /Iniciar Treinamento/i }));

    const skipBtn = await screen.findByRole('button', { name: /Começar agora/i });
    fireEvent.click(skipBtn);
    await screen.findByText('1 / 30');

    // Simula ida para segundo plano e retomada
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

  it('descarta rodada ao sair pelo botão de saída sem gravar no IndexedDB', async () => {
    render(<App initialView="home" />);

    await screen.findByRole('button', { name: /Escolher Treinamento/i });
    fireEvent.click(screen.getByRole('button', { name: /Escolher Treinamento/i }));
    await screen.findByText('Escolha seu Treino');
    fireEvent.click(screen.getByRole('button', { name: /Iniciar Treinamento/i }));

    const skipBtn = await screen.findByRole('button', { name: /Começar agora/i });
    fireEvent.click(skipBtn);
    await screen.findByText('1 / 30');

    fireEvent.click(screen.getByRole('button', { name: /Sair do treinamento/i }));
    expect(await screen.findByText('Sair da rodada?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sim, sair/i }));
    expect(await screen.findByText('Escolha seu Treino')).toBeInTheDocument();

    const storedRounds = await getRounds('multiplication');
    expect(storedRounds).toHaveLength(0);
  });
});
