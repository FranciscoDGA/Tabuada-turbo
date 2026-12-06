import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import App from '../../src/App';
import { DB_NAME, closeDatabaseForTests } from '../../src/core/storage/db';

describe('Fluxo Principal da Interface - Tabuada Turbo', () => {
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

  it('navega da landing page ao dashboard, alterna modalidades, exibe desafio pré-rodada e joga multiplicação', async () => {
    const user = userEvent.setup();
    render(<App />);

    const enterButtons = await screen.findAllByRole('button', {
      name: /Começar a aprender/i,
    });
    await user.click(enterButtons[0]);

    expect(screen.getAllByText(/Desafio dos 7 Segundos/i).length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /Escolher Treinamento/i }));

    expect(await screen.findByText('Escolha seu Treino')).toBeInTheDocument();
    expect(screen.getByText('Multiplicação')).toBeInTheDocument();
    expect(screen.getAllByText('Em breve').length).toBe(5);

    // Verifica todas as 3 modalidades disponíveis e alterna para Intermediário
    const interBtn = screen.getByRole('button', { name: /Intermediário/i });
    await user.click(interBtn);
    expect(
      screen.getByText(/Seu desafio: 30 perguntas, 30 acertos e todas dentro do tempo/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Conquista em foco')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Iniciar Treinamento \(Intermediário\)/i }));

    const skipBtn = await screen.findByRole('button', { name: /Começar agora/i });
    await user.click(skipBtn);

    await waitFor(() => {
      expect(screen.getByText('1 / 30')).toBeInTheDocument();
    });

    expect(screen.getByText(/Acertos: 0\/30/i)).toBeInTheDocument();
    expect(screen.getByText(/Respire, pense e responda!/i)).toBeInTheDocument();

    const optionButtons = screen
      .getByLabelText('Alternativas de resposta')
      .querySelectorAll('button');
    expect(optionButtons).toHaveLength(4);

    await user.click(optionButtons[0]);
    await waitFor(() => {
      expect(
        screen.getByText(/Acertou!|Mandou bem!|Muito rápido!|Excelente!|Quase! A resposta certa/i),
      ).toBeInTheDocument();
    });
  });
});
