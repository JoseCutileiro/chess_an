import type { Evaluation } from '../chess/EvaluationUtils';

export interface EngineLine {
  evaluation: Evaluation;
  depth: number;
  /** Moves in UCI notation. */
  pv: string[];
}

export interface PositionAnalysis {
  fen: string;
  lines: EngineLine[];
  bestMove: string | null;
  /** Depth actually completed. */
  depth: number;
  /** Checkmate, stalemate or dead draw: decided by the rules, not by the engine. */
  terminal: boolean;
}

export type AnalysisStatus = 'idle' | 'loading-engine' | 'analysing' | 'done' | 'stopped' | 'error';

export interface AnalysisProgress {
  completed: number;
  total: number;
  /** Position being searched right now. */
  current: number | null;
  /** Depth reached so far in the current position. */
  depth: number;
  /** Null until enough positions are done for a reasonable estimate. */
  remainingMs: number | null;
}
