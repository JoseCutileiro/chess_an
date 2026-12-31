import { useEffect, useState } from 'react';
import { parseGame, splitPgnOrThrow, type RawGame } from '../chess/PgnParser';
import { GameSelector } from '../components/PgnUploader/GameSelector';
import { PgnUploader } from '../components/PgnUploader/PgnUploader';
import { SamplePreview } from '../components/SamplePreview/SamplePreview';
import { SAMPLE_PGN } from '../data/sampleGame';
import { openGame } from '../hooks/useRoute';
import { storage, type StoredGame } from '../storage/IndexedDBStorage';

export function HomePage() {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [games, setGames] = useState<RawGame[] | null>(null);
  const [recent, setRecent] = useState<StoredGame[]>([]);

  useEffect(() => {
    let current = true;
    void storage.listGames().then((list) => current && setRecent(list));
    return () => {
      current = false;
    };
  }, []);

  const report = (cause: unknown) => setError(cause instanceof Error ? cause.message : 'This PGN could not be read.');

  const select = async (raw: RawGame) => {
    try {
      const game = parseGame(raw);
      await storage.saveGame({
        id: game.id,
        pgn: game.pgn,
        white: game.headers.White || 'White',
        black: game.headers.Black || 'Black',
        result: game.result,
        date: game.headers.Date ?? '',
        openedAt: Date.now(),
      });
      openGame(game.id);
    } catch (cause) {
      report(cause);
    }
  };

  const analyse = (pgn: string) => {
    setError(null);
    try {
      const found = splitPgnOrThrow(pgn);
      if (found.length === 1) void select(found[0]!);
      else setGames(found);
    } catch (cause) {
      report(cause);
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-3 py-6 sm:px-5 lg:py-10">
      <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-14">
        <div className="grid min-w-0 gap-6">
          <div>
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">OpenChessReview</h1>
            <p className="mt-2 text-lg text-muted sm:text-xl">Free chess analysis. Powered by your own CPU.</p>
          </div>
          {games ? (
            <GameSelector
              games={games}
              error={error}
              onSelect={(game) => {
                setError(null);
                void select(game);
              }}
              onCancel={() => {
                setGames(null);
                setError(null);
              }}
            />
          ) : (
            <PgnUploader
              text={text}
              error={error}
              onText={(value) => {
                setText(value);
                setError(null);
              }}
              onError={setError}
              onAnalyse={analyse}
            />
          )}
          <p className="text-sm text-muted">
            <strong className="text-ink">Your games never leave your device.</strong> Stockfish runs inside this tab, so
            there is no account and no limit.
          </p>
        </div>
        <SamplePreview onOpen={() => analyse(SAMPLE_PGN)} />
      </div>
      {recent.length > 0 && (
        <section className="mt-10" aria-label="Recent games">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Your recent games</h2>
            <button
              className="rounded px-2 py-1 text-sm text-muted hover:text-ink hover:underline"
              onClick={() => {
                if (window.confirm('Delete all games and analyses saved in this browser?')) {
                  void storage.clear().then(() => setRecent([]));
                }
              }}
            >
              Delete all
            </button>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {recent.slice(0, 6).map((game) => (
              <li key={game.id} className="min-w-0">
                <a href={`#/game/${game.id}`} className="panel flex items-center justify-between gap-3 p-3 hover:border-muted">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{game.white}</span>
                    <span className="block truncate font-medium">{game.black}</span>
                  </span>
                  <span className="text-muted">{game.result.replace(/1\/2/g, '½')}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
