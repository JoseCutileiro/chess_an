import type { GameReport } from '../../analysis/GameReport';
import type { OpeningInfo } from '../../chess/Openings';
import type { ParsedGame } from '../../chess/PgnParser';
import { CLASS_ORDER, CLASS_STYLE } from '../../utils/classification';
import { ClassBadge } from '../Layout/ClassBadge';

interface Props {
  game: ParsedGame;
  report: GameReport;
  opening: OpeningInfo;
  multiPv: number;
}

const accuracy = (value: number | null) => (value === null ? '–' : `${value.toFixed(1)}%`);

export function GameSummary({ game, report, opening, multiPv }: Props) {
  const { headers, plies } = game;
  const date = headers.Date?.replace(/\.\?\?/g, '').replace(/^\?+$/, '');
  const facts = [
    ['Result', game.result === '*' ? 'Not recorded' : game.result + (game.ending ? ` (${game.ending})` : '')],
    ['Opening', opening.name ? `${opening.eco ? `${opening.eco} ` : ''}${opening.name}` : 'Unknown'],
    ['Moves', String(plies.at(-1)!.moveNumber - plies[0]!.moveNumber + 1)],
    ['Event', headers.Event && headers.Event !== '?' ? headers.Event : null],
    ['Date', date || null],
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));

  return (
    <section className="panel p-4" aria-label="Game summary" data-testid="summary">
      <h2 className="mb-3 font-semibold">Game summary</h2>
      <table className="w-full text-sm">
        <thead>
          <tr className="align-bottom">
            <th className="w-2/5 text-left font-normal text-muted">{report.complete ? '' : 'So far'}</th>
            <th className="px-1 pb-1 font-semibold break-words">{headers.White || 'White'}</th>
            <th className="px-1 pb-1 font-semibold break-words">{headers.Black || 'Black'}</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-line">
            <th scope="row" className="py-2 text-left font-medium">Accuracy</th>
            <td className="text-center text-xl font-semibold tabular-nums" data-testid="accuracy-white">{accuracy(report.accuracy.w)}</td>
            <td className="text-center text-xl font-semibold tabular-nums" data-testid="accuracy-black">{accuracy(report.accuracy.b)}</td>
          </tr>
          {CLASS_ORDER.map((kind) => {
            // Never detected with one line: say so instead of showing a misleading zero.
            const unavailable = kind === 'great' && multiPv < 2;
            return (
              <tr key={kind} data-class={kind}>
                <th scope="row" className="py-1 text-left font-normal">
                  <span className="flex items-center gap-2">
                    <ClassBadge value={kind} labelled />
                    {CLASS_STYLE[kind].plural}
                  </span>
                </th>
                {unavailable ? (
                  <td colSpan={2} className="text-center text-muted">off: set 2 lines per position in settings</td>
                ) : (
                  (['w', 'b'] as const).map((color) => (
                    <td key={color} className="text-center tabular-nums">{report.counts[color][kind] ?? 0}</td>
                  ))
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-line pt-3 text-sm">
        {facts.map(([term, value]) => (
          <div key={term} className="contents">
            <dt className="text-muted">{term}</dt>
            <dd className="min-w-0 break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-muted">
        Accuracy uses the open formula published by Lichess. It will differ from Chess.com, whose formula is not public.
        {game.hasVariations && ' Variations in the PGN are not analysed.'}
      </p>
    </section>
  );
}
