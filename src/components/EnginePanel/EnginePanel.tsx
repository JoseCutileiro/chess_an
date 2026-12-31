import { useMemo } from 'react';
import type { EngineLine, PositionAnalysis } from '../../analysis/AnalysisTypes';
import type { MoveReport } from '../../analysis/GameReport';
import { formatEvaluation, turnOf } from '../../chess/EvaluationUtils';
import type { ParsedGame } from '../../chess/PgnParser';
import { uciLineToMoves, type Ply } from '../../chess/PositionExtractor';
import { CLASS_STYLE } from '../../utils/classification';
import { ClassBadge } from '../Layout/ClassBadge';

interface Props {
  fen: string;
  analysis: PositionAnalysis | null;
  requestedDepth: number;
  /** The engine is working, so a missing evaluation is on its way. */
  busy: boolean;
  ending: ParsedGame['ending'];
  played: { ply: Ply; report: MoveReport; before: PositionAnalysis | null } | null;
  onLine: (ucis: string[], cursor: number) => void;
  onBestInstead: (ucis: string[], from: number) => void;
}

export function EnginePanel({ fen, analysis, requestedDepth, busy, ending, played, onLine, onBestInstead }: Props) {
  const best = analysis?.lines[0];
  return (
    <section className="border-b border-line p-3" aria-label="Engine evaluation" data-testid="engine-panel">
      {played && <PlayedMove {...played} onBestInstead={onBestInstead} />}
      <div className="flex items-baseline gap-3">
        <span className="text-2xl font-semibold tabular-nums" data-testid="evaluation">
          {best ? formatEvaluation(best.evaluation) : '–'}
        </span>
        <span className="text-sm text-muted" data-testid="depth">
          {analysis?.terminal
            ? `Game over${ending ? `: ${ending}` : ''}`
            : analysis
              ? `Depth ${analysis.depth}${analysis.depth < requestedDepth ? ` of ${requestedDepth}` : ''}`
              : busy
                ? 'Waiting for the engine'
                : 'Not analysed'}
        </span>
      </div>
      {analysis && !analysis.terminal && (
        <ol className="mt-2 grid gap-1">
          {analysis.lines.map((line, index) => (
            <LineRow key={index} fen={fen} line={line} showScore={analysis.lines.length > 1} onLine={onLine} />
          ))}
        </ol>
      )}
    </section>
  );
}

function PlayedMove({ ply, report, before, onBestInstead }: NonNullable<Props['played']> & Pick<Props, 'onBestInstead'>) {
  const best = before?.lines[0];
  const bestSan = useMemo(
    () => (before?.bestMove ? uciLineToMoves(ply.fenBefore, [before.bestMove], 1)[0]?.san : undefined),
    [before, ply],
  );
  if (!report.classification) return null;
  const label = CLASS_STYLE[report.classification].label;
  const showBest = best && bestSan && before.bestMove !== ply.uci;
  return (
    <div className="mb-3 rounded-md bg-raised p-2.5 text-sm" data-testid="played-move">
      <div className="flex items-center gap-2">
        <ClassBadge value={report.classification} labelled />
        <span>
          <strong>{ply.moveNumber}{ply.color === 'w' ? '. ' : '… '}{ply.san}</strong> {label}
        </span>
      </div>
      {showBest && (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2">
          <span>
            Engine move: <strong>{bestSan}</strong>{' '}
            <span className="text-muted tabular-nums">({formatEvaluation(best.evaluation)}, depth {best.depth})</span>
          </span>
          <button className="font-medium text-accent hover:underline" onClick={() => onBestInstead(best.pv, ply.index)}>
            Show line
          </button>
        </p>
      )}
    </div>
  );
}

function LineRow({ fen, line, showScore, onLine }: { fen: string; line: EngineLine; showScore: boolean; onLine: Props['onLine'] }) {
  const moves = useMemo(() => uciLineToMoves(fen, line.pv), [fen, line]);
  const firstNumber = Number(fen.split(' ')[5]) || 1;
  const offset = turnOf(fen) === 'b' ? 1 : 0;
  return (
    <li className="flex gap-2 text-sm" data-testid="engine-line">
      {showScore && <span className="w-12 shrink-0 pt-0.5 font-semibold tabular-nums">{formatEvaluation(line.evaluation)}</span>}
      <span className="flex max-h-[3.25rem] flex-wrap overflow-hidden">
        {moves.map((move, index) => {
          const half = index + offset;
          const number = firstNumber + Math.floor(half / 2);
          return (
            <button
              key={index}
              className={`rounded px-1 py-0.5 hover:bg-raised ${index === 0 ? 'font-semibold' : 'text-muted'}`}
              onClick={() => onLine(line.pv, index + 1)}
            >
              {half % 2 === 0 ? `${number}. ` : index === 0 ? `${number}… ` : ''}
              {move.san}
            </button>
          );
        })}
      </span>
    </li>
  );
}
