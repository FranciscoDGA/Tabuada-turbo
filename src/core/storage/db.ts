import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AnswerRecord,
  FactCoachMemoryRecord,
  FactStatRecord,
  LevelHistoryEntry,
  MathModuleId,
  ReinforcementSessionRecord,
  RoundSummary,
  TrainingModality,
  UserProfile,
} from '../types';

export const DB_NAME = 'tabuada_turbo_db';
export const DB_VERSION = 4;

export interface TabuadaTurboDBSchema extends DBSchema {
  profile: {
    key: 'default';
    value: UserProfile;
  };
  rounds: {
    key: string;
    value: RoundSummary;
    indexes: {
      by_completedAt: number;
      by_moduleId: MathModuleId;
      by_modality: TrainingModality;
    };
  };
  answers: {
    key: string;
    value: AnswerRecord;
    indexes: {
      by_roundId: string;
      by_moduleId: MathModuleId;
      by_factKey: string;
    };
  };
  factStats: {
    key: string;
    value: FactStatRecord;
    indexes: {
      by_moduleId: MathModuleId;
      by_categoryKey: string;
      by_modality: TrainingModality;
    };
  };
  levelHistory: {
    key: string;
    value: LevelHistoryEntry;
    indexes: {
      by_achievedAt: number;
      by_modality: TrainingModality;
    };
  };
  reinforcementSessions: {
    key: string;
    value: ReinforcementSessionRecord;
    indexes: {
      by_completedAt: number;
      by_modality: TrainingModality;
      by_sourceRoundId: string;
    };
  };
  coachMemory: {
    key: string;
    value: FactCoachMemoryRecord;
    indexes: {
      by_moduleId: MathModuleId;
      by_modality: TrainingModality;
      by_updatedAt: number;
    };
  };
}

let dbPromise: Promise<IDBPDatabase<TabuadaTurboDBSchema>> | null = null;

export function getDatabase(): Promise<IDBPDatabase<TabuadaTurboDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<TabuadaTurboDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db, _oldVersion, _newVersion, transaction) {
        if (!db.objectStoreNames.contains('profile')) {
          db.createObjectStore('profile', { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains('rounds')) {
          const roundStore = db.createObjectStore('rounds', { keyPath: 'id' });
          roundStore.createIndex('by_completedAt', 'completedAt');
          roundStore.createIndex('by_moduleId', 'moduleId');
          roundStore.createIndex('by_modality', 'modality');
        } else {
          const roundStore = transaction.objectStore('rounds');
          if (!roundStore.indexNames.contains('by_modality')) {
            roundStore.createIndex('by_modality', 'modality');
          }
        }

        if (!db.objectStoreNames.contains('answers')) {
          const answerStore = db.createObjectStore('answers', { keyPath: 'id' });
          answerStore.createIndex('by_roundId', 'roundId');
          answerStore.createIndex('by_moduleId', 'moduleId');
          answerStore.createIndex('by_factKey', 'factKey');
        }

        if (!db.objectStoreNames.contains('factStats')) {
          const statStore = db.createObjectStore('factStats', { keyPath: 'id' });
          statStore.createIndex('by_moduleId', 'moduleId');
          statStore.createIndex('by_categoryKey', 'categoryKey');
          statStore.createIndex('by_modality', 'modality');
        } else {
          const statStore = transaction.objectStore('factStats');
          if (!statStore.indexNames.contains('by_modality')) {
            statStore.createIndex('by_modality', 'modality');
          }
        }

        if (!db.objectStoreNames.contains('levelHistory')) {
          const levelStore = db.createObjectStore('levelHistory', { keyPath: 'id' });
          levelStore.createIndex('by_achievedAt', 'achievedAt');
          levelStore.createIndex('by_modality', 'modality');
        } else {
          const levelStore = transaction.objectStore('levelHistory');
          if (!levelStore.indexNames.contains('by_modality')) {
            levelStore.createIndex('by_modality', 'modality');
          }
        }

        if (!db.objectStoreNames.contains('reinforcementSessions')) {
          const reinfStore = db.createObjectStore('reinforcementSessions', {
            keyPath: 'id',
          });
          reinfStore.createIndex('by_completedAt', 'completedAt');
          reinfStore.createIndex('by_modality', 'modality');
          reinfStore.createIndex('by_sourceRoundId', 'sourceRoundId');
        }

        if (!db.objectStoreNames.contains('coachMemory')) {
          const coachStore = db.createObjectStore('coachMemory', {
            keyPath: 'id',
          });
          coachStore.createIndex('by_moduleId', 'moduleId');
          coachStore.createIndex('by_modality', 'modality');
          coachStore.createIndex('by_updatedAt', 'updatedAt');
        }
      },
      terminated() {
        dbPromise = null;
      },
    }).catch((err: unknown) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

export async function closeDatabaseForTests(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }
}
