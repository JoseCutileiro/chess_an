import type { PositionAnalysis } from '../../src/analysis/AnalysisTypes';
import type { Evaluation } from '../../src/chess/EvaluationUtils';

export const cp = (value: number): Evaluation => ({ type: 'cp', cp: value });
export const mate = (winner: 'w' | 'b', moves: number): Evaluation => ({ type: 'mate', winner, moves });

export function position(evaluations: Evaluation[], bestMove: string | null = null, fen = '', terminal = false): PositionAnalysis {
  return {
    fen,
    bestMove,
    depth: 15,
    terminal,
    lines: evaluations.map((evaluation) => ({ evaluation, depth: 15, pv: bestMove ? [bestMove] : [] })),
  };
}

/** Speaks just enough UCI, asynchronously like a real worker. */
export class FakeWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { message: string }) => void) | null = null;
  readonly sent: string[] = [];
  terminated = false;
  searching = false;
  constructor(readonly behaviour: { go?: (worker: FakeWorker, command: string) => void; mute?: boolean; ignoreStop?: boolean } = {}) {}

  postMessage(message: unknown): void {
    if (typeof message !== 'string') return;
    this.sent.push(message);
    if (this.behaviour.mute) return;
    if (message === 'uci') this.emit('id name Fake', 'uciok');
    if (message === 'isready') this.emit('readyok');
    if (message.startsWith('go')) {
      if (this.searching) throw new Error('two searches at once');
      this.searching = true;
      if (this.behaviour.go) this.behaviour.go(this, message);
      else this.emit('info depth 15 multipv 1 score cp 30 nodes 1 pv e2e4', 'bestmove e2e4');
    }
    if (message === 'stop' && this.searching && !this.behaviour.ignoreStop) this.emit('bestmove e2e4');
  }

  emit(...lines: string[]): void {
    setTimeout(() => {
      for (const data of lines) {
        if (data.startsWith('bestmove')) this.searching = false;
        if (!this.terminated) this.onmessage?.({ data });
      }
    });
  }

  crash(): void {
    setTimeout(() => this.onerror?.({ message: 'boom' }));
  }

  terminate(): void {
    this.terminated = true;
  }
}

export const asWorker = (fake: FakeWorker) => fake as unknown as Worker;
