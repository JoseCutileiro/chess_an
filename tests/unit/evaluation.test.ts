import { describe, expect, it } from 'vitest';
import { buildReport } from '../../src/analysis/GameReport';
import { gameAccuracy, moveAccuracy } from '../../src/chess/AccuracyCalculator';
import { formatEvaluation, normalizeScore, terminalEvaluation, winPercent } from '../../src/chess/EvaluationUtils';
import { classifyMove } from '../../src/chess/MoveClassifier';
import { findOpening, loadOpeningBook } from '../../src/chess/Openings';
import { parseGame, splitPgn } from '../../src/chess/PgnParser';
import type { Ply } from '../../src/chess/PositionExtractor';
import { isSacrifice } from '../../src/chess/SacrificeDetector';
import { OPERA_GAME, SCHOLARS_MATE } from '../fixtures/pgns';
import { cp, mate, position } from './helpers';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const ply = (color: 'w' | 'b', uci = 'a2a3', fenBefore = START): Ply => ({
  index: 0, moveNumber: 1, color, san: 'x', uci, fenBefore, fenAfter: '',
});

describe('evaluation perspective', () => {
  it('normalises centipawns to White', () => {
    expect(normalizeScore({ type: 'cp', value: 50 }, 'w')).toEqual(cp(50));
    expect(normalizeScore({ type: 'cp', value: 50 }, 'b')).toEqual(cp(-50));
  });
  it('names the winner of a mate', () => {
    expect(normalizeScore({ type: 'mate', value: 3 }, 'b')).toEqual(mate('b', 3));
    expect(normalizeScore({ type: 'mate', value: -3 }, 'b')).toEqual(mate('w', 3));
    expect(normalizeScore({ type: 'mate', value: 0 }, 'b')).toEqual(mate('w', 0));
  });
  it('converts to win probability symmetrically', () => {
    expect(winPercent(cp(0), 'w')).toBe(50);
    expect(winPercent(cp(100), 'w')).toBeCloseTo(59.1, 1);
    expect(winPercent(cp(100), 'w') + winPercent(cp(100), 'b')).toBeCloseTo(100);
    expect(winPercent(mate('b', 2), 'w')).toBe(0);
  });
  it('formats', () => {
    expect([cp(35), cp(-120), cp(0), cp(1234), mate('w', 4), mate('b', 4), mate('b', 0)].map(formatEvaluation)).toEqual(
      ['+0.35', '-1.20', '0.00', '+12.3', 'M4', '-M4', '0-1'],
    );
  });
  it('scores finished positions by the rules', () => {
    expect(terminalEvaluation('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')).toEqual(mate('b', 0));
    expect(terminalEvaluation('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toEqual(cp(0));
    expect(terminalEvaluation(START)).toBeNull();
  });
});

describe('classifyMove', () => {
  const classify = (color: 'w' | 'b', before: number, after: number, best = 'h2h3') =>
    classifyMove({ ply: ply(color), before: position([cp(before)], best), after: position([cp(after)]) });

  it('judges the same swing from the mover\'s side', () => {
    expect(classify('w', 0, -300)).toBe('blunder');
    expect(classify('b', 0, -300)).toBe('excellent');
    expect(classify('b', 0, 300)).toBe('blunder');
    expect(classify('w', 0, 300)).toBe('excellent');
  });
  it('grades by win probability lost', () => {
    expect([-10, -40, -80, -150, -300].map((after) => classify('w', 0, after))).toEqual([
      'excellent', 'good', 'inaccuracy', 'mistake', 'blunder',
    ]);
  });
  it('is lenient when the game is already decided', () => {
    expect(classify('w', 1500, 1000)).toBe('excellent');
    expect(classify('w', 0, -500)).toBe('blunder');
  });
  it('calls the engine move best even if the evaluation drifts', () => {
    expect(classify('w', 30, -20, 'a2a3')).toBe('best');
  });
  it('handles mates', () => {
    const run = (before: ReturnType<typeof cp>, after: ReturnType<typeof cp>, color: 'w' | 'b' = 'w') =>
      classifyMove({ ply: ply(color), before: position([before], 'h2h3'), after: position([after]) });
    expect(run(cp(0), mate('b', 3))).toBe('blunder');
    expect(run(mate('w', 3), cp(0))).toBe('blunder');
    expect(run(mate('w', 3), mate('w', 5))).toBe('excellent');
    expect(run(mate('w', 3), mate('w', 5), 'b')).toBe('excellent');
  });
  it('uses thresholds from configuration', () => {
    const input = { ply: ply('w'), before: position([cp(0)], 'h2h3'), after: position([cp(-40)]) };
    expect(classifyMove(input, { excellent: 0, good: 0, inaccuracy: 1, mistake: 2, greatGap: 10, decided: 95, brilliantMinWin: 50 })).toBe('blunder');
  });
  it('needs a second line, and no recapture, for great moves', () => {
    const input = { ply: ply('w', 'a2a3'), before: position([cp(50), cp(-200)], 'a2a3'), after: position([cp(50)]) };
    expect(classifyMove(input)).toBe('great');
    expect(classifyMove({ ...input, recaptureSquare: 'a3' })).toBe('best');
    expect(classifyMove({ ...input, before: position([cp(50)], 'a2a3') })).toBe('best');
  });
  it('only accepts book moves that are not mistakes', () => {
    const input = { ply: ply('w'), before: position([cp(30)], 'e2e4'), after: position([cp(10)]), isBook: true };
    expect(classifyMove(input)).toBe('book');
    expect(classifyMove({ ...input, after: position([mate('b', 1)]) })).toBe('blunder');
  });
});

describe('isSacrifice', () => {
  it('sees a real piece sacrifice (Morphy, 16. Qb8+)', () => {
    const { plies } = parseGame(splitPgn(OPERA_GAME)[0]!);
    const at = (san: string) => plies.find((p) => p.san === san)!;
    expect(isSacrifice(at('Qb8+').fenBefore, at('Qb8+').uci)).toBe(true);
    expect(isSacrifice(at('Qxf3').fenBefore, at('Qxf3').uci)).toBe(false);
    expect(isSacrifice(at('Bc4').fenBefore, at('Bc4').uci)).toBe(false);
  });
  it('does not count a piece that is lost anyway', () => {
    // A pawn forks two knights with nothing to capture: one falls whatever White plays.
    const fen = '4k3/8/8/1p1p4/2p5/1N1N4/7P/4K3 w - - 0 1';
    expect(isSacrifice(fen, 'h2h3')).toBe(false);
  });
  it('sees a brilliant move only when it works', () => {
    const { plies } = parseGame(splitPgn(OPERA_GAME)[0]!);
    const queenSac = plies.find((p) => p.san === 'Qb8+')!;
    const before = position([cp(300)], queenSac.uci);
    expect(classifyMove({ ply: queenSac, before, after: position([cp(300)]) })).toBe('brilliant');
    expect(classifyMove({ ply: queenSac, before, after: position([cp(-100)]) })).toBe('best');
  });
});

describe('accuracy', () => {
  it('maps losses to 0-100', () => {
    expect(moveAccuracy(0)).toBe(100);
    expect(moveAccuracy(10)).toBeCloseTo(64.6, 0);
    expect(moveAccuracy(100)).toBe(0);
  });
  it('is separate for each side', () => {
    const wins = [50, 50, 80, 80, 95];
    const { w, b } = gameAccuracy(wins, [
      { color: 'w', loss: 0 }, { color: 'b', loss: 30 }, { color: 'w', loss: 0 }, { color: 'b', loss: 15 },
    ]);
    expect(w).toBe(100);
    expect(b).toBeLessThan(50);
  });
  it('has no value for a side without moves', () => {
    expect(gameAccuracy([50, 50], [{ color: 'w', loss: 0 }])).toEqual({ w: 100, b: null });
    expect(gameAccuracy([], [])).toEqual({ w: null, b: null });
  });
});

describe('buildReport', () => {
  const game = parseGame(splitPgn(SCHOLARS_MATE)[0]!);
  const evaluations = [cp(30), cp(30), cp(20), cp(20), cp(20), cp(0), mate('w', 1), mate('w', 0)];
  const positions = evaluations.map((e, i) => position([e], i === 6 ? 'h5f7' : 'a1a1', '', i === 7));

  it('blames the right player and credits the mate', () => {
    const report = buildReport(game, positions, { bookPlies: 2 });
    expect(report.moves.map((m) => m.classification)).toEqual([
      'book', 'book', 'excellent', 'excellent', 'excellent', 'blunder', 'best',
    ]);
    expect(report.counts.b.blunder).toBe(1);
    expect(report.counts.w.blunder).toBeUndefined();
    expect(report.accuracy.w!).toBeGreaterThan(report.accuracy.b!);
    expect(report.complete).toBe(true);
  });
  it('gives a partial report after an interruption', () => {
    const partial = buildReport(game, positions.map((p, i) => (i < 4 ? p : null)), { bookPlies: 0 });
    expect(partial.complete).toBe(false);
    expect(partial.moves.map((m) => m.classification !== null)).toEqual([true, true, true, false, false, false, false]);
  });
});

it('names openings from the bundled book', async () => {
  const game = parseGame(splitPgn(OPERA_GAME)[0]!);
  const opening = findOpening(game, await loadOpeningBook());
  expect(opening.name).toMatch(/Philidor/);
  expect(opening.bookPlies).toBeGreaterThanOrEqual(6);
});
