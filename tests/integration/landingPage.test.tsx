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

  it('apresenta as 3 modalidades, aprovação 30/30 sem referências antigas, controles e CTAs funcionais', async () => {
    render(<App />);

    // Hero
    expect(
      await screen.findByText(/Aprender tabuada pode ser/i),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(/Demonstração visual da tela de treinamento/i),
    ).toBeInTheDocument();

    // Três modalidades independentes e aprovação perfeita 30/30
    expect(
      screen.getByText('Três modalidades com evolução independente'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Normal').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Médio').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Difícil').length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText('30 perguntas. 30 acertos. Todas dentro do tempo.'),
    ).toBeInTheDocument();

    // Garante remoção total do critério antigo 27/30 e 24+
    const fullText = document.body.textContent ?? '';
    expect(fullText).not.toMatch(/27\/30|27\+|24\+/);

    // Pausa honesta e indicadores não científicos de concentração
    expect(screen.getByText('Pausa, reinício e volta ao início')).toBeInTheDocument();
    expect(
      screen.getByText(/Rodadas abandonadas sem pausa não são recuperadas/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Indicadores discretos de concentração')).toBeInTheDocument();
    expect(screen.getByText(/não diagnóstico científico/i)).toBeInTheDocument();

    // Reforço direcionado e Treinador Matemático anunciados claramente sem promessas futuras falsas
    expect(screen.getByText('Reforço direcionado e evolução')).toBeInTheDocument();
    expect(screen.getByText('Reforço direcionado e adaptativo')).toBeInTheDocument();
    expect(screen.getByText('Reforço direcionado com exemplos')).toBeInTheDocument();
    expect(screen.getByText('Mapa de Aprendizagem e PWA offline')).toBeInTheDocument();
    expect(fullText).not.toContain('Intermediário');
    expect(fullText).not.toMatch(
      /painel familiar|painel escolar|contas de professores|banco de dados compartilhado|inteligência artificial|assinatura|pagamento/i,
    );

    // Seções estruturais e âncoras de navegação
    expect(screen.getByText('Como funciona o treinamento')).toBeInTheDocument();
    expect(screen.getByText('Recursos focados em resultado real')).toBeInTheDocument();
    expect(screen.getByText('Pensado para pais e responsáveis')).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: 'Seções da página' });
    const navHrefs = Array.from(nav.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(navHrefs).toEqual(['#modalidades', '#como-funciona', '#recursos', '#para-pais']);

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
