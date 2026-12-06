export type MathModuleId =
  | 'multiplication'
  | 'addition'
  | 'subtraction'
  | 'division'
  | 'word_problems'
  | 'olympiad_challenges';

export type MathModuleStatus = 'available' | 'coming_soon';

export type TrainingModality = 'normal' | 'intermediate' | 'hard';

export interface ModalityConfig {
  id: TrainingModality;
  name: string;
  shortLabel: string;
  goal: string;
  description: string;
  accentColor: string;
}

export type LevelNumber = 1 | 2 | 3 | 4;

export type QuestionOutcome = 'correct' | 'wrong' | 'timeout';

export type FactMasteryStatus = 'mastered' | 'developing' | 'needs_reinforcement';

export type InterruptionReason =
  | 'background_resume'
  | 'page_unload'
  | 'user_exit'
  | 'navigation';

export interface InterruptionDiagnosticEntry {
  id: string;
  timestamp: number;
  reason: InterruptionReason;
  moduleId: MathModuleId;
  modality?: TrainingModality | null;
  level: LevelNumber;
  questionIndex: number;
}

export interface Rng {
  next(): number;
}

export interface Clock {
  now(): number;
}

export interface TrainingQuestion {
  id: string;
  moduleId: MathModuleId;
  prompt: string;
  factKey: string;
  categoryKey: string;
  options: [number, number, number, number];
  correctAnswer: number;
  metadata: Record<string, number | string>;
}

export interface RecentFactAttempt {
  outcome: QuestionOutcome;
  responseTimeMs: number;
  timeLimitMs: number;
  answeredAt: number;
}

export interface FactStatRecord {
  id: string;
  moduleId: MathModuleId;
  modality?: TrainingModality | null;
  factKey: string;
  categoryKey: string;
  prompt: string;
  attempts: number;
  correctCount: number;
  wrongCount: number;
  timeoutCount: number;
  totalResponseTimeMs: number;
  avgResponseMs: number;
  recentResults: RecentFactAttempt[];
  avgRecentResponseMs: number;
  lastOutcome: QuestionOutcome | null;
  lastResponseTimeMs: number | null;
  difficultyFrequency: number;
  difficultyScore: number;
  masteryStatus: FactMasteryStatus;
  lastSeenRoundNumber: number;
  updatedAt: number;
}

export interface QuestionGenerationContext {
  count: number;
  factStats: Record<string, FactStatRecord>;
  modality?: TrainingModality;
  rng?: Rng;
}

export interface MathModuleDefinition {
  id: MathModuleId;
  name: string;
  subtitle: string;
  description: string;
  status: MathModuleStatus;
  questionsPerRound: number;
  categories: readonly string[];
  formatCategoryLabel: (categoryKey: string) => string;
  generateQuestions: (context: QuestionGenerationContext) => TrainingQuestion[];
  validateAnswer: (question: TrainingQuestion, selectedAnswer: number) => boolean;
}

export interface AnswerRecord {
  id: string;
  roundId: string;
  moduleId: MathModuleId;
  modality?: TrainingModality | null;
  level: LevelNumber;
  questionIndex: number;
  questionId: string;
  prompt: string;
  factKey: string;
  categoryKey: string;
  options: [number, number, number, number];
  correctAnswer: number;
  selectedAnswer: number | null;
  outcome: QuestionOutcome;
  withinTimeLimit: boolean;
  responseTimeMs: number;
  timeLimitMs: number;
  answeredAt: number;
}

export type ActivityOrigin = 'free_training' | 'family' | 'school';

export type InterventionLevel = 1 | 2 | 3;

export interface PrerequisiteCheckSummary {
  checked: boolean;
  groupingPassed: boolean;
  additionPassed: boolean;
  repeatedAdditionPassed: boolean;
  gapDetected: boolean;
}

export interface FactCoachMemoryRecord {
  id: string;
  moduleId: MathModuleId;
  modality: TrainingModality;
  factKey: string;
  interventionsCount: number;
  level1Count: number;
  level2Count: number;
  level3Count: number;
  strategiesTried: string[];
  verificationAttempts: number;
  verificationPasses: number;
  consecutiveVerificationPasses: number;
  lastInterventionLevel: InterventionLevel | null;
  lastVerificationPassed: boolean | null;
  lastPrerequisiteCheck: PrerequisiteCheckSummary | null;
  distinctSessionDays: string[];
  updatedAt: number;
}

export interface RoundSummary {
  id: string;
  moduleId: MathModuleId;
  modality?: TrainingModality | null;
  activityOrigin?: ActivityOrigin;
  roundNumber: number;
  level: LevelNumber;
  timeLimitMs: number;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  timeoutCount: number;
  correctWithinTimeCount: number;
  accuracyPercent: number;
  avgResponseMs: number;
  avgEffectiveResponseMs: number;
  bestResponseMs: number | null;
  maxStreak: number;
  qualifiedForPromotion: boolean;
  promotedToLevel: LevelNumber | null;
  masteredLevel4InRound: boolean;
  brokenRecords: string[];
  newlyUnlockedAchievements: string[];
  startedAt: number;
  completedAt: number;
}

export interface LevelConfig {
  level: LevelNumber;
  title: string;
  shortLabel: string;
  timeLimitMs: number;
  timeLimitSeconds: number;
  minCorrect: number;
  minCorrectWithinTime: number;
  requiredConsecutiveRounds: number;
}

export interface LevelProgressState {
  currentLevel: LevelNumber;
  consecutiveQualifyingRounds: number;
  level4Mastered: boolean;
}

export interface LevelHistoryEntry {
  id: string;
  moduleId: MathModuleId;
  modality?: TrainingModality | null;
  fromLevel: LevelNumber;
  toLevel: LevelNumber;
  achievedAt: number;
  triggerRoundId: string;
}

export interface LevelBestRecord {
  roundsPlayed: number;
  bestCorrect: number;
  bestCorrectWithinTime: number;
  bestAvgResponseMs: number | null;
  bestStreak: number;
}

export interface PersonalRecords {
  bestCorrect: number;
  bestCorrectWithinTime: number;
  bestStreak: number;
  bestAvgResponseMs: number | null;
  bestByLevel: Record<LevelNumber, LevelBestRecord>;
}

export interface ModalityTotals {
  completedRounds: number;
  totalQuestions: number;
  totalCorrect: number;
  totalCorrectWithinTime: number;
}

export interface ModalityProgressData {
  levelProgress: LevelProgressState;
  records: PersonalRecords;
  totals: ModalityTotals;
  unlockedAchievementIds: string[];
}

export interface UserSettings {
  soundEnabled: boolean;
  reducedMotion: boolean;
}

export interface ReinforcementSessionRecord {
  id: string;
  moduleId: MathModuleId;
  modality: TrainingModality;
  sourceRoundId: string | null;
  interventionLevel?: InterventionLevel;
  strategiesUsed?: string[];
  prerequisiteCheck?: PrerequisiteCheckSummary | null;
  activityOrigin?: ActivityOrigin;
  targetFactKeys: string[];
  practiceTotal: number;
  practiceCorrect: number;
  verificationTotal: number;
  verificationCorrect: number;
  verifiedFactKeys: string[];
  stillNeedsAttentionFactKeys: string[];
  completedAt: number;
}

export interface UserProfile {
  id: 'default';
  schemaVersion: number;
  selectedModality: TrainingModality;
  modalityProgress: Record<TrainingModality, ModalityProgressData>;
  legacyPreserved?: ModalityProgressData;
  levelProgress: LevelProgressState;
  records: PersonalRecords;
  totals: ModalityTotals;
  unlockedAchievementIds: string[];
  settings: UserSettings;
  createdAt: number;
  updatedAt: number;
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  iconKey:
    | 'bike'
    | 'flame'
    | 'zap'
    | 'target'
    | 'crown'
    | 'calendar'
    | 'gauge'
    | 'trophy'
    | 'grid';
}

export interface AchievementStatus {
  definition: AchievementDefinition;
  unlocked: boolean;
}

export interface BicycleMissionProgress {
  progressPercent: number;
  stageIndex: number;
  stageTitle: string;
  stageDescription: string;
  nextMilestoneLabel: string;
  unlockedAchievementsCount: number;
  totalAchievementsCount: number;
}
