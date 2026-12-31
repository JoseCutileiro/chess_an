import {
  EngineError,
  type AnalyseOptions,
  type DownloadProgress,
  type EngineResult,
  type EngineSettings,
  type UciInfo,
} from './EngineTypes';
import { DESKTOP_DEFAULTS, ENGINE_WORKER_URL } from './engineConfig';
import { parseUciLine } from './UciParser';

export type WorkerFactory = () => Worker;

export interface EngineTimeouts {
  /** Longest silence tolerated while downloading and starting the engine. */
  initMs: number;
  /** Longest silence tolerated during a search. */
  searchSilenceMs: number;
  /** How long the engine gets to answer "stop" before it is killed. */
  stopMs: number;
}

const DEFAULT_TIMEOUTS: EngineTimeouts = { initMs: 45_000, searchSilenceMs: 180_000, stopMs: 5_000 };

interface Search {
  lines: Map<number, UciInfo>;
  bounds: Map<number, UciInfo>;
  interrupted: boolean;
  onInfo?: (info: UciInfo) => void;
  resolve: (result: EngineResult) => void;
  reject: (error: EngineError) => void;
  done: Promise<EngineResult>;
}

// Smallest module using a SIMD instruction; the Stockfish build requires SIMD.
const SIMD_PROBE = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11,
]);

export function engineSupportProblem(): string | null {
  if (typeof Worker === 'undefined') return 'This browser does not support Web Workers.';
  if (typeof WebAssembly === 'undefined') return 'This browser does not support WebAssembly.';
  if (!WebAssembly.validate(SIMD_PROBE)) {
    return 'This browser does not support WebAssembly SIMD, which Stockfish needs. Please update it.';
  }
  return null;
}

/**
 * Talks UCI to one Stockfish instance. The Stockfish script is itself a Web Worker
 * script; engine-worker.js only adds error reporting. All computation happens there.
 *
 * One search at a time: callers must serialise through AnalysisQueue.
 */
export class ChessEngineService {
  private worker: Worker | null = null;
  private ready = false;
  private initializing: Promise<void> | null = null;
  private failInit: ((error: EngineError) => void) | null = null;
  private handshake: ((type: 'uciok' | 'readyok') => void) | null = null;
  private search: Search | null = null;
  private watchdog: ReturnType<typeof setTimeout> | undefined;
  private settings: EngineSettings = DESKTOP_DEFAULTS;
  private applied: { multiPv?: number; hashMb?: number } = {};
  private progressListeners = new Set<(progress: DownloadProgress) => void>();
  private readonly timeouts: EngineTimeouts;

  constructor(
    private readonly createWorker: WorkerFactory = () => new Worker(ENGINE_WORKER_URL),
    timeouts: Partial<EngineTimeouts> = {},
  ) {
    this.timeouts = { ...DEFAULT_TIMEOUTS, ...timeouts };
  }

  isReady(): boolean {
    return this.ready;
  }

  /** Loads the engine. Safe to call repeatedly; also restarts it after a failure. */
  async initialize(onProgress?: (progress: DownloadProgress) => void): Promise<void> {
    if (this.ready) return;
    if (onProgress) this.progressListeners.add(onProgress);
    this.initializing ??= this.start().finally(() => {
      this.initializing = null;
    });
    try {
      await this.initializing;
    } finally {
      if (onProgress) this.progressListeners.delete(onProgress);
    }
  }

  private start(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const fail = (error: EngineError) => {
        this.dispose();
        reject(error);
      };
      this.failInit = fail;
      const armTimeout = () =>
        this.arm(this.timeouts.initMs, () =>
          fail(new EngineError('timeout', 'The chess engine took too long to start.')),
        );

      let worker: Worker;
      try {
        worker = this.createWorker();
      } catch {
        fail(new EngineError('load-failed', 'The chess engine worker could not be started.'));
        return;
      }
      this.worker = worker;
      armTimeout();

      worker.onmessage = (event: MessageEvent<unknown>) => {
        if (this.worker === worker && typeof event.data === 'string') this.handleLine(event.data);
      };
      worker.onerror = (event) => {
        event.preventDefault?.();
        if (this.worker === worker) this.handleWorkerError(event.message);
      };

      // Stockfish.js reports its .wasm download over this port.
      const channel = new MessageChannel();
      channel.port1.onmessage = ({ data }: MessageEvent<DownloadProgress>) => {
        if (this.worker !== worker || this.ready) return;
        armTimeout();
        for (const listener of this.progressListeners) listener({ loaded: data.loaded, total: data.total });
        if (data.loaded >= data.total) channel.port1.close();
      };
      worker.postMessage({ progressPort: channel.port2 }, [channel.port2]);

      this.handshake = (type) => {
        if (type === 'uciok') {
          this.applyOptions();
          this.send('isready');
          return;
        }
        this.handshake = null;
        this.failInit = null;
        this.disarm();
        this.ready = true;
        resolve();
      };
      this.send('uci');
    });
  }

  /** Takes effect from the next search on. */
  setOptions(options: Partial<EngineSettings>): void {
    this.settings = { ...this.settings, ...options };
  }

  /** Clears the engine's memory of the previous game. */
  newGame(): void {
    if (this.ready && !this.search) this.send('ucinewgame');
  }

  analysePosition(fen: string, options: AnalyseOptions = {}): Promise<EngineResult> {
    if (!this.ready) return Promise.reject(new EngineError('terminated', 'The chess engine is not running.'));
    if (this.search) return Promise.reject(new EngineError('busy', 'The chess engine is already searching.'));

    let resolve!: Search['resolve'];
    let reject!: Search['reject'];
    const done = new Promise<EngineResult>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    this.search = {
      lines: new Map(),
      bounds: new Map(),
      interrupted: false,
      onInfo: options.onInfo,
      resolve,
      reject,
      done,
    };

    const { depth, moveTimeMs } = this.settings;
    this.applyOptions();
    this.send(`position fen ${fen}`);
    this.send(`go depth ${depth}${moveTimeMs ? ` movetime ${moveTimeMs}` : ''}`);
    this.armSearchWatchdog();
    return done;
  }

  /** Ends the running search; its promise resolves with whatever was found so far. */
  async stop(): Promise<void> {
    const search = this.search;
    if (!search) return;
    if (!search.interrupted) {
      search.interrupted = true;
      this.send('stop');
      this.arm(this.timeouts.stopMs, () =>
        this.failSearch(new EngineError('timeout', 'The chess engine did not respond to stop.')),
      );
    }
    await search.done.catch(() => undefined);
  }

  terminate(): void {
    const error = new EngineError('terminated', 'The chess engine was shut down.');
    if (this.worker) this.send('quit');
    if (this.failInit) this.failInit(error);
    else this.failSearch(error);
  }

  private send(command: string): void {
    this.worker?.postMessage(command);
  }

  private applyOptions(): void {
    const { multiPv, hashMb } = this.settings;
    if (this.applied.hashMb !== hashMb) this.send(`setoption name Hash value ${hashMb}`);
    if (this.applied.multiPv !== multiPv) this.send(`setoption name MultiPV value ${multiPv}`);
    this.applied = { multiPv, hashMb };
  }

  private handleLine(line: string): void {
    const message = parseUciLine(line);
    if (message.type === 'uciok' || message.type === 'readyok') {
      this.handshake?.(message.type);
      return;
    }
    const search = this.search;
    if (!search) return;

    if (message.type === 'bestmove') {
      this.search = null;
      this.disarm();
      // A bound is only used when the search ended before producing any exact score.
      const source = search.lines.size > 0 ? search.lines : search.bounds;
      const lines = [...source.values()].sort((a, b) => a.multipv - b.multipv);
      search.resolve({
        lines,
        bestMove: message.move,
        depth: lines[0]?.depth ?? 0,
        interrupted: search.interrupted,
      });
      return;
    }

    if (!search.interrupted) this.armSearchWatchdog();
    if (message.type !== 'info') return;
    const { info } = message;
    if (info.bound) {
      search.bounds.set(info.multipv, info);
      return;
    }
    search.lines.set(info.multipv, info);
    search.onInfo?.(info);
  }

  private handleWorkerError(detail: string | undefined): void {
    const suffix = detail ? ` (${detail})` : '';
    if (this.failInit) {
      this.failInit(new EngineError('load-failed', `The chess engine could not be loaded${suffix}.`));
    } else {
      this.failSearch(new EngineError('crashed', `The chess engine stopped unexpectedly${suffix}.`));
    }
  }

  private armSearchWatchdog(): void {
    this.arm(this.timeouts.searchSilenceMs, () =>
      this.failSearch(new EngineError('timeout', 'The chess engine stopped responding.')),
    );
  }

  private arm(ms: number, onTimeout: () => void): void {
    clearTimeout(this.watchdog);
    this.watchdog = setTimeout(onTimeout, ms);
  }

  private disarm(): void {
    clearTimeout(this.watchdog);
  }

  private failSearch(error: EngineError): void {
    const search = this.search;
    this.dispose();
    search?.reject(error);
  }

  /** Kills the worker and frees its memory. initialize() starts a fresh one. */
  private dispose(): void {
    this.disarm();
    this.worker?.terminate();
    this.worker = null;
    this.ready = false;
    this.failInit = null;
    this.handshake = null;
    this.search = null;
    this.applied = {};
  }
}
