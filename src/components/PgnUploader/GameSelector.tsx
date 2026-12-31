import { useMemo, useState } from 'react';
import type { RawGame } from '../../chess/PgnParser';

const PAGE = 100;

interface Props {
  games: RawGame[];
  error: string | null;
  onSelect: (game: RawGame) => void;
  onCancel: () => void;
}

export function GameSelector({ games, error, onSelect, onCancel }: Props) {
  const [filter, setFilter] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const matches = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (!query) return games;
    return games.filter(({ headers }) =>
      [headers.White, headers.Black, headers.Event, headers.Date].some((value) => value?.toLowerCase().includes(query)),
    );
  }, [games, filter]);

  return (
    <section className="panel grid gap-3 p-4" aria-label="Choose a game" data-testid="game-selector">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Choose one of {games.length} games</h2>
        <button className="btn" onClick={onCancel}>Back</button>
      </div>
      {games.length > 8 && (
        <input
          className="field"
          type="search"
          placeholder="Filter by player, event or date"
          aria-label="Filter games"
          value={filter}
          onChange={(event) => {
            setFilter(event.target.value);
            setLimit(PAGE);
          }}
        />
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <ul className="max-h-96 divide-y divide-line overflow-y-auto">
        {matches.slice(0, limit).map((game) => (
          <li key={games.indexOf(game)}>
            <button className="flex w-full items-center gap-3 rounded px-2 py-2.5 text-left hover:bg-raised" onClick={() => onSelect(game)}>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{game.headers.White || 'White'} vs {game.headers.Black || 'Black'}</span>
                <span className="block truncate text-sm text-muted">
                  {[game.headers.Event, game.headers.Date].filter((v) => v && !/^[?.]+$/.test(v)).join(', ') || game.moveText.slice(0, 60)}
                </span>
              </span>
              <span className="text-sm text-muted">{game.headers.Result}</span>
            </button>
          </li>
        ))}
      </ul>
      {matches.length === 0 && <p className="text-sm text-muted">No game matches this filter.</p>}
      {matches.length > limit && (
        <button className="btn" onClick={() => setLimit(limit + PAGE)}>Show more ({matches.length - limit} left)</button>
      )}
    </section>
  );
}
