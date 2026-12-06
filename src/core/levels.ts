import type { LevelConfig, LevelNumber, LevelProgressState, RoundSummary } from './types';

export const TRAINING_LEVELS: readonly LevelConfig[] = [
  {
    level: 1,
    title: 'Aquecimento Turbo',
    shortLabel: 'Nível 1',
    timeLimitMs: 10_000,
    timeLimitSeconds: 10,
    minCorrect: 30,
    minCorrectWithinTime: 30,
    requiredConsecutiveRounds: 2,
  },
  {
    level: 2,
    title: 'Ritmo Forte',
    shortLabel: 'Nível 2',
    timeLimitMs: 9_000,
    timeLimitSeconds: 9,
    minCorrect: 30,
    minCorrectWithinTime: 30,
    requiredConsecutiveRounds: 2,
  },
  {
    level: 3,
    title: 'Velocidade Máxima',
    shortLabel: 'Nível 3',
    timeLimitMs: 8_000,
    timeLimitSeconds: 8,
    minCorrect: 30,
    minCorrectWithinTime: 30,
    requiredConsecutiveRounds: 2,
  },
  {
    level: 4,
    title: 'Desafio dos 7 Segundos',
    shortLabel: 'Nível 4',
    timeLimitMs: 7_000,
    timeLimitSeconds: 7,
    minCorrect: 30,
    minCorrectWithinTime: 30,
    requiredConsecutiveRounds: 2,
  },
] as const;

export function getLevelConfig(level: LevelNumber): LevelConfig {
  const found = TRAINING_LEVELS.find((entry) => entry.level === level);
  if (!found) {
    return TRAINING_LEVELS[0];
  }
  return found;
}

export interface ProgressionEvaluationResult {
  qualified: boolean;
  promotedToLevel: LevelNumber | null;
  masteredLevel4Now: boolean;
  nextState: LevelProgressState;
}

export function doesRoundQualify(
  config: LevelConfig,
  round: Pick<RoundSummary, 'correctCount' | 'correctWithinTimeCount'> &
    Partial<Pick<RoundSummary, 'totalQuestions' | 'wrongCount' | 'timeoutCount'>>,
): boolean {
  const total = round.totalQuestions ?? config.minCorrect;
  const wrong = round.wrongCount ?? Math.max(0, total - round.correctCount);
  const timeout =
    round.timeoutCount ?? Math.max(0, total - round.correctCount - wrong);

  return (
    total >= config.minCorrect &&
    round.correctCount === config.minCorrect &&
    round.correctWithinTimeCount === config.minCorrectWithinTime &&
    wrong === 0 &&
    timeout === 0
  );
}

/**
 * Avalia progressão de nível após uma rodada completa:
 * exige 30/30 acertos dentro do tempo (0 erros e 0 timeouts) por 2 rodadas consecutivas.
 * Nunca rebaixa o usuário de nível.
 */
export function evaluateLevelProgression(
  state: LevelProgressState,
  round: Pick<RoundSummary, 'level' | 'correctCount' | 'correctWithinTimeCount'> &
    Partial<Pick<RoundSummary, 'totalQuestions' | 'wrongCount' | 'timeoutCount'>>,
): ProgressionEvaluationResult {
  const config = getLevelConfig(state.currentLevel);

  if (round.level !== state.currentLevel) {
    return {
      qualified: false,
      promotedToLevel: null,
      masteredLevel4Now: false,
      nextState: { ...state },
    };
  }

  const qualified = doesRoundQualify(config, round);

  if (!qualified) {
    return {
      qualified: false,
      promotedToLevel: null,
      masteredLevel4Now: false,
      nextState: {
        ...state,
        consecutiveQualifyingRounds: 0,
      },
    };
  }

  const nextConsecutive = state.consecutiveQualifyingRounds + 1;

  if (nextConsecutive < config.requiredConsecutiveRounds) {
    return {
      qualified: true,
      promotedToLevel: null,
      masteredLevel4Now: false,
      nextState: {
        ...state,
        consecutiveQualifyingRounds: nextConsecutive,
      },
    };
  }

  if (state.currentLevel < 4) {
    const nextLevel = (state.currentLevel + 1) as LevelNumber;
    return {
      qualified: true,
      promotedToLevel: nextLevel,
      masteredLevel4Now: false,
      nextState: {
        currentLevel: nextLevel,
        consecutiveQualifyingRounds: 0,
        level4Mastered: state.level4Mastered,
      },
    };
  }

  const masteredLevel4Now = !state.level4Mastered;
  return {
    qualified: true,
    promotedToLevel: null,
    masteredLevel4Now,
    nextState: {
      currentLevel: 4,
      consecutiveQualifyingRounds: 0,
      level4Mastered: true,
    },
  };
}

export function getNextLevelTargetLabel(state: LevelProgressState): string {
  if (state.level4Mastered) {
    return 'Nível Máximo (7s) — Superar seus próprios recordes';
  }
  if (state.currentLevel < 4) {
    const nextConfig = getLevelConfig((state.currentLevel + 1) as LevelNumber);
    return `${nextConfig.shortLabel} (${nextConfig.timeLimitSeconds}s) — ${nextConfig.title}`;
  }
  return 'Maestria no Nível 4 (7s) — Desafio dos 7 Segundos';
}

export function getApprovalMissingRequirement(
  summary: Pick<
    RoundSummary,
    | 'totalQuestions'
    | 'correctCount'
    | 'wrongCount'
    | 'timeoutCount'
    | 'correctWithinTimeCount'
    | 'qualifiedForPromotion'
  >,
): string | null {
  const isPerfectOnTime =
    summary.qualifiedForPromotion ||
    (summary.totalQuestions >= 30 &&
      summary.correctCount === 30 &&
      summary.correctWithinTimeCount === 30 &&
      summary.wrongCount === 0 &&
      summary.timeoutCount === 0);

  if (isPerfectOnTime) {
    return null;
  }

  if (summary.correctCount === 29 && summary.wrongCount === 1 && summary.timeoutCount === 0) {
    return 'Você acertou 29 de 30! Foi muito bem. Falta apenas uma questão para conquistar o próximo nível. Vamos tentar novamente?';
  }

  if (summary.correctCount === 29 && summary.timeoutCount === 1 && summary.wrongCount === 0) {
    return 'Você acertou 29 de 30! Foi muito bem. Faltou responder apenas 1 questão dentro do tempo para cumprir a meta 30/30. Vamos tentar novamente?';
  }

  const outOfTimeCorrect = Math.max(0, summary.correctCount - summary.correctWithinTimeCount);
  const parts: string[] = [];

  if (summary.wrongCount > 0) {
    parts.push(
      summary.wrongCount === 1
        ? '1 erro de cálculo'
        : `${summary.wrongCount} erros de cálculo`,
    );
  }
  if (summary.timeoutCount > 0) {
    parts.push(
      summary.timeoutCount === 1
        ? '1 questão com tempo esgotado'
        : `${summary.timeoutCount} questões com tempo esgotado`,
    );
  }
  if (outOfTimeCorrect > 0) {
    parts.push(
      outOfTimeCorrect === 1
        ? '1 acerto fora do tempo'
        : `${outOfTimeCorrect} acertos fora do tempo`,
    );
  }

  const detail = parts.length > 0 ? `Houve ${parts.join(' e ')}.` : '';
  return `Você acertou ${summary.correctCount} de ${summary.totalQuestions}! ${detail} Para conquistar o nível são necessários 30 acertos, todos dentro do tempo. Vamos tentar novamente?`.trim();
}

export function getNextGoalDescription(state: LevelProgressState): string {
  const currentConfig = getLevelConfig(state.currentLevel);
  if (state.level4Mastered) {
    return 'Você alcançou o Nível Máximo (7s)! Continue treinando para manter 30/30 no prazo e superar seus recordes.';
  }

  const remainingRounds = Math.max(
    1,
    currentConfig.requiredConsecutiveRounds - state.consecutiveQualifyingRounds,
  );

  if (state.currentLevel < 4) {
    const nextConfig = getLevelConfig((state.currentLevel + 1) as LevelNumber);
    return remainingRounds === 1
      ? `Falta 1 rodada elegível (30/30 acertos no prazo) para avançar ao ${nextConfig.shortLabel} (${nextConfig.timeLimitSeconds}s)!`
      : `Complete 2 rodadas seguidas com 30/30 acertos no prazo para avançar ao ${nextConfig.shortLabel} (${nextConfig.timeLimitSeconds}s).`;
  }

  return remainingRounds === 1
    ? 'Falta apenas 1 rodada elegível (30/30 no prazo) no Nível 4 para dominar o Desafio dos 7 Segundos!'
    : 'Você chegou ao Nível Máximo (7s)! Faça 2 rodadas seguidas com 30/30 acertos no prazo para dominar o desafio.';
}
