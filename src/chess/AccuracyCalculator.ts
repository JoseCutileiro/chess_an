import type { Color } from './EvaluationUtils';

/**
 * Accuracy of one move from the win-probability points it lost.
 * Published Lichess formula, including its +1 allowance for engine noise.
 */
export function moveAccuracy(loss: number): number {
  if (loss <= 0) return 100;
  const raw = 103.1668100711649 * Math.exp(-0.04354415386753951 * loss) - 3.166924740191411 + 1;
  return Math.max(0, Math.min(100, raw));
}

export interface AccuracyMove {
  color: Color;
  loss: number;
}

/**
 * Game accuracy per player: the average of
 *  - a mean weighted by how volatile the game was around each move, and
 *  - a harmonic mean, which punishes single terrible moves.
 *
 * `whiteWins[i]` is White's win percentage in position i, so it has one entry more
 * than `moves`.
 */
export function gameAccuracy(whiteWins: number[], moves: AccuracyMove[]): Record<Color, number | null> {
  const windowSize = Math.max(2, Math.min(8, Math.floor(moves.length / 10)));
  const weights = moves.map((_, index) => {
    // Early moves share the first full window.
    const end = Math.min(whiteWins.length, Math.max(index + 2, windowSize));
    return Math.max(0.5, Math.min(12, standardDeviation(whiteWins.slice(Math.max(0, end - windowSize), end))));
  });

  const forColor = (color: Color): number | null => {
    let weighted = 0;
    let weightSum = 0;
    let inverseSum = 0;
    let count = 0;
    moves.forEach((move, index) => {
      if (move.color !== color) return;
      const accuracy = moveAccuracy(move.loss);
      const weight = weights[index]!;
      weighted += accuracy * weight;
      weightSum += weight;
      inverseSum += 1 / Math.max(1, accuracy);
      count++;
    });
    return count === 0 ? null : (weighted / weightSum + count / inverseSum) / 2;
  };
  return { w: forColor('w'), b: forColor('b') };
}

function standardDeviation(values: number[]): number {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length);
}
