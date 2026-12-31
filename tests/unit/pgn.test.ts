import { describe, expect, it } from 'vitest';
import { parseGame, PgnError, splitPgn, splitPgnOrThrow } from '../../src/chess/PgnParser';
import { uciLineToMoves } from '../../src/chess/PositionExtractor';
import * as pgn from '../fixtures/pgns';

const parse = (text: string) => parseGame(splitPgnOrThrow(text)[0]!);

describe('parseGame', () => {
  it('extracts moves, positions and metadata', () => {
    const game = parse(pgn.OPERA_GAME);
    expect(game.plies).toHaveLength(33);
    expect(game.headers.White).toBe('Paul Morphy');
    expect(game.result).toBe('1-0');
    expect(game.ending).toBe('checkmate');
    expect(game.plies[0]).toMatchObject({ san: 'e4', uci: 'e2e4', color: 'w', moveNumber: 1 });
    expect(game.plies[23]).toMatchObject({ san: 'Rd8', color: 'b', moveNumber: 12 });
    game.plies.slice(1).forEach((ply, i) => expect(ply.fenBefore).toBe(game.plies[i]!.fenAfter));
  });

  it('handles castling on both sides, including 0-0 notation', () => {
    const { plies } = parse(pgn.CASTLING);
    expect(plies.find((p) => p.san === 'O-O')?.uci).toBe('e1g1');
    expect(plies.at(-1)).toMatchObject({ san: 'O-O-O', uci: 'e8c8' });
  });

  it('handles en passant', () => {
    const ply = parse(pgn.EN_PASSANT).plies[4]!;
    expect(ply.uci).toBe('e5d6');
    expect(ply.fenAfter).toContain('rnbqkbnr/1pp1pppp/p2P4/8');
  });

  it('handles promotion from a custom position', () => {
    const game = parse(pgn.PROMOTION);
    expect(game.startFen).toBe('8/P6k/8/8/8/8/7K/8 w - - 0 1');
    expect(game.plies[0]).toMatchObject({ san: 'a8=Q', uci: 'a7a8q' });
  });

  it('keeps numbering when Black starts', () => {
    expect(parse(pgn.BLACK_TO_MOVE).plies.map((p) => [p.moveNumber, p.color])).toEqual([
      [7, 'b'],
      [8, 'w'],
      [8, 'b'],
    ]);
  });

  it('recognises draws', () => {
    expect(parse(pgn.STALEMATE)).toMatchObject({ ending: 'stalemate', result: '1/2-1/2' });
    expect(parse(pgn.REPETITION).ending).toBe('threefold repetition');
  });

  it('keeps comments, skips variations and clock tags', () => {
    const game = parse(pgn.ANNOTATED);
    expect(game.plies.map((p) => p.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']);
    expect(game.startComment).toBe('Opening remarks');
    expect(game.plies[0]!.comment).toMatch(/^Best by test/);
    expect(game.plies[2]!.comment).toBe('a line comment 0-1');
    expect(game.hasVariations).toBe(true);
    expect(game.result).toBe('1/2-1/2');
  });

  it('tolerates BOM, Windows newlines and escaped quotes', () => {
    const game = parse('\uFEFF[White "The \\"Rook\\""]\r\n\r\n1. e4 e5\r\n2. Nf3 1-0\r\n');
    expect(game.headers.White).toBe('The "Rook"');
    expect(game.plies).toHaveLength(3);
  });

  it.each([
    ['empty text', '   ', /Paste a PGN/],
    ['prose', 'hello world', /not a legal move|not valid PGN/],
    ['illegal move', '1. e4 e5 2. Ke3', /"Ke3" is not a legal move/],
    ['tags without moves', '[White "A"]\n\n*', /No chess moves/],
    ['unclosed comment', '1. e4 {oops', /never closed/],
    ['unclosed variation', '1. e4 e5 (1... c5 2. Nf3', /bracket missing/],
    ['null moves', '1. e4 -- 2. d4 *', /null moves/],
    ['unsupported variant', '[Variant "Chess960"]\n\n1. e4 *', /Chess960/],
    ['broken FEN', '[FEN "8/8/8/8 w - - 0 1"]\n\n1. a8=Q *', /starting position is not valid/],
    ['impossible check', '[FEN "4k3/8/8/8/8/8/4R3/4K3 w - - 0 1"]\n\n1. Kd1 *', /in check/],
  ])('rejects %s', (_, text, message) => {
    expect(() => parse(text)).toThrow(PgnError);
    expect(() => parse(text)).toThrow(message);
  });
});

describe('splitPgn', () => {
  it('splits games with tags', () => {
    const games = splitPgn([pgn.OPERA_GAME, pgn.ANNOTATED, pgn.PROMOTION, pgn.SCHOLARS_MATE].join('\n'));
    expect(games.map((g) => g.headers.White)).toEqual(['Paul Morphy', 'A', 'P', 'Teacher']);
    expect(games.map((g) => parseGame(g).plies.length)).toEqual([33, 6, 3, 7]);
  });

  it('splits games without tags at the result', () => {
    const games = splitPgn('1. e4 e5 1-0\n\n1. d4 d5 0-1');
    expect(games.map((g) => parseGame(g).plies[0]!.san)).toEqual(['e4', 'd4']);
  });

  it('does not treat a missing result as part of the next game', () => {
    expect(splitPgn('[White "A"]\n\n1. e4\n\n[White "B"]\n\n1. d4')).toHaveLength(2);
  });
});

it('converts engine lines to SAN and stops at illegal moves', () => {
  const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  expect(uciLineToMoves(fen, ['e2e4', 'e7e5', 'g1f3', 'a1a8']).map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3']);
});
