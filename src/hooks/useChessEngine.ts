import { useEffect } from 'react';
import { AnalysisController } from '../analysis/AnalysisController';
import { ChessEngineService } from '../engine/ChessEngineService';

/** One engine for the whole app. Nothing is downloaded until the first search. */
const controller = new AnalysisController(new ChessEngineService());

/** Gives access to the engine and frees it when the page using it goes away. */
export function useChessEngine(): AnalysisController {
  useEffect(() => {
    const shutdown = () => controller.shutdown();
    window.addEventListener('pagehide', shutdown);
    return () => {
      window.removeEventListener('pagehide', shutdown);
      shutdown();
    };
  }, []);
  return controller;
}
