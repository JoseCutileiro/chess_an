import { normalizeScore, terminalEvaluation, turnOf } from '../chess/EvaluationUtils';
import type { ParsedGame } from '../chess/PgnParser';
import type { ChessEngineService } from '../engine/ChessEngineService';
import { EngineError, type DownloadProgress, type EngineSettings, type UciInfo } from '../engine/EngineTypes';
import { AnalysisQueue, abortError } from './AnalysisQueue';
import type { AnalysisProgress, EngineLine, PositionAnalysis } from './AnalysisTypes';

export interface AnalysePositionOptions {
  settings: EngineSettings;
  signal?: AbortSignal;
  /** Positions the user is looking at go ahead of the game queue. */
  urgent?: boolean;
  onLine?: (line: EngineLine, multipv: number) => void;
  onDownload?: (progress: DownloadProgress) => void;
}

export interface AnalyseGameOptions {
  settings: EngineSettings;
  signal: AbortSignal;
  /** Results already available, by position index. */
  known: readonly (PositionAnalysis | null)[];
  onPosition: (index: number, analysis: PositionAnalysis) => void;
  onProgress: (progress: AnalysisProgress) => void;
  onDownload?: (progress: DownloadProgress) => void;
}

/** Every main-line position: before the first move, then after each move. */
export const gamePositions = (game: ParsedGame): string[] => [
  game.startFen,
  ...game.plies.map((ply) => ply.fenAfter),
];

const toLine = (info: UciInfo, fen: string): EngineLine => ({
  evaluation: normalizeScore(info.score, turnOf(fen)),
  depth: info.depth,
  pv: info.pv,
});

export class AnalysisController {
  private readonly queue = new AnalysisQueue();

  constructor(private readonly engine: ChessEngineService) {}

  /** Loads the engine ahead of time so that download progress can be shown. */
  prepare(onDownload?: (progress: DownloadProgress) => void): Promise<void> {
    return this.engine.initialize(onDownload);
  }

  async analysePosition(fen: string, options: AnalysePositionOptions): Promise<PositionAnalysis> {
    const { settings, signal, urgent, onLine, onDownload } = options;
    const terminal = terminalEvaluation(fen);
    if (terminal) {
      return {
        fen,
        lines: [{ evaluation: terminal, depth: 0, pv: [] }],
        bestMove: null,
        depth: 0,
        terminal: true,
      };
    }

    const search = async (): Promise<PositionAnalysis> => {
      await this.engine.initialize(onDownload);
      if (signal?.aborted) throw abortError();
      this.engine.setOptions(settings);
      const onAbort = () => void this.engine.stop();
      signal?.addEventListener('abort', onAbort, { once: true });
      try {
        const result = await this.engine.analysePosition(fen, {
          onInfo: onLine && ((info) => onLine(toLine(info, fen), info.multipv)),
        });
        // A search that was cut short is weaker than the settings promise: drop it.
        if (signal?.aborted || result.interrupted) throw abortError();
        if (result.lines.length === 0) throw new EngineError('crashed', 'The chess engine returned no evaluation.');
        return {
          fen,
          lines: result.lines.map((info) => toLine(info, fen)),
          bestMove: result.bestMove,
          depth: result.depth,
          terminal: false,
        };
      } finally {
        signal?.removeEventListener('abort', onAbort);
      }
    };

    return this.queue.enqueue(
      async () => {
        try {
          return await search();
        } catch (error) {
          // One automatic restart after a crash or hang; a second failure is reported.
          const recoverable = error instanceof EngineError && (error.code === 'crashed' || error.code === 'timeout');
          if (!recoverable || signal?.aborted) throw error;
          return search();
        }
      },
      { priority: urgent ? 1 : 0, signal },
    );
  }

  /** Analyses the missing positions of a game in order. Rejects with AbortError when cancelled. */
  async analyseGame(game: ParsedGame, options: AnalyseGameOptions): Promise<void> {
    const { settings, signal, known, onPosition, onProgress, onDownload } = options;
    const positions = gamePositions(game);
    const pending = positions.map((_, index) => index).filter((index) => !known[index]);
    const total = positions.length;
    let completed = total - pending.length;
    let searched = 0;
    let searchMs = 0;

    for (const index of pending) {
      if (signal.aborted) throw abortError();
      const remainingMs = searched >= 4 ? (searchMs / searched) * (total - completed) : null;
      const report = (depth: number) => onProgress({ completed, total, current: index, depth, remainingMs });
      report(0);
      const startedAt = performance.now();
      const analysis = await this.analysePosition(positions[index]!, {
        settings,
        signal,
        onDownload,
        onLine: (line, multipv) => multipv === 1 && report(line.depth),
      });
      if (!analysis.terminal) {
        searched++;
        searchMs += performance.now() - startedAt;
      }
      completed++;
      onPosition(index, analysis);
    }
    onProgress({ completed, total, current: null, depth: 0, remainingMs: null });
  }

  /** Cancels everything and frees the engine's memory. It restarts on the next request. */
  shutdown(): void {
    this.queue.clear();
    this.engine.terminate();
  }
}
