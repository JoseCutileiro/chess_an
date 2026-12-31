import type { PositionAnalysis } from '../analysis/AnalysisTypes';
import { winPercent } from './EvaluationUtils';
import type { Ply } from './PositionExtractor';
import { isSacrifice } from './SacrificeDetector';

export type MoveClass =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder';

/** All values are win-probability points (0-100) from the mover's point of view. */
export interface ClassificationThresholds {
  /** Largest loss that still counts as each class; anything above `mistake` is a blunder. */
  excellent: number;
  good: number;
  inaccuracy: number;
  mistake: number;
  /** Great: how much worse the second-best move has to be. */
  greatGap: number;
  /** Great / Brilliant: skipped if the alternative wins this easily anyway. */
  decided: number;
  /** Brilliant: the mover must still stand at least this well after the sacrifice. */
  brilliantMinWin: number;
}

export const DEFAULT_THRESHOLDS: ClassificationThresholds = {
  excellent: 2,
  good: 5,
  inaccuracy: 10,
  mistake: 20,
  greatGap: 10,
  decided: 95,
  brilliantMinWin: 50,
};

export interface ClassifyInput {
  ply: Ply;
  before: PositionAnalysis;
  after: PositionAnalysis;
  /** The position after the move is part of known opening theory. */
  isBook?: boolean;
  /** Destination square of the opponent's previous move if it was a capture. */
  recaptureSquare?: string;
}

/** Win-probability points the move gave away. Zero for the engine's own choice. */
export function moveLoss({ ply, before, after }: ClassifyInput): number {
  if (before.bestMove === ply.uci) return 0;
  const played = after.lines[0];
  const best = before.lines[0];
  if (!played || !best) return 0;
  return Math.max(0, winPercent(best.evaluation, ply.color) - winPercent(played.evaluation, ply.color));
}

export function classifyMove(
  input: ClassifyInput,
  thresholds: ClassificationThresholds = DEFAULT_THRESHOLDS,
): MoveClass {
  const { ply, before, after, isBook, recaptureSquare } = input;
  const loss = moveLoss(input);
  if (isBook && loss <= thresholds.inaccuracy) return 'book';

  const isBest = before.bestMove === ply.uci;
  const second = before.lines[1];
  const secondWin = second ? winPercent(second.evaluation, ply.color) : null;
  const bestWin = before.lines[0] ? winPercent(before.lines[0].evaluation, ply.color) : 50;
  const playedWin = after.lines[0] ? winPercent(after.lines[0].evaluation, ply.color) : 50;
  const deliversMate = after.terminal && after.lines[0]?.evaluation.type === 'mate';

  if (loss <= thresholds.excellent && !deliversMate) {
    // With one engine line the best alternative is unknown, so be stricter:
    // the position itself must not have been won already.
    const alternative = secondWin ?? bestWin;
    if (
      alternative < thresholds.decided &&
      playedWin >= thresholds.brilliantMinWin &&
      isSacrifice(ply.fenBefore, ply.uci)
    ) {
      return 'brilliant';
    }
    if (
      isBest &&
      secondWin !== null &&
      secondWin < thresholds.decided &&
      bestWin - secondWin >= thresholds.greatGap &&
      ply.uci.slice(2, 4) !== recaptureSquare
    ) {
      return 'great';
    }
  }
  if (isBest || deliversMate) return 'best';
  if (loss <= thresholds.excellent) return 'excellent';
  if (loss <= thresholds.good) return 'good';
  if (loss <= thresholds.inaccuracy) return 'inaccuracy';
  if (loss <= thresholds.mistake) return 'mistake';
  return 'blunder';
}
