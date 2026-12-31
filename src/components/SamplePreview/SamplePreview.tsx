import { useEffect, useState } from 'react';
import { parseGame, splitPgn } from '../../chess/PgnParser';
import { SAMPLE_CLASSES, SAMPLE_EVALUATIONS, SAMPLE_PGN } from '../../data/sampleGame';
import { CLASS_STYLE } from '../../utils/classification';
import { ChessBoard } from '../ChessBoard/ChessBoard';
import { EvaluationBar } from '../EvaluationBar/EvaluationBar';
import { ClassBadge } from '../Layout/ClassBadge';
import { Icon } from '../Layout/Icon';

const game = parseGame(splitPgn(SAMPLE_PGN)[0]!);
const STEP_MS = 1500;
const END_PAUSE_MS = 5000;
/** 16. Qb8+, the queen sacrifice: the still image when nothing moves. */
const HIGHLIGHT = 31;

/** A finished review replaying itself, so the first screen shows what the site does. */
export function SamplePreview({ onOpen }: { onOpen: () => void }) {
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [position, setPosition] = useState(playing ? 12 : HIGHLIGHT);

  useEffect(() => {
    if (!playing) return;
    const atEnd = position === game.plies.length;
    const timer = setTimeout(() => setPosition(atEnd ? 0 : position + 1), atEnd ? END_PAUSE_MS : STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, position]);

  const ply = game.plies[position - 1];
  const kind = ply && SAMPLE_CLASSES[ply.index];
  return (
    <section aria-label="Sample review" className="min-w-0">
      <div className="flex gap-2">
        <EvaluationBar evaluation={SAMPLE_EVALUATIONS[position]!} orientation="white" />
        <div className="min-w-0 flex-1">
          <ChessBoard
            fen={ply?.fenAfter ?? game.startFen}
            lastMove={ply?.uci ?? null}
            orientation="white"
            arrow={null}
            badge={ply && kind ? { square: ply.uci.slice(2, 4), text: CLASS_STYLE[kind].symbol, color: CLASS_STYLE[kind].color } : null}
            testId="sample-board"
          />
        </div>
      </div>
      <div className="mt-3 flex items-center gap-3 pl-9 sm:pl-10">
        <button className="btn btn-icon" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause' : 'Play'}>
          <Icon name={playing ? 'pause' : 'play'} />
        </button>
        <div className="min-w-0 flex-1 text-sm">
          <p className="truncate font-medium">Morphy vs Duke Karl, Paris 1858</p>
          <p className="flex h-5 items-center gap-1.5 text-muted">
            {ply && kind ? (
              <>
                <ClassBadge value={kind} labelled />
                {ply.moveNumber}{ply.color === 'w' ? '.' : '…'} {ply.san} {CLASS_STYLE[kind].label}
              </>
            ) : (
              'Starting position'
            )}
          </p>
        </div>
        <button className="btn" onClick={onOpen}>Review this game</button>
      </div>
    </section>
  );
}
