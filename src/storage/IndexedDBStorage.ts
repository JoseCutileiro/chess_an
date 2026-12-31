import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { PositionAnalysis } from '../analysis/AnalysisTypes';

export interface StoredGame {
  id: string;
  pgn: string;
  white: string;
  black: string;
  result: string;
  date: string;
  openedAt: number;
}

interface Schema extends DBSchema {
  games: { key: string; value: StoredGame; indexes: { openedAt: number } };
  analyses: {
    key: string;
    value: { key: string; positions: (PositionAnalysis | null)[]; updatedAt: number };
    indexes: { updatedAt: number };
  };
}

export interface LocalStorageBackend {
  getAnalysis(key: string): Promise<(PositionAnalysis | null)[] | undefined>;
  putAnalysis(key: string, positions: (PositionAnalysis | null)[]): Promise<void>;
}

const MAX_GAMES = 50;
const MAX_ANALYSES = 100;

/**
 * Everything lives in the visitor's own browser. When IndexedDB is unavailable
 * (some private modes, full disk) the app keeps working from memory.
 */
export class IndexedDBStorage implements LocalStorageBackend {
  private db: Promise<IDBPDatabase<Schema> | null> | null = null;
  private memoryGames = new Map<string, StoredGame>();

  constructor(private readonly name = 'open-chess-review') {}

  private open(): Promise<IDBPDatabase<Schema> | null> {
    this.db ??= openDB<Schema>(this.name, 1, {
      upgrade(db) {
        db.createObjectStore('games', { keyPath: 'id' }).createIndex('openedAt', 'openedAt');
        db.createObjectStore('analyses', { keyPath: 'key' }).createIndex('updatedAt', 'updatedAt');
      },
    }).catch(() => null);
    return this.db;
  }

  private async attempt<T>(fallback: T, action: (db: IDBPDatabase<Schema>) => Promise<T>): Promise<T> {
    const db = await this.open();
    if (!db) return fallback;
    try {
      return await action(db);
    } catch (error) {
      console.warn('Local storage is unavailable:', error);
      return fallback;
    }
  }

  async saveGame(game: StoredGame): Promise<void> {
    this.memoryGames.set(game.id, game);
    await this.attempt(undefined, async (db) => {
      const tx = db.transaction('games', 'readwrite');
      await tx.store.put(game);
      let excess = (await tx.store.count()) - MAX_GAMES;
      for (let cursor = await tx.store.index('openedAt').openCursor(); cursor && excess > 0; excess--) {
        await cursor.delete();
        cursor = await cursor.continue();
      }
      await tx.done;
    });
  }

  async getGame(id: string): Promise<StoredGame | undefined> {
    return this.memoryGames.get(id) ?? this.attempt(undefined, (db) => db.get('games', id));
  }

  async listGames(): Promise<StoredGame[]> {
    const games = await this.attempt([...this.memoryGames.values()], (db) => db.getAll('games'));
    return games.sort((a, b) => b.openedAt - a.openedAt);
  }

  getAnalysis(key: string): Promise<(PositionAnalysis | null)[] | undefined> {
    return this.attempt(undefined, async (db) => (await db.get('analyses', key))?.positions);
  }

  async putAnalysis(key: string, positions: (PositionAnalysis | null)[]): Promise<void> {
    await this.attempt(undefined, async (db) => {
      const tx = db.transaction('analyses', 'readwrite');
      await tx.store.put({ key, positions, updatedAt: Date.now() });
      let excess = (await tx.store.count()) - MAX_ANALYSES;
      for (let cursor = await tx.store.index('updatedAt').openCursor(); cursor && excess > 0; excess--) {
        await cursor.delete();
        cursor = await cursor.continue();
      }
      await tx.done;
    });
  }

  /** Deletes every game and analysis from this device. */
  async clear(): Promise<void> {
    this.memoryGames.clear();
    await this.attempt(undefined, async (db) => {
      const tx = db.transaction(['games', 'analyses'], 'readwrite');
      await Promise.all([tx.objectStore('games').clear(), tx.objectStore('analyses').clear(), tx.done]);
    });
  }
}

export const storage = new IndexedDBStorage();
