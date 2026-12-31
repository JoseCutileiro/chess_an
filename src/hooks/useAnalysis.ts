import { useCallback, useEffect, useRef, useState } from 'react';
import { loadCachedAnalysis, saveCachedAnalysis } from '../analysis/AnalysisCache';
import { gamePositions, type AnalysisController } from '../analysis/AnalysisController';
import type { AnalysisProgress, AnalysisStatus, EngineLine, PositionAnalysis } from '../analysis/AnalysisTypes';
import type { ParsedGame } from '../chess/PgnParser';
import { engineSupportProblem } from '../engine/ChessEngineService';
import type { DownloadProgress, EngineSettings } from '../engine/EngineTypes';

const SAVE_EVERY = 5;
const PROGRESS_INTERVAL_MS = 100;

export interface GameAnalysis {
  positions: (PositionAnalysis | null)[];
  status: AnalysisStatus;
  progress: AnalysisProgress | null;
  download: DownloadProgress | null;
  error: string | null;
  start: () => void;
  stop: () => void;
}

/** Analyses the game automatically, reusing whatever is cached for these settings. */
export function useAnalysis(controller: AnalysisController, game: ParsedGame, settings: EngineSettings): GameAnalysis {
  const [positions, setPositions] = useState<(PositionAnalysis | null)[]>(() => gamePositions(game).map(() => null));
  const [status, setStatus] = useState<AnalysisStatus>('idle');
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);
  const [download, setDownload] = useState<DownloadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useRef<AbortController | null>(null);

  const start = useCallback(() => {
    run.current?.abort();
    const abort = new AbortController();
    const { signal } = abort;
    run.current = abort;
    setError(null);
    setStatus('loading-engine');

    void (async () => {
      const results = await loadCachedAnalysis(game, settings);
      if (signal.aborted) return;
      setPositions([...results]);
      const total = results.length;
      const known = results.filter(Boolean).length;
      setProgress({ completed: known, total, current: null, depth: 0, remainingMs: null });
      if (known === total) {
        setStatus('done');
        return;
      }

      const problem = engineSupportProblem();
      if (problem) {
        setError(problem);
        setStatus('error');
        return;
      }

      let unsaved = 0;
      let lastReport = 0;
      try {
        await controller.prepare((value) => !signal.aborted && setDownload(value));
        if (signal.aborted) return;
        setStatus('analysing');
        await controller.analyseGame(game, {
          settings,
          signal,
          known: results,
          onProgress: (value) => {
            const now = performance.now();
            if (value.current !== null && now - lastReport < PROGRESS_INTERVAL_MS) return;
            lastReport = now;
            setProgress(value);
          },
          onPosition: (index, analysis) => {
            results[index] = analysis;
            setPositions([...results]);
            if (++unsaved >= SAVE_EVERY) {
              unsaved = 0;
              void saveCachedAnalysis(game, settings, [...results]);
            }
          },
        });
        setStatus('done');
      } catch (cause) {
        // Aborted runs were ended on purpose, by stop() or by leaving the page.
        if (signal.aborted) return;
        setError(cause instanceof Error ? cause.message : 'The analysis failed.');
        setStatus('error');
      } finally {
        if (unsaved > 0) void saveCachedAnalysis(game, settings, results);
      }
    })();
  }, [controller, game, settings]);

  const stop = useCallback(() => {
    run.current?.abort();
    setStatus('stopped');
  }, []);

  useEffect(() => {
    start();
    return () => run.current?.abort();
  }, [start]);

  return { positions, status, progress, download, error, start, stop };
}

/** Live analysis of one position outside the game, for exploring variations. */
export function usePositionAnalysis(
  controller: AnalysisController,
  fen: string | null,
  settings: EngineSettings,
): PositionAnalysis | null {
  const [result, setResult] = useState<PositionAnalysis | null>(null);
  const cache = useRef(new Map<string, PositionAnalysis>());

  useEffect(() => {
    if (!fen || engineSupportProblem()) return;
    const key = `${JSON.stringify(settings)}|${fen}`;
    const cached = cache.current.get(key);
    if (cached) {
      setResult(cached);
      return;
    }
    const abort = new AbortController();
    const lines: EngineLine[] = [];
    let lastUpdate = 0;
    controller
      .analysePosition(fen, {
        settings,
        signal: abort.signal,
        urgent: true,
        onLine: (line, multipv) => {
          lines[multipv - 1] = line;
          const now = performance.now();
          if (now - lastUpdate < PROGRESS_INTERVAL_MS || !lines[0]) return;
          lastUpdate = now;
          setResult({
            fen,
            lines: lines.filter(Boolean),
            bestMove: lines[0].pv[0] ?? null,
            depth: lines[0].depth,
            terminal: false,
          });
        },
      })
      .then((analysis) => {
        cache.current.set(key, analysis);
        if (!abort.signal.aborted) setResult(analysis);
      })
      // The game analysis reports engine problems; here the panel just stays empty.
      .catch(() => undefined);
    return () => abort.abort();
  }, [controller, fen, settings]);

  return result?.fen === fen ? result : null;
}
