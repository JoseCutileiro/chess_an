import { gameAccuracy } from '../chess/AccuracyCalculator';
import { winPercent, type Color, type Evaluation } from '../chess/EvaluationUtils';
import {
  classifyMove,
  DEFAULT_THRESHOLDS,
  moveLoss,
  type ClassificationThresholds,
  type MoveClass,
} from '../chess/MoveClassifier';
import type { OpeningInfo } from '../chess/Openings';
import type { ParsedGame } from '../chess/PgnParser';
import type { PositionAnalysis } from './AnalysisTypes';

export interface MoveReport {
  /** Evaluation after the move, once known. */
  evaluation: Evaluation | null;
  /** Null until the positions before and after the move are both analysed. */
  classification: MoveClass | null;
  loss: number | null;
}

export interface GameReport {
  moves: MoveReport[];
  accuracy: Record<Color, number | null>;
  counts: Record<Color, Partial<Record<MoveClass, number>>>;
  complete: boolean;
}

/** Pure function of the analysis so far; also gives a sensible partial report. */
export function buildReport(
  game: ParsedGame,
  positions: readonly (PositionAnalysis | null)[],
  opening: OpeningInfo,
  thresholds: ClassificationThresholds = DEFAULT_THRESHOLDS,
): GameReport {
  const counts: GameReport['counts'] = { w: {}, b: {} };
  const moves = game.plies.map((ply, index): MoveReport => {
    const before = positions[index];
    const after = positions[index + 1];
    const evaluation = after?.lines[0]?.evaluation ?? null;
    if (!before || !after) return { evaluation, classification: null, loss: null };
    const previous = game.plies[index - 1];
    const input = {
      ply,
      before,
      after,
      isBook: index < opening.bookPlies,
      recaptureSquare: previous?.san.includes('x') ? previous.uci.slice(2, 4) : undefined,
    };
    const classification = classifyMove(input, thresholds);
    counts[ply.color][classification] = (counts[ply.color][classification] ?? 0) + 1;
    return { evaluation, classification, loss: moveLoss(input) };
  });

  // Accuracy needs neighbouring positions, so use the analysed stretch from the start.
  const gap = positions.findIndex((position) => !position);
  const analysed = (gap === -1 ? positions : positions.slice(0, gap)) as PositionAnalysis[];
  const accuracy = gameAccuracy(
    analysed.map((position) => winPercent(position.lines[0]!.evaluation, 'w')),
    game.plies.slice(0, Math.max(0, analysed.length - 1)).map((ply) => ({
      color: ply.color,
      loss: moves[ply.index]!.loss ?? 0,
    })),
  );

  return { moves, accuracy, counts, complete: positions.length > 0 && gap === -1 };
}
