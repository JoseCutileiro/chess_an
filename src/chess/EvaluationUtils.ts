import { Chess } from 'chess.js';
import type { UciScore } from '../engine/EngineTypes';

export type Color = 'w' | 'b';

/**
 * An evaluation with an unambiguous owner.
 * `cp` is always from White's point of view (positive = White is better).
 * `mate` names the winner; `moves: 0` means the board is already checkmate.
 */
export type Evaluation = { type: 'cp'; cp: number } | { type: 'mate'; winner: Color; moves: number };

export const opposite = (color: Color): Color => (color === 'w' ? 'b' : 'w');
export const turnOf = (fen: string): Color => (fen.split(' ')[1] === 'b' ? 'b' : 'w');

/** Converts a UCI score (side to move's view) into an absolute evaluation. */
export function normalizeScore(score: UciScore, sideToMove: Color): Evaluation {
  if (score.type === 'mate') {
    // "mate 0" and negative values both mean the side to move is losing.
    return {
      type: 'mate',
      winner: score.value > 0 ? sideToMove : opposite(sideToMove),
      moves: Math.abs(score.value),
    };
  }
  // "|| 0" avoids -0.
  return { type: 'cp', cp: (sideToMove === 'w' ? score.value : -score.value) || 0 };
}

/**
 * Win probability in percent (0-100) for `color`.
 * Logistic curve published by Lichess, fitted on real games:
 *   Win% = 50 + 50 * (2 / (1 + exp(-0.00368208 * centipawns)) - 1)
 * A forced mate counts as 100 / 0.
 */
export function winPercent(evaluation: Evaluation, color: Color): number {
  if (evaluation.type === 'mate') return evaluation.winner === color ? 100 : 0;
  const cp = Math.max(-1000, Math.min(1000, evaluation.cp));
  const white = 100 / (1 + Math.exp(-0.00368208 * cp));
  return color === 'w' ? white : 100 - white;
}

/** "+0.35", "-1.20", "M4", "-M4", "1-0" / "0-1" for a mate already on the board. */
export function formatEvaluation(evaluation: Evaluation): string {
  if (evaluation.type === 'mate') {
    if (evaluation.moves === 0) return evaluation.winner === 'w' ? '1-0' : '0-1';
    return `${evaluation.winner === 'w' ? '' : '-'}M${evaluation.moves}`;
  }
  const pawns = evaluation.cp / 100;
  if (Math.abs(pawns) < 0.005) return '0.00';
  return `${pawns > 0 ? '+' : '-'}${Math.abs(pawns).toFixed(Math.abs(pawns) >= 10 ? 1 : 2)}`;
}

/** Evaluation in pawns for plotting; mates sit at the edge of the scale. */
export function evaluationToPawns(evaluation: Evaluation, limit = 10): number {
  if (evaluation.type === 'mate') return evaluation.winner === 'w' ? limit : -limit;
  return Math.max(-limit, Math.min(limit, evaluation.cp / 100));
}

/** Evaluation of a finished position, or null when the game goes on. */
export function terminalEvaluation(fen: string): Evaluation | null {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) return { type: 'mate', winner: opposite(chess.turn()), moves: 0 };
  if (chess.isStalemate() || chess.isInsufficientMaterial()) return { type: 'cp', cp: 0 };
  return null;
}
