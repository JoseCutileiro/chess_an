import { describe, expect, it } from 'vitest';
import { ChessEngineService } from '../../src/engine/ChessEngineService';
import { parseUciLine } from '../../src/engine/UciParser';
import { asWorker, FakeWorker } from './helpers';

const FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('parseUciLine', () => {
  it('parses a full info line', () => {
    const line = 'info depth 15 seldepth 22 multipv 2 score cp -34 nodes 1000 nps 500 hashfull 2 time 9 pv e2e4 e7e5 a7a8q';
    expect(parseUciLine(line)).toEqual({
      type: 'info',
      info: { depth: 15, seldepth: 22, multipv: 2, score: { type: 'cp', value: -34 }, bound: undefined, nodes: 1000, nps: 500, pv: ['e2e4', 'e7e5', 'a7a8q'] },
    });
  });
  it('parses mates and bounds', () => {
    expect(parseUciLine('info depth 5 score mate -3 pv e2e4')).toMatchObject({ info: { score: { type: 'mate', value: -3 }, multipv: 1 } });
    expect(parseUciLine('info depth 5 score cp 20 lowerbound pv e2e4')).toMatchObject({ info: { bound: 'lower' } });
  });
  it('ignores info lines without a score', () => {
    expect(parseUciLine('info string score cp 5').type).toBe('other');
    expect(parseUciLine('info depth 20 currmove e2e4 currmovenumber 1').type).toBe('other');
  });
  it('parses bestmove', () => {
    expect(parseUciLine('bestmove e7e8q ponder a1a2')).toEqual({ type: 'bestmove', move: 'e7e8q' });
    expect(parseUciLine('bestmove (none)')).toEqual({ type: 'bestmove', move: null });
  });
});

describe('ChessEngineService', () => {
  it('performs the UCI handshake and sends the configured limits', async () => {
    const worker = new FakeWorker();
    const engine = new ChessEngineService(() => asWorker(worker));
    engine.setOptions({ depth: 18, moveTimeMs: 1000, multiPv: 2, hashMb: 32 });
    expect(engine.isReady()).toBe(false);
    await Promise.all([engine.initialize(), engine.initialize()]);
    expect(engine.isReady()).toBe(true);
    const result = await engine.analysePosition(FEN);
    expect(result).toMatchObject({ bestMove: 'e2e4', depth: 15, interrupted: false });
    expect(worker.sent).toEqual([
      'uci',
      'setoption name Hash value 32',
      'setoption name MultiPV value 2',
      'isready',
      `position fen ${FEN}`,
      'go depth 18 movetime 1000',
    ]);
    engine.terminate();
  });

  it('reports the depth reached, not the depth requested, and ignores bounds', async () => {
    const worker = new FakeWorker({
      go: (w) =>
        w.emit(
          'info depth 11 multipv 1 score cp 10 pv e2e4',
          'info depth 11 multipv 2 score cp 5 pv d2d4',
          'info depth 12 multipv 1 score cp 90 lowerbound pv e2e4',
          'bestmove e2e4',
        ),
    });
    const engine = new ChessEngineService(() => asWorker(worker));
    await engine.initialize();
    const result = await engine.analysePosition(FEN);
    expect(result.depth).toBe(11);
    expect(result.lines.map((l) => l.score.value)).toEqual([10, 5]);
    engine.terminate();
  });

  it('refuses a second simultaneous search and can be stopped', async () => {
    const engine = new ChessEngineService(() => asWorker(new FakeWorker({ go: () => undefined })));
    await engine.initialize();
    const search = engine.analysePosition(FEN);
    await expect(engine.analysePosition(FEN)).rejects.toMatchObject({ code: 'busy' });
    await engine.stop();
    expect((await search).interrupted).toBe(true);
    expect(engine.isReady()).toBe(true);
    engine.terminate();
  });

  it('reports load failures and can be started again', async () => {
    const workers = [new FakeWorker({ mute: true }), new FakeWorker()];
    let started = 0;
    const engine = new ChessEngineService(() => asWorker(workers[started++]!));
    const first = engine.initialize();
    workers[0]!.crash();
    await expect(first).rejects.toMatchObject({ code: 'load-failed' });
    expect(workers[0]!.terminated).toBe(true);
    await engine.initialize();
    expect(engine.isReady()).toBe(true);
    engine.terminate();
  });

  it('times out when the engine never starts', async () => {
    const engine = new ChessEngineService(() => asWorker(new FakeWorker({ mute: true })), { initMs: 20 });
    await expect(engine.initialize()).rejects.toMatchObject({ code: 'timeout' });
  });

  it('rejects the search on crash, silence and terminate', async () => {
    const crash = new ChessEngineService(() => asWorker(new FakeWorker({ go: (w) => w.crash() })));
    await crash.initialize();
    await expect(crash.analysePosition(FEN)).rejects.toMatchObject({ code: 'crashed' });

    const silent = new ChessEngineService(() => asWorker(new FakeWorker({ go: () => undefined })), { searchSilenceMs: 20 });
    await silent.initialize();
    await expect(silent.analysePosition(FEN)).rejects.toMatchObject({ code: 'timeout' });
    expect(silent.isReady()).toBe(false);

    const closed = new ChessEngineService(() => asWorker(new FakeWorker({ go: () => undefined })));
    await closed.initialize();
    const search = closed.analysePosition(FEN);
    closed.terminate();
    await expect(search).rejects.toMatchObject({ code: 'terminated' });
  });

  it('kills an engine that ignores stop', async () => {
    const engine = new ChessEngineService(() => asWorker(new FakeWorker({ go: () => undefined, ignoreStop: true })), { stopMs: 20 });
    await engine.initialize();
    const search = engine.analysePosition(FEN);
    const failure = expect(search).rejects.toMatchObject({ code: 'timeout' });
    await engine.stop();
    await failure;
  });
});
