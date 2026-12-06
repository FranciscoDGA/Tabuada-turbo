import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import { buildFactExplanation, createReinforcementPlan, identifyReinforcementTargets } from '../../src/core/reinforcement';
import { createSeededRng } from '../../src/core/rng';
import { calculateRoundSummary } from '../../src/core/scoring';
import { DB_NAME, DB_VERSION, closeDatabaseForTests, getDatabase } from '../../src/core/storage/db';
import {
  getCoachMemory,
  getFactStats,
  getProfile,
  getReinforcementSessions,
  getRounds,
  saveCompletedRound,
  saveReinforcementSession,
  updateSelectedModality,
  updateSettings,
} from '../../src/core/storage/repository';
import type { AnswerRecord, LevelNumber, TrainingModality } from '../../src/core/types';
import { LandingPage } from '../../src/features/landing/LandingPage';
import { ReinforcementScreen } from '../../src/features/reinforcement/ReinforcementScreen';
import { multiplicationModule } from '../../src/modules/multiplication';

function buildAnswersForLevel(params: {
  roundId: string;
  modality: TrainingModality;
  level: LevelNumber;
  timeLimitMs: number;
  correctCount: number;
  seed: number;
}): AnswerRecord[] {
  const qs = multiplicationModule.generateQuestions({
    count: 30,
    factStats: {},
    modality: params.modality,
    rng: createSeededRng(params.seed),
  });
  return qs.map((q, idx) => {
    const ok = idx < params.correctCount;
    const wrong = q.options.find((o) => o !== q.correctAnswer) ?? q.correctAnswer + 1;
    return {
      id: `${params.roundId}:a:${idx}`,
      roundId: params.roundId,
      moduleId: 'multiplication',
      modality: params.modality,
      level: params.level,
      questionIndex: idx,
      questionId: q.id,
      prompt: q.prompt,
      factKey: q.factKey,
      categoryKey: q.categoryKey,
      options: q.options,
      correctAnswer: q.correctAnswer,
      selectedAnswer: ok ? q.correctAnswer : wrong,
      outcome: ok ? 'correct' : 'wrong',
      withinTimeLimit: true,
      responseTimeMs: 2100,
      timeLimitMs: params.timeLimitMs,
      answeredAt: 10_000 + idx * 500,
    };
  });
}

async function seedRawV1Database(): Promise<void> {
  await closeDatabaseForTests();
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });

  await new Promise<void>((resolve, reject) => {
    const openReq = indexedDB.open(DB_NAME, 1);
    openReq.onupgradeneeded = () => {
      const db = openReq.result;
      db.createObjectStore('profile', { keyPath: 'id' });
      const rounds = db.createObjectStore('rounds', { keyPath: 'id' });
      rounds.createIndex('by_completedAt', 'completedAt');
      rounds.createIndex('by_moduleId', 'moduleId');
      const answers = db.createObjectStore('answers', { keyPath: 'id' });
      answers.createIndex('by_roundId', 'roundId');
      answers.createIndex('by_moduleId', 'moduleId');
      answers.createIndex('by_factKey', 'factKey');
      const stats = db.createObjectStore('factStats', { keyPath: 'id' });
      stats.createIndex('by_moduleId', 'moduleId');
      stats.createIndex('by_categoryKey', 'categoryKey');
      const levelHistory = db.createObjectStore('levelHistory', { keyPath: 'id' });
      levelHistory.createIndex('by_achievedAt', 'achievedAt');
    };
    openReq.onerror = () => reject(openReq.error);
    openReq.onsuccess = () => {
      const db = openReq.result;
      const tx = db.transaction(
        ['profile', 'rounds', 'factStats', 'levelHistory'],
        'readwrite',
      );
      tx.objectStore('profile').put({
        id: 'default',
        schemaVersion: 1,
        levelProgress: {
          currentLevel: 2,
          consecutiveQualifyingRounds: 1,
          level4Mastered: false,
        },
        records: {
          bestCorrect: 30,
          bestCorrectWithinTime: 30,
          bestStreak: 30,
          bestAvgResponseMs: 2400,
        },
        totals: {
          completedRounds: 1,
          totalQuestions: 30,
          totalCorrect: 30,
          totalCorrectWithinTime: 30,
        },
        unlockedAchievementIds: ['first_round', 'level_2'],
        settings: {
          soundEnabled: false,
          reducedMotion: true,
        },
        createdAt: 1000,
        updatedAt: 5000,
      });
      tx.objectStore('rounds').put({
        id: 'v1-round-1',
        moduleId: 'multiplication',
        roundNumber: 1,
        level: 2,
        timeLimitMs: 9000,
        totalQuestions: 30,
        correctCount: 30,
        wrongCount: 0,
        timeoutCount: 0,
        correctWithinTimeCount: 30,
        avgResponseMs: 2400,
        avgEffectiveResponseMs: 2400,
        maxStreak: 30,
        qualifiedForPromotion: true,
        promotedToLevel: null,
        masteredLevel4InRound: false,
        brokenRecords: [],
        newlyUnlockedAchievements: [],
        startedAt: 1000,
        completedAt: 40_000,
      });
      tx.objectStore('factStats').put({
        id: 'multiplication:7x8',
        moduleId: 'multiplication',
        factKey: '7x8',
        categoryKey: 'table_7',
        prompt: '7 × 8',
        attempts: 3,
        correctCount: 3,
        wrongCount: 0,
        timeoutCount: 0,
        recentResults: [],
        avgRecentResponseMs: 2200,
        difficultyScore: 0.1,
        lastSeenRoundNumber: 1,
        updatedAt: 5000,
      });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
  });
}

describe('Migração v1->v3, Recarregamento, Funcionamento Offline, PWA e Responsividade Mobile', () => {
  const originalOnlineDescriptor = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');
  const originalInnerWidth = window.innerWidth;
  const originalInnerHeight = window.innerHeight;

  afterEach(async () => {
    vi.restoreAllMocks();
    if (originalOnlineDescriptor) {
      Object.defineProperty(Navigator.prototype, 'onLine', originalOnlineDescriptor);
    }
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: originalInnerWidth,
    });
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      writable: true,
      value: originalInnerHeight,
    });

    localStorage.clear();
    await closeDatabaseForTests();
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  });

  it('migra banco IndexedDB v1 para v3 preservando nível conquistado, configurações, histórico legado e reforço', async () => {
    await seedRawV1Database();

    const db = await getDatabase();
    expect(db.version).toBe(DB_VERSION);
    expect(db.objectStoreNames.contains('reinforcementSessions')).toBe(true);
    expect(db.objectStoreNames.contains('coachMemory')).toBe(true);
    expect(db.transaction('rounds', 'readonly').store.indexNames.contains('by_modality')).toBe(true);

    const profile = await getProfile();
    expect(profile.settings.soundEnabled).toBe(false);
    expect(profile.settings.reducedMotion).toBe(true);
    expect(profile.levelProgress.currentLevel).toBe(2);
    expect(profile.modalityProgress.normal.levelProgress.currentLevel).toBe(2);
    expect(profile.modalityProgress.normal.levelProgress.consecutiveQualifyingRounds).toBe(1);
    expect(profile.legacyPreserved?.totals.completedRounds).toBe(1);
    expect(profile.legacyPreserved?.unlockedAchievementIds).toEqual(['first_round', 'level_2']);

    // Continua jogando no modo Normal no Nível 2 preservado: 1 rodada 30/30 promove para Nível 3
    const answers = buildAnswersForLevel({
      roundId: 'post-v1-migration',
      modality: 'normal',
      level: 2,
      timeLimitMs: 9000,
      correctCount: 30,
      seed: 88,
    });
    const saveRes = await saveCompletedRound({
      moduleId: 'multiplication',
      modality: 'normal',
      summary: calculateRoundSummary({
        id: 'post-v1-migration',
        moduleId: 'multiplication',
        modality: 'normal',
        roundNumber: 1,
        level: 2,
        timeLimitMs: 9000,
        answers,
        startedAt: 60_000,
        completedAt: 100_000,
      }),
      answers,
    });

    expect(saveRes.progression.promotedToLevel).toBe(3);
    expect(saveRes.profile.modalityProgress.normal.levelProgress.currentLevel).toBe(3);
    expect(saveRes.profile.legacyPreserved?.totals.completedRounds).toBe(1);

    // Rodada e stat legados permanecem intactos sem duplicação
    expect(await getRounds('multiplication')).toHaveLength(2);
    expect(await getRounds('multiplication', { modality: 'legacy' })).toHaveLength(1);
    expect(await getFactStats('multiplication', 'legacy')).toHaveLength(1);

    // Sessão de reforço persiste na nova store e atualiza coachMemory sem duplicar em chamadas repetidas
    const reinfPayload = {
      id: 'reinf-migrated-1',
      moduleId: 'multiplication' as const,
      modality: 'normal' as const,
      sourceRoundId: null,
      interventionLevel: 1 as const,
      strategiesUsed: ['Separe em 5 + 2'],
      targetFactKeys: ['7x8'],
      practiceTotal: 3,
      practiceCorrect: 3,
      verificationTotal: 1,
      verificationCorrect: 1,
      verifiedFactKeys: ['7x8'],
      stillNeedsAttentionFactKeys: [],
      completedAt: 120_000,
    };
    await saveReinforcementSession(reinfPayload);
    await saveReinforcementSession(reinfPayload);
    const reinfList = await getReinforcementSessions('multiplication', 'normal');
    expect(reinfList).toHaveLength(1);
    const coachMemories = await getCoachMemory('multiplication', 'normal');
    expect(coachMemories).toHaveLength(1);
    expect(coachMemories[0].interventionsCount).toBe(1);
    expect(await getRounds('multiplication')).toHaveLength(2);
  });

  it('persiste e recupera modalidade, histórico, conquistas, reforços e configurações após recarregar o aplicativo', async () => {
    await getProfile();
    await updateSettings({ soundEnabled: false });

    const hardAnswers = buildAnswersForLevel({
      roundId: 'reload-hard-1',
      modality: 'hard',
      level: 1,
      timeLimitMs: 10_000,
      correctCount: 28,
      seed: 14,
    });
    await saveCompletedRound({
      moduleId: 'multiplication',
      modality: 'hard',
      summary: calculateRoundSummary({
        id: 'reload-hard-1',
        moduleId: 'multiplication',
        modality: 'hard',
        roundNumber: 1,
        level: 1,
        timeLimitMs: 10_000,
        answers: hardAnswers,
        startedAt: 1000,
        completedAt: 40_000,
      }),
      answers: hardAnswers,
    });

    await saveReinforcementSession({
      id: 'reload-reinf-1',
      moduleId: 'multiplication',
      modality: 'hard',
      sourceRoundId: 'reload-hard-1',
      targetFactKeys: ['7x8'],
      practiceTotal: 3,
      practiceCorrect: 3,
      verificationTotal: 1,
      verificationCorrect: 1,
      verifiedFactKeys: ['7x8'],
      stillNeedsAttentionFactKeys: [],
      completedAt: 45_000,
    });
    await updateSelectedModality('hard');

    const firstMount = render(<App initialView="home" />);
    expect(await screen.findByText(/Difícil: 1 rodada concluída/i)).toBeInTheDocument();
    firstMount.unmount();

    // Simula fechamento da conexão e recarga do app mantendo IndexedDB e localStorage
    await closeDatabaseForTests();

    render(<App initialView="home" />);
    expect(await screen.findByText(/Difícil: 1 rodada concluída/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ativar sons' })).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: /Navegação principal/i });
    const perfBtn = Array.from(nav.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Desempenho',
    )!;
    fireEvent.click(perfBtn);

    expect(await screen.findByText('Últimas Rodadas (1)')).toBeInTheDocument();
    expect(screen.getByText(/Reforços concluídos: 1/i)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Mapa de Aprendizagem' })).toBeInTheDocument();
  });

  it('funciona em modo offline, reage a eventos de instalação PWA e salva dados localmente sem rede', async () => {
    Object.defineProperty(Navigator.prototype, 'onLine', {
      configurable: true,
      get: () => false,
    });

    render(<App initialView="home" />);
    expect(await screen.findByText('Modo offline')).toBeInTheDocument();

    // Dispara beforeinstallprompt e verifica fluxo de instalação PWA no app
    const promptSpy = vi.fn().mockResolvedValue(undefined);
    const installEvent = new Event('beforeinstallprompt') as Event & {
      platforms: string[];
      userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
      prompt: () => Promise<void>;
    };
    installEvent.platforms = ['android'];
    installEvent.prompt = promptSpy;
    installEvent.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'android' });

    act(() => {
      window.dispatchEvent(new Event('offline'));
      window.dispatchEvent(installEvent);
    });

    const installBtn = await screen.findByRole('button', {
      name: /Instalar Tabuada Turbo no celular/i,
    });
    fireEvent.click(installBtn);
    const confirmInstallBtn = await screen.findByRole('button', {
      name: /Instalar aplicativo agora/i,
    });
    await act(async () => {
      fireEvent.click(confirmInstallBtn);
    });
    expect(promptSpy).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText(/Solicitação confirmada! O Tabuada Turbo aparecerá na sua tela inicial/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Entendi' }));

    // Continua permitindo escolher e iniciar rodada normalmente offline
    fireEvent.click(screen.getByRole('button', { name: /Escolher Treinamento/i }));
    await screen.findByText('Escolha seu Treino');
    fireEvent.click(screen.getByRole('button', { name: /Iniciar Treinamento/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Começar agora/i }));
    expect(await screen.findByText('1 / 30')).toBeInTheDocument();
  });

  it('mantém layout responsivo sem overflow horizontal em tela móvel compacta (360x640)', async () => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 360,
    });
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      writable: true,
      value: 640,
    });
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });

    const pwaMock = {
      isStandalone: false,
      isOnline: true,
      canInstall: false,
      offlineReady: true,
      updateAvailable: false,
      triggerInstall: async () => 'unavailable' as const,
      applyUpdate: () => {},
    };

    const landingView = render(<LandingPage pwaStatus={pwaMock} onEnterApp={vi.fn()} />);
    expect(landingView.container.firstElementChild?.className).toContain('overflow-x-hidden');
    landingView.unmount();

    const appView = render(<App initialView="home" />);
    await screen.findByRole('button', { name: /Escolher Treinamento/i });
    expect(appView.container.firstElementChild?.className).toContain('overflow-x-hidden');
    const navButtons = within(
      screen.getByRole('navigation', { name: /Navegação principal/i }),
    ).getAllByRole('button');
    expect(navButtons).toHaveLength(4);
    appView.unmount();

    // Verifica responsividade da tela de Reforço Direcionado em 360px
    const sampleAnswers = buildAnswersForLevel({
      roundId: 'mob-reinf',
      modality: 'normal',
      level: 1,
      timeLimitMs: 10_000,
      correctCount: 28,
      seed: 5,
    });
    const targets = identifyReinforcementTargets({
      roundAnswers: sampleAnswers,
      factStats: [],
    });
    expect(buildFactExplanation(targets[0].factorA, targets[0].factorB).product).toBe(
      targets[0].product,
    );
    const plan = createReinforcementPlan({
      targets,
      modality: 'normal',
      sourceRoundId: 'mob-reinf',
      rng: createSeededRng(7),
    });

    const reinfView = render(
      <ReinforcementScreen
        plan={plan}
        soundEnabled={false}
        onCompleteSession={vi.fn()}
        onStartNewRound={vi.fn()}
        onExit={vi.fn()}
      />,
    );
    expect(reinfView.container.firstElementChild?.className).toContain('overflow-x-hidden');
    expect(reinfView.container.firstElementChild?.className).toContain('max-w-lg');
  });
});
