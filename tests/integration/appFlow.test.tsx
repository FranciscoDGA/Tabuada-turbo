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

  it('navega da landing page para o dashboard, inicia multiplicação e exibe feedback imediato', async () => {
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

    await user.click(screen.getByRole('button', { name: /Iniciar Treinamento/i }));

    const skipBtn = await screen.findByRole('button', { name: /Começar agora/i });
    await user.click(skipBtn);

    await waitFor(() => {
      expect(screen.getByText('1 / 30')).toBeInTheDocument();
    });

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
