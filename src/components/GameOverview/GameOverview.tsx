import type { ReactNode } from 'react';
import type { GameReport } from '../../analysis/GameReport';
import type { OpeningInfo } from '../../chess/Openings';
import type { ParsedGame } from '../../chess/PgnParser';
import { CLASS_ORDER, CLASS_STYLE } from '../../utils/classification';
import { ClassBadge } from '../Layout/ClassBadge';

interface Props {
  game: ParsedGame;
  report: GameReport;
  opening: OpeningInfo;
  running: boolean;
  multiPv: number;
  progress: ReactNode;
  graph: ReactNode;
  onStart: () => void;
}

/** First screen of a review: who played, how well, and where the game turned. */
export function GameOverview({ game, report, opening, running, multiPv, progress, graph, onStart }: Props) {
  const { headers } = game;
  const event = [headers.Event, headers.Date?.replace(/\.\?\?/g, '')].filter((v) => v && !/^[?.]+$/.test(v)).join(', ');
  const kinds = CLASS_ORDER.filter((kind) => kind !== 'great' || multiPv > 1);
  return (
    <main className="mx-auto grid max-w-3xl gap-4 px-3 py-6 sm:px-5 sm:py-10" data-testid="overview" data-complete={report.complete}>
      <h1 className="text-center text-2xl font-bold sm:text-3xl">Game review</h1>
      <section className="panel p-4 sm:p-6" aria-label="Players">
        <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-3 text-center">
          <Player color="w" name={headers.White || 'White'} accuracy={report.accuracy.w} pending={running} />
          <span className="pt-1 text-xl font-semibold whitespace-nowrap tabular-nums">
            {game.result === '*' ? 'vs' : game.result.replace(/1\/2/g, '½').replace('-', ' – ')}
          </span>
          <Player color="b" name={headers.Black || 'Black'} accuracy={report.accuracy.b} pending={running} />
        </div>
        <p className="mt-4 text-center text-sm text-muted">
          {opening.name && <span className="block text-ink">{opening.name}</span>}
          {event}
        </p>
      </section>
      {progress}
      <button className="btn btn-primary min-h-12 text-base" onClick={onStart}>
        {running ? 'Go to the board now' : 'Start review'}
      </button>
      <section className="panel min-w-0 p-4" aria-label="Evaluation graph">{graph}</section>
      <section className="panel p-4" aria-label="Moves by quality">
        <table className="w-full text-sm">
          <thead className="sr-only">
            <tr><th>White</th><th>Move quality</th><th>Black</th></tr>
          </thead>
          <tbody>
            {kinds.map((kind) => (
              <tr key={kind}>
                <td className="w-1/4 text-center text-base font-semibold tabular-nums">{report.counts.w[kind] ?? 0}</td>
                <th scope="row" className="py-1.5 font-normal">
                  <span className="mx-auto flex w-32 items-center gap-2">
                    <ClassBadge value={kind} labelled />
                    {CLASS_STYLE[kind].plural}
                  </span>
                </th>
                <td className="w-1/4 text-center text-base font-semibold tabular-nums">{report.counts.b[kind] ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}

function Player({ color, name, accuracy, pending }: { color: 'w' | 'b'; name: string; accuracy: number | null; pending: boolean }) {
  return (
    <div className="min-w-0">
      <p className="flex items-center justify-center gap-2 font-semibold">
        <span className={`h-3 w-3 shrink-0 rounded-sm border border-muted ${color === 'w' ? 'bg-[#f1f3ef]' : 'bg-[#0d0f0e]'}`} />
        <span className="min-w-0 break-words">{name}</span>
      </p>
      {/* A half-finished score would jump around, so it waits for the engine. */}
      <p className="mt-2 text-3xl font-bold tabular-nums sm:text-4xl">
        {pending || accuracy === null ? '–' : accuracy.toFixed(1)}
      </p>
      <p className="text-sm text-muted">Accuracy</p>
    </div>
  );
}
