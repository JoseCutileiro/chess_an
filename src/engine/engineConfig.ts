import type { EngineSettings } from './EngineTypes';

export const ENGINE_VERSION = '19.0.2';
export const ENGINE_NAME = 'Stockfish 19 Lite';
/** Part of every cache key: results from another engine build are never reused. */
export const ENGINE_ID = `stockfish-${ENGINE_VERSION}-lite-single`;

/** Versioned folder filled by scripts/sync-engine.mjs. Relative to the page. */
export const ENGINE_FOLDER = `${import.meta.env.BASE_URL}engine/stockfish-${ENGINE_VERSION}`;
/** Stockfish.js reads the .wasm location from the worker URL's hash, relative to the worker. */
export const ENGINE_WORKER_URL = `${ENGINE_FOLDER}/engine-worker.js#stockfish-19-lite-single.wasm`;
export const ENGINE_SOURCE_URL = `https://github.com/nmrugg/stockfish.js/tree/v${ENGINE_VERSION}`;

export const DEPTH_OPTIONS = [10, 12, 15, 18, 20, 22, 25] as const;
export const MULTIPV_OPTIONS = [1, 2, 3] as const;
export const MOVE_TIME_OPTIONS: readonly (number | null)[] = [null, 500, 1000, 3000, 5000, 10000];

export const DESKTOP_DEFAULTS: EngineSettings = { depth: 15, moveTimeMs: null, multiPv: 2, hashMb: 32 };
export const MOBILE_DEFAULTS: EngineSettings = { depth: 12, moveTimeMs: null, multiPv: 2, hashMb: 16 };
