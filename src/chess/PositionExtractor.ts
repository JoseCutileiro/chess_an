import { Chess } from 'chess.js';
import type { Color } from './EvaluationUtils';

export interface Ply {
  /** 0-based. Position `index` is before this move, position `index + 1` after it. */
  index: number;
  moveNumber: number;
  color: Color;
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  comment?: string;
}

/** Reads every main-line position out of a loaded game. */
export function extractPlies(chess: Chess, startFen: string): { plies: Ply[]; startComment?: string } {
  const comments = new Map(chess.getComments().map(({ fen, comment }) => [fen, cleanComment(comment ?? '')]));
  const plies = chess.history({ verbose: true }).map((move, index): Ply => ({
    index,
    moveNumber: Number(move.before.split(' ')[5]) || 1,
    color: move.color,
    san: move.san,
    uci: move.lan,
    fenBefore: move.before,
    fenAfter: move.after,
    comment: comments.get(move.after) || undefined,
  }));
  return { plies, startComment: comments.get(startFen) || undefined };
}

/** Drops machine annotations such as [%clk 0:03:00] and [%eval 0.17]. */
function cleanComment(comment: string): string {
  return comment.replace(/\[%[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
}

export interface LineMove {
  uci: string;
  san: string;
  fenAfter: string;
}

/** Converts engine moves to SAN, stopping at the first one that is not legal. */
export function uciLineToMoves(fen: string, ucis: string[], limit = 12): LineMove[] {
  const chess = new Chess(fen);
  const moves: LineMove[] = [];
  for (const uci of ucis.slice(0, limit)) {
    try {
      const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      moves.push({ uci: move.lan, san: move.san, fenAfter: move.after });
    } catch {
      break;
    }
  }
  return moves;
}
