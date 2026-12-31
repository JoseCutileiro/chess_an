export interface EngineSettings {
  depth: number;
  /** Time limit per position. The search ends at the depth or the time, whichever comes first. */
  moveTimeMs: number | null;
  multiPv: number;
  hashMb: number;
}

/** Score exactly as UCI reports it: from the side to move's point of view. */
export type UciScore = { type: 'cp'; value: number } | { type: 'mate'; value: number };

export interface UciInfo {
  depth: number;
  seldepth?: number;
  multipv: number;
  score: UciScore;
  /** Aspiration-window results are bounds, not real scores. */
  bound?: 'lower' | 'upper';
  nodes?: number;
  nps?: number;
  pv: string[];
}

export type UciMessage =
  | { type: 'uciok' }
  | { type: 'readyok' }
  | { type: 'bestmove'; move: string | null }
  | { type: 'info'; info: UciInfo }
  | { type: 'other'; text: string };

export interface EngineResult {
  /** Sorted by multipv. Scores are from the side to move's point of view. */
  lines: UciInfo[];
  bestMove: string | null;
  /** Depth the engine reported having completed, never the requested one. */
  depth: number;
  /** True when stop() cut the search short. */
  interrupted: boolean;
}

export interface AnalyseOptions {
  onInfo?: (info: UciInfo) => void;
}

export interface DownloadProgress {
  loaded: number;
  total: number;
}

export type EngineErrorCode = 'unsupported' | 'load-failed' | 'crashed' | 'timeout' | 'terminated' | 'busy';

export class EngineError extends Error {
  constructor(
    readonly code: EngineErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'EngineError';
  }
}
