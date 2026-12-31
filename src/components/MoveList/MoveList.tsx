import { memo, useEffect, useMemo, useRef } from 'react';
import type { GameReport, MoveReport } from '../../analysis/GameReport';
import { formatEvaluation, turnOf } from '../../chess/EvaluationUtils';
import type { ParsedGame } from '../../chess/PgnParser';
import type { Ply } from '../../chess/PositionExtractor';
import type { Variation } from '../../hooks/useGameNavigation';
import { ClassBadge } from '../Layout/ClassBadge';

interface Props {
  game: ParsedGame;
  report: GameReport;
  position: number;
  variation: Variation | null;
  onSelect: (position: number) => void;
  onSelectVariation: (cursor: number) => void;
  onExitVariation: () => void;
}

export function MoveList({ game, report, position, variation, onSelect, onSelectVariation, onExitVariation }: Props) {
  const list = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => {
    const result: { number: number; w?: Ply; b?: Ply }[] = [];
    for (const ply of game.plies) {
      const row = result.at(-1);
      if (ply.color === 'b' && row && !row.b) row.b = ply;
      else result.push({ number: ply.moveNumber, [ply.color]: ply });
    }
    return result;
  }, [game]);

  // Scrolls only the list, never the page.
  useEffect(() => {
    const container = list.current;
    const active = container?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!container) return;
    if (!active) {
      container.scrollTop = 0;
      return;
    }
    const top = active.offsetTop;
    if (top < container.scrollTop || top + active.offsetHeight > container.scrollTop + container.clientHeight) {
      container.scrollTop = top - container.clientHeight / 2;
    }
  }, [position, variation]);

  return (
    <div ref={list} className="relative max-h-80 min-h-40 flex-1 overflow-y-auto p-2 lg:max-h-none" data-testid="move-list">
      {game.startComment && <p className="px-2 pb-2 text-sm text-muted">{game.startComment}</p>}
      <ol>
        {rows.map((row, index) => (
          <li key={index}>
            <div className="grid grid-cols-[2.5rem_1fr_1fr] items-center gap-1 text-sm">
              <span className="pl-2 text-muted tabular-nums">{row.number}.</span>
              {(['w', 'b'] as const).map((color) => {
                const ply = row[color];
                return ply ? (
                  <MoveCell
                    key={color}
                    ply={ply}
                    report={report.moves[ply.index]}
                    active={!variation && position === ply.index + 1}
                    onSelect={onSelect}
                  />
                ) : (
                  <span key={color} className="px-2 text-muted">{color === 'w' ? '…' : ''}</span>
                );
              })}
            </div>
            {[row.w, row.b].map(
              (ply) => ply?.comment && <p key={ply.index} className="py-1 pr-2 pl-11 text-sm text-muted">{ply.comment}</p>,
            )}
            {variation && isVariationRow(row, variation.base, index) && (
              <VariationLine variation={variation} game={game} onSelect={onSelectVariation} onExit={onExitVariation} />
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

const isVariationRow = (row: { w?: Ply; b?: Ply }, base: number, index: number) =>
  base === 0 ? index === 0 : row.w?.index === base - 1 || row.b?.index === base - 1;

const MoveCell = memo(function MoveCell({
  ply,
  report,
  active,
  onSelect,
}: {
  ply: Ply;
  report: MoveReport | undefined;
  active: boolean;
  onSelect: (position: number) => void;
}) {
  return (
    <button
      className={`flex min-h-9 min-w-0 items-center gap-1.5 rounded px-2 text-left ${active ? 'bg-accent text-accent-ink' : 'hover:bg-raised'}`}
      aria-current={active || undefined}
      onClick={() => onSelect(ply.index + 1)}
      data-ply={ply.index + 1}
    >
      <span className="font-semibold">{ply.san}</span>
      {report?.classification && <ClassBadge value={report.classification} />}
      {report?.evaluation && (
        <span className={`ml-auto text-xs tabular-nums ${active ? '' : 'text-muted'}`}>{formatEvaluation(report.evaluation)}</span>
      )}
    </button>
  );
});

function VariationLine({
  variation,
  game,
  onSelect,
  onExit,
}: {
  variation: Variation;
  game: ParsedGame;
  onSelect: (cursor: number) => void;
  onExit: () => void;
}) {
  const startFen = variation.base === 0 ? game.startFen : game.plies[variation.base - 1]!.fenAfter;
  const firstNumber = Number(startFen.split(' ')[5]) || 1;
  const offset = turnOf(startFen) === 'b' ? 1 : 0;
  return (
    <div className="my-1 ml-10 rounded-md bg-raised p-2 text-sm" data-testid="variation">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-muted">Your variation</span>
        <button className="rounded px-2 py-1 font-medium text-accent hover:underline" onClick={onExit}>Back to game</button>
      </div>
      <div className="flex flex-wrap items-center gap-x-1">
        {variation.moves.map((move, index) => {
          const half = index + offset;
          const number = firstNumber + Math.floor(half / 2);
          const prefix = half % 2 === 0 ? `${number}. ` : index === 0 ? `${number}… ` : '';
          const active = variation.cursor === index + 1;
          return (
            <button
              key={index}
              className={`rounded px-1.5 py-1 ${active ? 'bg-accent text-accent-ink' : 'hover:bg-panel'}`}
              aria-current={active || undefined}
              onClick={() => onSelect(index + 1)}
            >
              {prefix}
              {move.san}
            </button>
          );
        })}
      </div>
    </div>
  );
}
