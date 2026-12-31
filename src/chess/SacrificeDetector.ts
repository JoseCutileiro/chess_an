import { Chess, type Move, type Square } from 'chess.js';

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 } as const;

/** Material the side to move wins by starting captures on `square` (static exchange, legal moves only). */
function exchangeGain(chess: Chess, square: Square): number {
  const captures = chess
    .moves({ verbose: true })
    .filter((move) => move.to === square && move.captured)
    .sort((a, b) => VALUE[a.piece] - VALUE[b.piece]);
  const cheapest = captures[0];
  if (!cheapest) return 0;
  chess.move(cheapest);
  const gain = gained(cheapest) - exchangeGain(chess, square);
  chess.undo();
  return Math.max(0, gain);
}

const gained = (move: Move): number =>
  (move.captured ? VALUE[move.captured] : 0) + (move.promotion ? VALUE[move.promotion] - 1 : 0);

/** Material balance of a move after the opponent's best single exchange in reply. */
function materialOutcome(chess: Chess, move: Move): number {
  chess.move(move);
  const targets = new Set(
    chess
      .moves({ verbose: true })
      .filter((reply) => reply.captured)
      .map((reply) => reply.to),
  );
  let worst = 0;
  for (const square of targets) worst = Math.max(worst, exchangeGain(chess, square));
  chess.undo();
  return gained(move) - worst;
}

const cache = new Map<string, boolean>();

/**
 * True when a move gives up at least two pawns' worth of material although
 * another legal move would have kept it. A piece that was lost anyway, or an
 * even trade, is not a sacrifice.
 */
export function isSacrifice(fen: string, uci: string): boolean {
  const key = `${fen}|${uci}`;
  const known = cache.get(key);
  if (known !== undefined) return known;

  const chess = new Chess(fen);
  const moves = chess.moves({ verbose: true });
  const played = moves.find((move) => move.lan === uci);
  let result = false;
  if (played) {
    const outcome = materialOutcome(chess, played);
    result = outcome <= -2 && moves.some((move) => materialOutcome(chess, move) >= outcome + 2);
  }
  if (cache.size > 2000) cache.clear();
  cache.set(key, result);
  return result;
}
