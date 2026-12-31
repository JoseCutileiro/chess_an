import type { ParsedGame } from './PgnParser';

export interface OpeningBook {
  names: string[];
  positions: Record<string, number>;
}

export interface OpeningInfo {
  eco?: string;
  name?: string;
  /** Number of moves from the start that follow known theory. */
  bookPlies: number;
}

let loading: Promise<OpeningBook> | null = null;

/** Bundled with the site and loaded on demand, so no position leaves the device. */
export function loadOpeningBook(): Promise<OpeningBook> {
  loading ??= import('../data/openings.json').then((module) => module.default as OpeningBook);
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

const epd = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

export function findOpening(game: ParsedGame, book: OpeningBook | null): OpeningInfo {
  const fromHeaders = { eco: game.headers.ECO, name: game.headers.Opening };
  if (!book) return { ...fromHeaders, bookPlies: 0 };
  let bookPlies = 0;
  let label: string | undefined;
  for (const ply of game.plies) {
    const entry = book.positions[epd(ply.fenAfter)];
    if (entry === undefined) break;
    bookPlies++;
    label = book.names[entry] ?? label;
  }
  if (!label) return { ...fromHeaders, bookPlies };
  const [eco, name] = label.split('|');
  return { eco, name, bookPlies };
}
