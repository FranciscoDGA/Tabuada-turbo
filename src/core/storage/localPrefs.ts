import { isValidModality } from '../modalities';
import type {
  InterruptionDiagnosticEntry,
  InterruptionReason,
  LevelNumber,
  LevelProgressState,
  MathModuleId,
  TrainingModality,
  UserSettings,
} from '../types';
import { isValidLevelNumber, isValidModuleId } from './normalizers';

const SETTINGS_KEY = 'tabuada_turbo_settings_v1';
const LEVEL_KEY = 'tabuada_turbo_level_v1';
const SELECTED_MODALITY_KEY = 'tabuada_turbo_modality_v1';
const MODALITY_LEVELS_KEY = 'tabuada_turbo_modality_levels_v1';
const INTERRUPTION_DIAG_KEY = 'tabuada_turbo_interruption_diag_v1';
const ACTIVE_ROUND_MARKER_KEY = 'tabuada_turbo_active_round_marker_v1';
const MAX_DIAGNOSTIC_ENTRIES = 20;

const VALID_INTERRUPTION_REASONS = new Set<InterruptionReason>([
  'background_resume',
  'page_unload',
  'user_exit',
  'navigation',
]);

export interface ActiveRoundMarker {
  roundId: string;
  moduleId: MathModuleId;
  modality?: TrainingModality | null;
  level: LevelNumber;
  questionIndex: number;
  startedAt: number;
}

function getSafeStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readJson<T>(key: string): T | null {
  const storage = getSafeStorage();
  if (!storage) {
    return null;
  }
  try {
    const raw = storage.getItem(key);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  const storage = getSafeStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Falha silenciosa se o armazenamento estiver cheio ou restrito
  }
}

function removeKey(key: string): void {
  const storage = getSafeStorage();
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(key);
  } catch {
    // Sem ação
  }
}

function parseLevelProgressObject(raw: unknown): LevelProgressState | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const parsed = raw as Partial<LevelProgressState>;
  if (
    !isValidLevelNumber(parsed.currentLevel) ||
    typeof parsed.consecutiveQualifyingRounds !== 'number' ||
    !Number.isInteger(parsed.consecutiveQualifyingRounds) ||
    parsed.consecutiveQualifyingRounds < 0 ||
    typeof parsed.level4Mastered !== 'boolean'
  ) {
    return null;
  }
  return {
    currentLevel: parsed.currentLevel,
    consecutiveQualifyingRounds: parsed.consecutiveQualifyingRounds,
    level4Mastered: parsed.level4Mastered,
  };
}

export function readLocalSettings(): UserSettings | null {
  const parsed = readJson<Partial<UserSettings>>(SETTINGS_KEY);
  if (
    !parsed ||
    typeof parsed.soundEnabled !== 'boolean' ||
    typeof parsed.reducedMotion !== 'boolean'
  ) {
    return null;
  }
  return {
    soundEnabled: parsed.soundEnabled,
    reducedMotion: parsed.reducedMotion,
  };
}

export function writeLocalSettings(settings: UserSettings): void {
  writeJson(SETTINGS_KEY, settings);
}

export function readLocalLevelProgress(): LevelProgressState | null {
  return parseLevelProgressObject(readJson<unknown>(LEVEL_KEY));
}

export function writeLocalLevelProgress(progress: LevelProgressState): void {
  writeJson(LEVEL_KEY, progress);
}

export function readLocalSelectedModality(): TrainingModality | null {
  const parsed = readJson<unknown>(SELECTED_MODALITY_KEY);
  return isValidModality(parsed) ? parsed : null;
}

export function writeLocalSelectedModality(modality: TrainingModality): void {
  writeJson(SELECTED_MODALITY_KEY, modality);
}

export function readLocalModalityLevels(): Partial<
  Record<TrainingModality, LevelProgressState>
> | null {
  const parsed = readJson<unknown>(MODALITY_LEVELS_KEY);
  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }
  const obj = parsed as Record<string, unknown>;
  const result: Partial<Record<TrainingModality, LevelProgressState>> = {};
  const normal = parseLevelProgressObject(obj.normal);
  const intermediate = parseLevelProgressObject(obj.intermediate);
  const hard = parseLevelProgressObject(obj.hard);
  if (normal) result.normal = normal;
  if (intermediate) result.intermediate = intermediate;
  if (hard) result.hard = hard;
  return result;
}

export function writeLocalModalityLevels(
  levels: Record<TrainingModality, LevelProgressState>,
): void {
  writeJson(MODALITY_LEVELS_KEY, levels);
}

export function clearLocalProgress(): void {
  const resetLevel: LevelProgressState = {
    currentLevel: 1,
    consecutiveQualifyingRounds: 0,
    level4Mastered: false,
  };
  writeLocalLevelProgress(resetLevel);
  writeLocalModalityLevels({
    normal: { ...resetLevel },
    intermediate: { ...resetLevel },
    hard: { ...resetLevel },
  });
  writeLocalSelectedModality('normal');
  removeKey(ACTIVE_ROUND_MARKER_KEY);
  removeKey(INTERRUPTION_DIAG_KEY);
}

export function recordInterruptionDiagnostic(params: {
  reason: InterruptionReason;
  moduleId: MathModuleId;
  modality?: TrainingModality | null;
  level: LevelNumber;
  questionIndex: number;
  timestamp?: number;
}): InterruptionDiagnosticEntry {
  const timestamp = params.timestamp ?? Date.now();
  const entry: InterruptionDiagnosticEntry = {
    id: `int_${timestamp}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp,
    reason: params.reason,
    moduleId: params.moduleId,
    modality: isValidModality(params.modality) ? params.modality : null,
    level: params.level,
    questionIndex: params.questionIndex,
  };

  const existing = getInterruptionDiagnostics();
  const next = [entry, ...existing].slice(0, MAX_DIAGNOSTIC_ENTRIES);
  writeJson(INTERRUPTION_DIAG_KEY, next);
  return entry;
}

export function getInterruptionDiagnostics(): InterruptionDiagnosticEntry[] {
  const parsed = readJson<unknown>(INTERRUPTION_DIAG_KEY);
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed.filter((item): item is InterruptionDiagnosticEntry => {
    if (typeof item !== 'object' || item === null) {
      return false;
    }
    const obj = item as Record<string, unknown>;
    return (
      typeof obj.id === 'string' &&
      typeof obj.timestamp === 'number' &&
      Number.isFinite(obj.timestamp) &&
      typeof obj.reason === 'string' &&
      VALID_INTERRUPTION_REASONS.has(obj.reason as InterruptionReason) &&
      isValidModuleId(obj.moduleId) &&
      isValidLevelNumber(obj.level) &&
      typeof obj.questionIndex === 'number' &&
      Number.isInteger(obj.questionIndex) &&
      obj.questionIndex >= 0
    );
  });
}

export function setActiveRoundMarker(marker: ActiveRoundMarker): void {
  writeJson(ACTIVE_ROUND_MARKER_KEY, marker);
}

export function clearActiveRoundMarker(): void {
  removeKey(ACTIVE_ROUND_MARKER_KEY);
}

function parseActiveRoundMarker(raw: unknown): ActiveRoundMarker | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const parsed = raw as Record<string, unknown>;
  if (
    typeof parsed.roundId !== 'string' ||
    parsed.roundId.length === 0 ||
    !isValidModuleId(parsed.moduleId) ||
    !isValidLevelNumber(parsed.level) ||
    typeof parsed.questionIndex !== 'number' ||
    !Number.isInteger(parsed.questionIndex) ||
    parsed.questionIndex < 0 ||
    typeof parsed.startedAt !== 'number' ||
    !Number.isFinite(parsed.startedAt)
  ) {
    return null;
  }

  return {
    roundId: parsed.roundId,
    moduleId: parsed.moduleId,
    modality: isValidModality(parsed.modality) ? parsed.modality : null,
    level: parsed.level,
    questionIndex: parsed.questionIndex,
    startedAt: parsed.startedAt,
  };
}

export function peekActiveRoundMarker(): ActiveRoundMarker | null {
  const parsed = readJson<unknown>(ACTIVE_ROUND_MARKER_KEY);
  return parseActiveRoundMarker(parsed);
}

export function consumeInterruptedRoundMarker(): ActiveRoundMarker | null {
  const parsed = readJson<unknown>(ACTIVE_ROUND_MARKER_KEY);
  removeKey(ACTIVE_ROUND_MARKER_KEY);
  return parseActiveRoundMarker(parsed);
}
