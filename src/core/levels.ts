import type { LevelConfig, LevelNumber, LevelProgressState, RoundSummary } from './types';

export const TRAINING_LEVELS: readonly LevelConfig[] = [
  {
    level: 1,
    title: 'Aquecimento Turbo',
    shortLabel: 'Nível 1',
    timeLimitMs: 10_000,
    timeLimitSeconds: 10,
    minCorrect: 27,
    minCorrectWithinTime: 24,
    requiredConsecutiveRounds: 2,
  },
  {
    level: 2,
    title: 'Ritmo Forte',
    shortLabel: 'Nível 2',
    timeLimitMs: 9_000,
    timeLimitSeconds: 9,
    minCorrect: 27,
    minCorrectWithinTime: 24,
    requiredConsecutiveRounds: 2,
  },
  {
    level: 3,
    title: 'Velocidade Máxima',
    shortLabel: 'Nível 3',
    timeLimitMs: 8_000,
    timeLimitSeconds: 8,
    minCorrect: 27,
    minCorrectWithinTime: 24,
    requiredConsecutiveRounds: 2,
  },
  {
    level: 4,
    title: 'Desafio dos 7 Segundos',
    shortLabel: 'Nível 4',
    timeLimitMs: 7_000,
    timeLimitSeconds: 7,
    minCorrect: 27,
    minCorrectWithinTime: 24,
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
  round: Pick<RoundSummary, 'correctCount' | 'correctWithinTimeCount'>,
): boolean {
  return (
    round.correctCount >= config.minCorrect &&
    round.correctWithinTimeCount >= config.minCorrectWithinTime
  );
}

/**
 * Avalia progressão de nível após uma rodada completa:
 * exige >= 27 acertos e >= 24 dentro do limite por 2 rodadas consecutivas.
 * Nunca rebaixa o usuário de nível.
 */
export function evaluateLevelProgression(
  state: LevelProgressState,
  round: Pick<RoundSummary, 'level' | 'correctCount' | 'correctWithinTimeCount'>,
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

export function getNextGoalDescription(state: LevelProgressState): string {
  const currentConfig = getLevelConfig(state.currentLevel);
  if (state.level4Mastered) {
    return 'Você alcançou o Nível Máximo (7s)! Continue treinando para quebrar seus próprios recordes.';
  }

  const remainingRounds = Math.max(
    1,
    currentConfig.requiredConsecutiveRounds - state.consecutiveQualifyingRounds,
  );

  if (state.currentLevel < 4) {
    const nextConfig = getLevelConfig((state.currentLevel + 1) as LevelNumber);
    return remainingRounds === 1
      ? `Falta 1 rodada elegível (27+ acertos e 24+ no prazo) para avançar ao ${nextConfig.shortLabel} (${nextConfig.timeLimitSeconds}s)!`
      : `Complete 2 rodadas seguidas com 27+ acertos e 24+ no prazo para avançar ao ${nextConfig.shortLabel} (${nextConfig.timeLimitSeconds}s).`;
  }

  return remainingRounds === 1
    ? 'Falta apenas 1 rodada elegível no Nível 4 para dominar o Desafio dos 7 Segundos!'
    : 'Você chegou ao Nível Máximo (7s)! Faça 2 rodadas seguidas com 27+ acertos e 24+ no prazo para dominar o desafio.';
}
