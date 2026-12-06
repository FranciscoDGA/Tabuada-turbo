import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AnswerRecord,
  FactStatRecord,
  LevelHistoryEntry,
  MathModuleId,
  RoundSummary,
  UserProfile,
} from '../types';

export const DB_NAME = 'tabuada_turbo_db';
export const DB_VERSION = 1;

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
    };
  };
  levelHistory: {
    key: string;
    value: LevelHistoryEntry;
    indexes: {
      by_achievedAt: number;
    };
  };
}

let dbPromise: Promise<IDBPDatabase<TabuadaTurboDBSchema>> | null = null;

export function getDatabase(): Promise<IDBPDatabase<TabuadaTurboDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<TabuadaTurboDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('profile')) {
          db.createObjectStore('profile', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('rounds')) {
          const roundStore = db.createObjectStore('rounds', { keyPath: 'id' });
          roundStore.createIndex('by_completedAt', 'completedAt');
          roundStore.createIndex('by_moduleId', 'moduleId');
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
        }
        if (!db.objectStoreNames.contains('levelHistory')) {
          const levelStore = db.createObjectStore('levelHistory', { keyPath: 'id' });
          levelStore.createIndex('by_achievedAt', 'achievedAt');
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
