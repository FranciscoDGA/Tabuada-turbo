import { fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import App from '../../src/App';
import { DB_NAME, closeDatabaseForTests } from '../../src/core/storage/db';
import { setActiveRoundMarker } from '../../src/core/storage/localPrefs';

describe('Segurança em React 19 StrictMode', () => {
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

  it('preserva aviso de interrupção após double-mount do StrictMode e não descarta rodada ativa', async () => {
    setActiveRoundMarker({
      roundId: 'prev-interrupted',
      moduleId: 'multiplication',
      level: 1,
      questionIndex: 4,
      startedAt: Date.now() - 10_000,
    });

    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );

    expect(
      await screen.findByText(/A rodada anterior foi interrompida antes de terminar/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Escolher Treinamento/i }));
    await screen.findByText('Escolha seu Treino');
    fireEvent.click(screen.getByRole('button', { name: /Iniciar Treinamento/i }));

    const skipBtn = await screen.findByRole('button', { name: /Começar agora/i });
    fireEvent.click(skipBtn);

    expect(await screen.findByText('1 / 30')).toBeInTheDocument();
    expect(screen.queryByText('Treino interrompido')).not.toBeInTheDocument();
  });
});
