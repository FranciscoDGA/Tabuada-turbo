import type {
  AchievementDefinition,
  AchievementStatus,
  BicycleMissionProgress,
  FactStatRecord,
  RoundSummary,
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
    id: 'accuracy_27',
    title: 'Mira Olímpica',
    description: 'Alcance 27 ou mais acertos em uma rodada.',
    iconKey: 'target',
  },
  {
    id: 'perfect_round',
    title: 'Rodada Perfeita',
    description: 'Acerte todas as 30 perguntas da rodada.',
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
    description: 'Domine o Nível 4 vencendo o critério em 2 rodadas seguidas.',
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

export function evaluateAchievements(
  profile: UserProfile,
  rounds: readonly RoundSummary[],
  factStats: readonly FactStatRecord[],
): { allUnlockedIds: string[]; newlyUnlockedIds: string[] } {
  const alreadyUnlocked = new Set(profile.unlockedAchievementIds);
  const newlyUnlockedIds: string[] = [];

  const practicedCategories = collectPracticedCategories(factStats);
  const bestRoundStreak = Math.max(
    profile.records.bestStreak,
    ...rounds.map((r) => r.maxStreak),
    0,
  );
  const bestRoundCorrect = Math.max(
    profile.records.bestCorrect,
    ...rounds.map((r) => r.correctCount),
    0,
  );

  const checks: Record<string, boolean> = {
    first_round: profile.totals.completedRounds >= 1,
    streak_10: bestRoundStreak >= 10,
    streak_20: bestRoundStreak >= 20,
    accuracy_27: bestRoundCorrect >= 27,
    perfect_round: bestRoundCorrect >= 30,
    five_rounds: profile.totals.completedRounds >= 5,
    level_2: profile.levelProgress.currentLevel >= 2,
    level_3: profile.levelProgress.currentLevel >= 3,
    level_4: profile.levelProgress.currentLevel >= 4,
    level_4_master: profile.levelProgress.level4Mastered,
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

export function getAchievementStatuses(unlockedIds: readonly string[]): AchievementStatus[] {
  const set = new Set(unlockedIds);
  return ACHIEVEMENTS.map((definition) => ({
    definition,
    unlocked: set.has(definition.id),
  }));
}

const MISSION_STAGES = [
  {
    title: 'Largada na Trilha',
    description: 'Sua bicicleta simboliza seu grande sonho na olimpíada. Cada rodada fortalece seu raciocínio!',
    nextMilestone: 'Complete sua primeira rodada para dar as primeiras pedaladas.',
  },
  {
    title: 'Aquecimento das Rodas',
    description: 'Ótimo começo! Você já está ganhando confiança nas tabuadas do 2 ao 10.',
    nextMilestone: 'Continue treinando para alcançar 27 acertos e subir de nível.',
  },
  {
    title: 'Pedal Firme',
    description: 'Sua velocidade está crescendo! Continue buscando precisão sem perder a calma.',
    nextMilestone: 'Avance nos níveis para acelerar rumo ao desafio dos 7 segundos.',
  },
  {
    title: 'Marcha Turbo',
    description: 'Você está cada vez mais perto da velocidade olímpica!',
    nextMilestone: 'Chegue ao Nível 4 e conquiste duas rodadas seguidas com 27+ acertos.',
  },
  {
    title: 'Pronto para a Olimpíada!',
    description: 'Velocidade e precisão de campeonato! Continue treinando para manter o ritmo afiado.',
    nextMilestone: 'Bata seus próprios recordes de tempo médio e rodadas perfeitas.',
  },
] as const;

/**
 * Calcula o progresso real da Missão da Bicicleta com base em:
 * - Rodadas concluídas (até 5 rodadas = 25%)
 * - Tabuadas do 2 ao 10 praticadas (até 9 = 15%)
 * - Evolução nos níveis 1..4 e maestria nos 7s (até 60%)
 */
export function calculateBicycleMission(
  profile: UserProfile,
  factStats: readonly FactStatRecord[],
): BicycleMissionProgress {
  const roundsPart = Math.min(profile.totals.completedRounds, 5) * 5; // 0..25
  const practicedTables = collectPracticedCategories(factStats).size;
  const tablesPart = Math.round((Math.min(practicedTables, 9) / 9) * 15); // 0..15

  const levelPartMap: Record<number, number> = {
    1: 0,
    2: 15,
    3: 30,
    4: 45,
  };
  const levelPart = profile.levelProgress.level4Mastered
    ? 60
    : (levelPartMap[profile.levelProgress.currentLevel] ?? 0);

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

  return {
    progressPercent,
    stageIndex,
    stageTitle: stage.title,
    stageDescription: stage.description,
    nextMilestoneLabel: stage.nextMilestone,
    unlockedAchievementsCount: profile.unlockedAchievementIds.length,
    totalAchievementsCount: ACHIEVEMENTS.length,
  };
}
