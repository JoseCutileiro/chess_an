import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { analysisCacheKey, loadCachedAnalysis, saveCachedAnalysis } from '../../src/analysis/AnalysisCache';
import { AnalysisController, gamePositions } from '../../src/analysis/AnalysisController';
import { AnalysisQueue } from '../../src/analysis/AnalysisQueue';
import type { PositionAnalysis } from '../../src/analysis/AnalysisTypes';
import { parseGame, splitPgn } from '../../src/chess/PgnParser';
import { ChessEngineService } from '../../src/engine/ChessEngineService';
import type { EngineSettings } from '../../src/engine/EngineTypes';
import { IndexedDBStorage } from '../../src/storage/IndexedDBStorage';
import { ANNOTATED, SCHOLARS_MATE } from '../fixtures/pgns';
import { asWorker, cp, FakeWorker, position } from './helpers';

const settings: EngineSettings = { depth: 15, moveTimeMs: null, multiPv: 1, hashMb: 32 };
const game = parseGame(splitPgn(SCHOLARS_MATE)[0]!);

function setup(behaviour?: ConstructorParameters<typeof FakeWorker>[0]) {
  const workers: FakeWorker[] = [];
  const controller = new AnalysisController(
    new ChessEngineService(() => {
      const worker = new FakeWorker(behaviour);
      workers.push(worker);
      return asWorker(worker);
    }),
  );
  const results: (PositionAnalysis | null)[] = gamePositions(game).map(() => null);
  const run = (signal = new AbortController().signal, onPosition?: (i: number) => void) =>
    controller.analyseGame(game, {
      settings,
      signal,
      known: results,
      onProgress: () => undefined,
      onPosition: (i, a) => {
        results[i] = a;
        onPosition?.(i);
      },
    });
  const searches = () => workers.flatMap((w) => w.sent.filter((s) => s.startsWith('go'))).length;
  return { workers, controller, results, run, searches };
}

describe('AnalysisQueue', () => {
  it('runs one job at a time, urgent first', async () => {
    const queue = new AnalysisQueue();
    const log: string[] = [];
    let active = 0;
    const job = (name: string) => async () => {
      expect(++active).toBe(1);
      await new Promise((r) => setTimeout(r, 2));
      log.push(name);
      active--;
    };
    await Promise.all([
      queue.enqueue(job('a')),
      queue.enqueue(job('b')),
      queue.enqueue(job('urgent'), { priority: 1 }),
    ]);
    expect(log).toEqual(['a', 'urgent', 'b']);
  });
  it('continues after a failure and drops aborted jobs', async () => {
    const queue = new AnalysisQueue();
    const abort = new AbortController();
    const failing = queue.enqueue(() => Promise.reject(new Error('x')));
    const dropped = queue.enqueue(async () => 1, { signal: abort.signal });
    const last = queue.enqueue(async () => 2);
    abort.abort();
    await expect(failing).rejects.toThrow('x');
    await expect(dropped).rejects.toMatchObject({ name: 'AbortError' });
    expect(await last).toBe(2);
  });
});

describe('AnalysisController', () => {
  it('analyses every position once and flips scores for Black', async () => {
    const { results, run, searches, controller } = setup();
    await run();
    // 8 positions; the final checkmate needs no engine.
    expect(searches()).toBe(7);
    expect(results.map((r) => r!.lines[0]!.evaluation)).toEqual([
      cp(30), cp(-30), cp(30), cp(-30), cp(30), cp(-30), cp(30),
      { type: 'mate', winner: 'w', moves: 0 },
    ]);
    controller.shutdown();
  });

  it('keeps finished positions when stopped and resumes from there', async () => {
    const { results, run, searches, controller } = setup();
    const abort = new AbortController();
    await expect(run(abort.signal, (i) => i === 2 && abort.abort())).rejects.toMatchObject({ name: 'AbortError' });
    expect(results.filter(Boolean)).toHaveLength(3);
    const before = searches();
    await run();
    expect(results.every(Boolean)).toBe(true);
    expect(searches() - before).toBe(4);
    controller.shutdown();
  });

  it('discards a search that was cut short', async () => {
    const { results, run, controller } = setup({
      go: (w) => w.emit('info depth 3 multipv 1 score cp 900 pv e2e4'),
    });
    const abort = new AbortController();
    setTimeout(() => abort.abort(), 20);
    await expect(run(abort.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(results.every((r) => r === null)).toBe(true);
    controller.shutdown();
  });

  it('restarts once after a crash, then reports the error', async () => {
    let crashes = 0;
    const once = setup({
      go: (w) => (crashes++ === 0 ? w.crash() : w.emit('info depth 15 score cp 1 pv e2e4', 'bestmove e2e4')),
    });
    await once.run();
    expect(once.workers).toHaveLength(2);
    once.controller.shutdown();

    const always = setup({ go: (w) => w.crash() });
    await expect(always.run()).rejects.toMatchObject({ code: 'crashed' });
    expect(always.workers).toHaveLength(2);
  });
});

describe('AnalysisCache', () => {
  const positions = gamePositions(game).map((fen) => position([cp(10)], 'e2e4', fen));

  it('round-trips through IndexedDB, including partial results', async () => {
    const db = new IndexedDBStorage('round-trip');
    const partial = positions.map((p, i) => (i < 3 ? p : null));
    await saveCachedAnalysis(game, settings, partial, db);
    expect(await loadCachedAnalysis(game, settings, db)).toEqual(partial);
  });

  it('is invalidated by any setting, engine version or move change', async () => {
    const db = new IndexedDBStorage('invalidation');
    await saveCachedAnalysis(game, settings, positions, db);
    const variants: Partial<EngineSettings>[] = [{ depth: 18 }, { moveTimeMs: 500 }, { multiPv: 2 }, { hashMb: 16 }];
    for (const change of variants) {
      expect((await loadCachedAnalysis(game, { ...settings, ...change }, db)).every((p) => p === null)).toBe(true);
    }
    const other = parseGame(splitPgn(ANNOTATED)[0]!);
    const keys = [
      analysisCacheKey(game, settings),
      analysisCacheKey(other, settings),
      analysisCacheKey(game, settings, 'stockfish-20'),
    ];
    expect(new Set(keys).size).toBe(3);
  });

  it('ignores entries that do not match the board', async () => {
    const db = new IndexedDBStorage('damaged');
    await saveCachedAnalysis(game, settings, positions.map((p) => ({ ...p, fen: 'wrong' })), db);
    expect((await loadCachedAnalysis(game, settings, db)).every((p) => p === null)).toBe(true);
  });

  it('stores, lists and clears games', async () => {
    const db = new IndexedDBStorage('games');
    const stored = { id: 'a', pgn: 'x', white: 'W', black: 'B', result: '*', date: '', openedAt: 1 };
    await db.saveGame(stored);
    await db.saveGame({ ...stored, id: 'b', openedAt: 2 });
    expect((await db.listGames()).map((g) => g.id)).toEqual(['b', 'a']);
    await db.clear();
    expect(await db.listGames()).toEqual([]);
  });
});
