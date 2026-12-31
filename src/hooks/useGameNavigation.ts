import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ParsedGame } from '../chess/PgnParser';
import { uciLineToMoves, type LineMove } from '../chess/PositionExtractor';

export interface Variation {
  /** Main-line position the variation starts from. */
  base: number;
  moves: LineMove[];
  /** How many of the moves are on the board; always at least 1. */
  cursor: number;
}

interface State {
  /** Main-line position: 0 is the start, n is after n moves. */
  position: number;
  variation: Variation | null;
}

export interface GameNavigation extends State {
  fen: string;
  lastMove: string | null;
  lastSan: string | null;
  goTo: (position: number) => void;
  goToVariation: (cursor: number) => void;
  previous: () => void;
  next: () => void;
  playMove: (uci: string) => void;
  /** Shows an engine line on the board, starting at a main-line position or at the current one. */
  showLine: (ucis: string[], cursor: number, from?: number) => void;
  exitVariation: () => void;
}

/** The game itself is never modified: explored moves live in a separate variation. */
export function useGameNavigation(game: ParsedGame, keyboard: boolean): GameNavigation {
  const [state, setState] = useState<State>({ position: 0, variation: null });
  const last = game.plies.length;

  const fenAt = useCallback(
    (position: number) => (position === 0 ? game.startFen : game.plies[position - 1]!.fenAfter),
    [game],
  );
  const fenOf = useCallback(
    ({ position, variation }: State) => variation?.moves[variation.cursor - 1]?.fenAfter ?? fenAt(position),
    [fenAt],
  );

  const actions = useMemo(() => {
    const goTo = (position: number) =>
      setState({ position: Math.max(0, Math.min(last, position)), variation: null });

    const step = (delta: 1 | -1) =>
      setState((state) => {
        const { position, variation } = state;
        if (!variation) return { position: Math.max(0, Math.min(last, position + delta)), variation: null };
        const cursor = variation.cursor + delta;
        if (cursor < 1) return { position: variation.base, variation: null };
        return { position, variation: { ...variation, cursor: Math.min(cursor, variation.moves.length) } };
      });

    const showLine = (ucis: string[], cursor: number, from?: number) =>
      setState((state) => {
        const origin: State = from === undefined ? state : { position: from, variation: null };
        const line = uciLineToMoves(fenOf(origin), ucis);
        if (line.length === 0) return state;
        const prefix = origin.variation?.moves.slice(0, origin.variation.cursor) ?? [];
        return {
          position: origin.position,
          variation: {
            base: origin.position,
            moves: [...prefix, ...line],
            cursor: prefix.length + Math.min(cursor, line.length),
          },
        };
      });

    const playMove = (uci: string) =>
      setState((state) => {
        const { position, variation } = state;
        if (!variation && game.plies[position]?.uci === uci) return { position: position + 1, variation: null };
        if (variation && variation.moves[variation.cursor]?.uci === uci) {
          return { position, variation: { ...variation, cursor: variation.cursor + 1 } };
        }
        const move = uciLineToMoves(fenOf(state), [uci], 1);
        if (move.length === 0) return { ...state };
        const moves = [...(variation?.moves.slice(0, variation.cursor) ?? []), ...move];
        return { position, variation: { base: position, moves, cursor: moves.length } };
      });

    return {
      goTo,
      previous: () => step(-1),
      next: () => step(1),
      showLine,
      playMove,
      exitVariation: () => setState((state) => ({ ...state, variation: null })),
      goToVariation: (cursor: number) =>
        setState((state) => (state.variation ? { ...state, variation: { ...state.variation, cursor } } : state)),
    };
  }, [fenOf, game, last]);

  useEffect(() => {
    if (!keyboard) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (target?.closest('input, textarea, select, dialog')) return;
      if (event.key === 'ArrowLeft') actions.previous();
      else if (event.key === 'ArrowRight') actions.next();
      else if (event.key === 'Home') actions.goTo(0);
      else if (event.key === 'End') actions.goTo(last);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [actions, keyboard, last]);

  const { position, variation } = state;
  const lastMove = variation ? variation.moves[variation.cursor - 1]!.uci : (game.plies[position - 1]?.uci ?? null);
  const lastSan = variation ? variation.moves[variation.cursor - 1]!.san : (game.plies[position - 1]?.san ?? null);
  return { ...state, lastSan, fen: fenOf(state), lastMove, ...actions };
}
