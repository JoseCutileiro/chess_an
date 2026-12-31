import type { ParsedGame } from '../chess/PgnParser';
import { ENGINE_ID } from '../engine/engineConfig';
import type { EngineSettings } from '../engine/EngineTypes';
import { storage, type LocalStorageBackend } from '../storage/IndexedDBStorage';
import { gamePositions } from './AnalysisController';
import type { PositionAnalysis } from './AnalysisTypes';

/** Bump when the stored shape or the way results are produced changes. */
const FORMAT_VERSION = 1;

/**
 * Identifies results completely: format, engine build, every setting that affects
 * the search, and the game's moves. Tags and comments do not influence the engine,
 * so they are left out on purpose. The key is the full text, so it cannot collide.
 */
export function analysisCacheKey(game: ParsedGame, settings: EngineSettings, engineId = ENGINE_ID): string {
  return [
    `v${FORMAT_VERSION}`,
    engineId,
    `depth=${settings.depth}`,
    `time=${settings.moveTimeMs ?? 'none'}`,
    `multipv=${settings.multiPv}`,
    `hash=${settings.hashMb}`,
    game.startFen,
    game.plies.map((ply) => ply.uci).join(' '),
  ].join('|');
}

export async function loadCachedAnalysis(
  game: ParsedGame,
  settings: EngineSettings,
  backend: LocalStorageBackend = storage,
): Promise<(PositionAnalysis | null)[]> {
  const positions = gamePositions(game);
  const stored = await backend.getAnalysis(analysisCacheKey(game, settings));
  // Checked against the board as well, so a damaged entry is recomputed rather than shown.
  return positions.map((fen, index) => {
    const entry = stored?.[index];
    return entry?.fen === fen && entry.lines.length > 0 ? entry : null;
  });
}

export function saveCachedAnalysis(
  game: ParsedGame,
  settings: EngineSettings,
  positions: (PositionAnalysis | null)[],
  backend: LocalStorageBackend = storage,
): Promise<void> {
  return backend.putAnalysis(analysisCacheKey(game, settings), positions);
}
