import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Key } from '@lichess-org/chessground/types';
import { Chess } from 'chess.js';
import { useEffect, useMemo, useRef, useState } from 'react';

export interface BoardBadge {
  square: string;
  text: string;
  color: string;
}

interface Props {
  fen: string;
  lastMove: string | null;
  orientation: 'white' | 'black';
  /** Recommended move in UCI notation, drawn as an arrow. */
  arrow: string | null;
  badge: BoardBadge | null;
  /** Leave out for a board that is only looked at. */
  onMove?: (uci: string) => void;
  testId?: string;
}

const PROMOTIONS = [
  ['q', 'queen'],
  ['n', 'knight'],
  ['r', 'rook'],
  ['b', 'bishop'],
] as const;

const squares = (uci: string): [Key, Key] => [uci.slice(0, 2) as Key, uci.slice(2, 4) as Key];

export function ChessBoard({ fen, lastMove, orientation, arrow, badge, onMove, testId = 'board' }: Props) {
  const element = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const [promotion, setPromotion] = useState<{ fen: string; move: string } | null>(null);
  const pending = promotion?.fen === fen ? promotion : null;

  const position = useMemo(() => {
    const chess = new Chess(fen);
    const dests = new Map<Key, Key[]>();
    const promotions = new Set<string>();
    for (const move of chess.moves({ verbose: true })) {
      const targets = dests.get(move.from) ?? [];
      if (!targets.includes(move.to)) targets.push(move.to);
      dests.set(move.from, targets);
      if (move.promotion) promotions.add(move.from + move.to);
    }
    const turn: 'white' | 'black' = chess.turn() === 'w' ? 'white' : 'black';
    return { dests, promotions, turn, check: chess.isCheck() };
  }, [fen]);

  // Chessground keeps its callback, so it goes through a ref to see current props.
  const handleMove = useRef<(from: Key, to: Key) => void>(() => undefined);
  useEffect(() => {
    handleMove.current = (from, to) => {
      if (position.promotions.has(from + to)) setPromotion({ fen, move: from + to });
      else onMove?.(from + to);
    };
  });

  const viewOnly = !onMove;
  useEffect(() => {
    const ground = Chessground(element.current!, {
      animation: { enabled: !window.matchMedia('(prefers-reduced-motion: reduce)').matches, duration: 180 },
      viewOnly,
      premovable: { enabled: false },
      movable: { free: false, events: { after: (from, to) => handleMove.current(from, to) } },
    });
    api.current = ground;
    return () => {
      ground.destroy();
      api.current = null;
    };
  }, [viewOnly]);

  useEffect(() => {
    if (pending) return;
    api.current?.set({
      fen,
      orientation,
      turnColor: position.turn,
      check: position.check,
      lastMove: lastMove ? squares(lastMove) : undefined,
      movable: { color: position.turn, dests: position.dests },
    });
  }, [fen, orientation, lastMove, position, pending]);

  const arrowKey = arrow ?? '';
  const badgeKey = badge ? `${badge.square}|${badge.text}|${badge.color}` : '';
  useEffect(() => {
    const shapes: DrawShape[] = [];
    if (arrowKey) {
      const [orig, dest] = squares(arrowKey);
      shapes.push({ orig, dest, brush: 'green' });
    }
    if (badgeKey) {
      const [square, text = '', fill] = badgeKey.split('|');
      shapes.push({ orig: square as Key, label: { text, fill } });
    }
    api.current?.setAutoShapes(shapes);
  }, [arrowKey, badgeKey]);

  return (
    <div className="relative aspect-square w-full" data-testid={testId} data-fen={fen} data-arrow={arrowKey}>
      <div ref={element} className="h-full w-full" />
      {pending && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-black/50" role="dialog" aria-label="Choose promotion piece">
          <div className="panel p-3">
            <div className="cg-wrap flex gap-2" style={{ width: 'auto', height: 'auto' }}>
              {PROMOTIONS.map(([letter, name]) => (
                <button
                  key={letter}
                  className="btn relative h-16 w-16 !p-0"
                  aria-label={`Promote to ${name}`}
                  onClick={() => {
                    setPromotion(null);
                    onMove?.(pending.move + letter);
                  }}
                >
                  <PromotionPiece name={name} color={position.turn} />
                </button>
              ))}
            </div>
            <button className="btn mt-2 w-full" onClick={() => setPromotion(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Reuses the piece artwork from Chessground's stylesheet, which targets <piece> elements. */
function PromotionPiece({ name, color }: { name: string; color: string }) {
  const host = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const piece = document.createElement('piece');
    piece.className = `${name} ${color}`;
    Object.assign(piece.style, { width: '100%', height: '100%', pointerEvents: 'none' });
    host.current!.replaceChildren(piece);
  }, [name, color]);
  return <span ref={host} className="absolute inset-1" />;
}
