import type {
  AchievementDefinition,
  AchievementStatus,
  BicycleMissionProgress,
  FactStatRecord,
  LevelProgressState,
  ModalityProgressData,
  RoundSummary,
  TrainingModality,
  UserProfile,
} from './types';

export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  {
    id: 'first_round',
    title: 'Primeira Pedalada',
    description: 'Complete sua primeira rodada de 30 perguntas.',
    iconKey: 'bike',
  },
  {
    id: 'streak_10',
    title: 'Combo de 10',
    description: 'Acerte 10 perguntas seguidas em uma mesma rodada.',
    iconKey: 'flame',
  },
  {
    id: 'streak_20',
    title: 'Super Combo',
    description: 'Acerte 20 perguntas seguidas sem errar.',
    iconKey: 'zap',
  },
  {
    id: 'consistent_promotion',
    title: 'Consistência 30/30',
    description: 'Conclua 2 rodadas seguidas com 30/30 no prazo e conquiste um novo nível.',
    iconKey: 'target',
  },
  {
    id: 'perfect_round',
    title: 'Rodada Perfeita',
    description: 'Acerte todas as 30 perguntas da rodada dentro do tempo.',
    iconKey: 'crown',
  },
  {
    id: 'five_rounds',
    title: 'Treino Constante',
    description: 'Conclua 5 rodadas completas de treinamento.',
    iconKey: 'calendar',
  },
  {
    id: 'level_2',
    title: 'Marcha 9 Segundos',
    description: 'Alcance o Nível 2 no cronômetro progressivo.',
    iconKey: 'gauge',
  },
  {
    id: 'level_3',
    title: 'Marcha 8 Segundos',
    description: 'Alcance o Nível 3 no cronômetro progressivo.',
    iconKey: 'gauge',
  },
  {
    id: 'level_4',
    title: 'Desafio dos 7 Segundos',
    description: 'Chegue ao Nível 4, o desafio máximo de velocidade.',
    iconKey: 'zap',
  },
  {
    id: 'level_4_master',
    title: 'Pronto para a Olimpíada',
    description: 'Domine o Nível 4 com 30/30 no prazo em 2 rodadas seguidas.',
    iconKey: 'trophy',
  },
  {
    id: 'tables_explorer',
    title: 'Todas as Tabuadas',
    description: 'Pratique multiplicações em todas as tabuadas do 2 ao 10.',
    iconKey: 'grid',
  },
] as const;

function collectPracticedCategories(factStats: readonly FactStatRecord[]): Set<string> {
  const categories = new Set<string>();
  for (const stat of factStats) {
    if (stat.attempts <= 0) {
      continue;
    }
    categories.add(stat.categoryKey);
    if (stat.moduleId === 'multiplication') {
      const parts = stat.factKey.split('x');
      for (const part of parts) {
        const num = Number(part);
        if (Number.isInteger(num) && num >= 2 && num <= 10) {
          categories.add(`table_${num}`);
        }
      }
    }
  }
  return categories;
}

export function evaluateModalityAchievements(
  progress: Pick<
    ModalityProgressData,
    'levelProgress' | 'records' | 'totals' | 'unlockedAchievementIds'
  >,
  rounds: readonly RoundSummary[],
  factStats: readonly FactStatRecord[],
): { allUnlockedIds: string[]; newlyUnlockedIds: string[] } {
  const alreadyUnlocked = new Set(progress.unlockedAchievementIds);
  const newlyUnlockedIds: string[] = [];

  const practicedCategories = collectPracticedCategories(factStats);
  const bestRoundStreak = Math.max(
    progress.records.bestStreak,
    ...rounds.map((r) => r.maxStreak),
    0,
  );
  const hasPerfectRoundOnTime = rounds.some(
    (r) =>
      r.totalQuestions >= 30 &&
      r.correctCount >= 30 &&
      r.correctWithinTimeCount >= 30 &&
      r.wrongCount === 0 &&
      r.timeoutCount === 0,
  );
  const hasConsistentPromotion =
    progress.levelProgress.currentLevel >= 2 ||
    progress.levelProgress.level4Mastered ||
    rounds.some((r) => r.promotedToLevel !== null || r.masteredLevel4InRound);

  const checks: Record<string, boolean> = {
    first_round: progress.totals.completedRounds >= 1,
    streak_10: bestRoundStreak >= 10,
    streak_20: bestRoundStreak >= 20,
    consistent_promotion: hasConsistentPromotion,
    perfect_round: hasPerfectRoundOnTime,
    five_rounds: progress.totals.completedRounds >= 5,
    level_2: progress.levelProgress.currentLevel >= 2,
    level_3: progress.levelProgress.currentLevel >= 3,
    level_4: progress.levelProgress.currentLevel >= 4,
    level_4_master: progress.levelProgress.level4Mastered,
    tables_explorer: practicedCategories.size >= 9,
  };

  for (const achievement of ACHIEVEMENTS) {
    if (checks[achievement.id] && !alreadyUnlocked.has(achievement.id)) {
      alreadyUnlocked.add(achievement.id);
      newlyUnlockedIds.push(achievement.id);
    }
  }

  return {
    allUnlockedIds: Array.from(alreadyUnlocked),
    newlyUnlockedIds,
  };
}

export function evaluateAchievements(
  profile: UserProfile,
  rounds: readonly RoundSummary[],
  factStats: readonly FactStatRecord[],
): { allUnlockedIds: string[]; newlyUnlockedIds: string[] } {
  return evaluateModalityAchievements(profile, rounds, factStats);
}

export function getAchievementStatuses(unlockedIds: readonly string[]): AchievementStatus[] {
  const set = new Set(unlockedIds);
  return ACHIEVEMENTS.map((definition) => ({
    definition,
    unlocked: set.has(definition.id),
  }));
}

export function getUpcomingAchievementForLevel(
  levelProgress: LevelProgressState,
  unlockedIds: readonly string[],
): AchievementDefinition | null {
  let targetId: string | null = null;
  if (!levelProgress.level4Mastered) {
    switch (levelProgress.currentLevel) {
      case 1:
        targetId = 'level_2';
        break;
      case 2:
        targetId = 'level_3';
        break;
      case 3:
        targetId = 'level_4';
        break;
      case 4:
        targetId = 'level_4_master';
        break;
    }
  }

  const unlockedSet = new Set(unlockedIds);
  if (targetId && !unlockedSet.has(targetId)) {
    const found = ACHIEVEMENTS.find((entry) => entry.id === targetId);
    if (found) {
      return found;
    }
  }

  return ACHIEVEMENTS.find((entry) => !unlockedSet.has(entry.id)) ?? null;
}

const MISSION_STAGES = [
  {
    title: 'Largada na Trilha',
    description:
      'Sua bicicleta simboliza seu grande sonho na olimpíada. Cada rodada fortalece seu raciocínio!',
    nextMilestone: 'Complete sua primeira rodada para dar as primeiras pedaladas.',
  },
  {
    title: 'Aquecimento das Rodas',
    description: 'Ótimo começo! Você já está ganhando confiança nas tabuadas do 2 ao 10.',
    nextMilestone: 'Continue treinando para alcançar 30/30 acertos no prazo e subir de nível.',
  },
  {
    title: 'Pedal Firme',
    description: 'Sua velocidade está crescendo! Continue buscando precisão sem perder a calma.',
    nextMilestone: 'Avance nos níveis com 30/30 no prazo rumo ao desafio dos 7 segundos.',
  },
  {
    title: 'Marcha Turbo',
    description: 'Você está cada vez mais perto da velocidade olímpica!',
    nextMilestone:
      'Chegue ao Nível 4 e conquiste duas rodadas seguidas com 30/30 acertos no prazo.',
  },
  {
    title: 'Pronto para a Olimpíada!',
    description:
      'Velocidade e precisão de campeonato! Continue treinando para manter o ritmo afiado.',
    nextMilestone: 'Bata seus próprios recordes de tempo médio e sequências perfeitas.',
  },
] as const;

/**
 * Calcula o progresso real da Missão da Bicicleta por modalidade com base em:
 * - Rodadas concluídas (até 5 rodadas = 25%)
 * - Tabuadas do 2 ao 10 praticadas (até 9 = 15%)
 * - Evolução nos níveis 1..4 e maestria nos 7s (até 60%)
 */
export function calculateBicycleMissionForProgress(
  progress: Pick<
    ModalityProgressData,
    'levelProgress' | 'totals' | 'unlockedAchievementIds'
  >,
  factStats: readonly FactStatRecord[],
): BicycleMissionProgress {
  const roundsPart = Math.min(progress.totals.completedRounds, 5) * 5;
  const practicedTables = collectPracticedCategories(factStats).size;
  const tablesPart = Math.round((Math.min(practicedTables, 9) / 9) * 15);

  const levelPartMap: Record<number, number> = {
    1: 0,
    2: 15,
    3: 30,
    4: 45,
  };
  const levelPart = progress.levelProgress.level4Mastered
    ? 60
    : (levelPartMap[progress.levelProgress.currentLevel] ?? 0);

  const progressPercent = Math.min(100, roundsPart + tablesPart + levelPart);

  let stageIndex = 0;
  if (progressPercent >= 90) {
    stageIndex = 4;
  } else if (progressPercent >= 65) {
    stageIndex = 3;
  } else if (progressPercent >= 40) {
    stageIndex = 2;
  } else if (progressPercent >= 15) {
    stageIndex = 1;
  }

  const stage = MISSION_STAGES[stageIndex];
  const unlockedKnownCount = ACHIEVEMENTS.filter((entry) =>
    progress.unlockedAchievementIds.includes(entry.id),
  ).length;

  return {
    progressPercent,
    stageIndex,
    stageTitle: stage.title,
    stageDescription: stage.description,
    nextMilestoneLabel: stage.nextMilestone,
    unlockedAchievementsCount: unlockedKnownCount,
    totalAchievementsCount: ACHIEVEMENTS.length,
  };
}

export function calculateBicycleMission(
  profile: UserProfile,
  factStats: readonly FactStatRecord[],
  modality?: TrainingModality,
): BicycleMissionProgress {
  const targetModality = modality ?? profile.selectedModality;
  const modalityData = profile.modalityProgress[targetModality];
  const filteredStats = modalityData
    ? factStats.filter((stat) => stat.modality === targetModality)
    : factStats;
  return calculateBicycleMissionForProgress(modalityData ?? profile, filteredStats);
}
