import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import App from '../../src/App';
import { DB_NAME, closeDatabaseForTests } from '../../src/core/storage/db';

describe('Landing Page e Transição para o Dashboard', () => {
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

  it('exibe as 6 seções da landing page na raiz /, abre guia de instalação e entra em /app', async () => {
    render(<App />);

    // Hero
    expect(
      await screen.findByText(/Aprender tabuada pode ser/i),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(/Demonstração visual da tela de treinamento/i),
    ).toBeInTheDocument();

    // Seções 2 a 6
    expect(screen.getByText('Como funciona o treinamento')).toBeInTheDocument();
    expect(screen.getByText('Recursos focados em resultado real')).toBeInTheDocument();
    expect(
      screen.getByText(/Identifica dificuldades e incentiva sem frustrar/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Pensado para pais e responsáveis')).toBeInTheDocument();
    expect(
      screen.getByText(/Pronto para começar sua primeira rodada de 30 perguntas/i),
    ).toBeInTheDocument();

    // Botão funcional de instalação Android
    fireEvent.click(screen.getByRole('button', { name: 'Instalar no Android' }));
    expect(await screen.findByText(/Como instalar pelo Chrome no Android/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Entendi/i }));

    // Entrada no Dashboard matemático
    const ctaButtons = screen.getAllByRole('button', { name: /Começar a aprender/i });
    expect(ctaButtons.length).toBeGreaterThanOrEqual(2);
    fireEvent.click(ctaButtons[0]);

    expect(await screen.findByRole('button', { name: /Escolher Treinamento/i })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/app');
  });
});
