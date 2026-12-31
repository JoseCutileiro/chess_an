import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { buildReport } from '../analysis/GameReport';
import { findOpening, loadOpeningBook, type OpeningBook } from '../chess/Openings';
import { parseGame, splitPgnOrThrow, type ParsedGame } from '../chess/PgnParser';
import { AnalysisProgress } from '../components/AnalysisProgress/AnalysisProgress';
import { ChessBoard, type BoardBadge } from '../components/ChessBoard/ChessBoard';
import { EnginePanel } from '../components/EnginePanel/EnginePanel';
import { EvaluationBar } from '../components/EvaluationBar/EvaluationBar';
import { GameOverview } from '../components/GameOverview/GameOverview';
import { GameSummary } from '../components/GameSummary/GameSummary';
import { Icon } from '../components/Layout/Icon';
import { MoveList } from '../components/MoveList/MoveList';
import type { EngineSettings } from '../engine/EngineTypes';
import { useAnalysis, usePositionAnalysis } from '../hooks/useAnalysis';
import { useChessEngine } from '../hooks/useChessEngine';
import { useGameNavigation } from '../hooks/useGameNavigation';
import { storage } from '../storage/IndexedDBStorage';
import { CLASS_STYLE } from '../utils/classification';
import { playMoveSound } from '../utils/sound';

const AnalysisGraph = lazy(() => import('../components/AnalysisGraph/AnalysisGraph'));

/** Loads the stored game for the id in the URL. */
export function AnalysisPage({ gameId, settings }: { gameId: string; settings: EngineSettings }) {
  const [game, setGame] = useState<ParsedGame | 'missing' | null>(null);

  useEffect(() => {
    let current = true;
    void storage.getGame(gameId).then((stored) => {
      if (!current) return;
      try {
        setGame(stored ? parseGame(splitPgnOrThrow(stored.pgn)[0]!) : 'missing');
      } catch {
        setGame('missing');
      }
    });
    return () => {
      current = false;
    };
  }, [gameId]);

  if (!game) return null;
  if (game === 'missing') {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-2xl font-semibold">This game is not on this device</h1>
        <p className="mt-2 mb-6 text-muted">Games are only stored in the browser where they were opened. Add the PGN again to analyse it.</p>
        <a className="btn btn-primary" href="#/">Add a game</a>
      </main>
    );
  }
  return <Analysis game={game} settings={settings} />;
}

function Analysis({ game, settings }: { game: ParsedGame; settings: EngineSettings }) {
  const controller = useChessEngine();
  const analysis = useAnalysis(controller, game, settings);
  const [reviewing, setReviewing] = useState(false);
  const nav = useGameNavigation(game, reviewing);
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [showArrow, setShowArrow] = useState(true);
  const [book, setBook] = useState<OpeningBook | null>(null);

  useEffect(() => {
    let current = true;
    // Without the book the page still works, only opening names are missing.
    loadOpeningBook().then((value) => current && setBook(value), () => undefined);
    return () => {
      current = false;
    };
  }, []);

  const { positions, status } = analysis;
  const opening = useMemo(() => findOpening(game, book), [game, book]);
  const report = useMemo(() => buildReport(game, positions, opening), [game, positions, opening]);

  const { position, variation, fen, goTo } = nav;
  const explored = usePositionAnalysis(controller, variation ? fen : null, settings);
  const shown = variation ? explored : (positions[position] ?? null);
  const ply = variation || position === 0 ? null : game.plies[position - 1]!;
  const moveReport = ply ? report.moves[ply.index]! : null;

  const soundedFen = useRef(fen);
  useEffect(() => {
    if (soundedFen.current === fen) return;
    soundedFen.current = fen;
    if (reviewing) playMoveSound(nav.lastSan ?? '');
  }, [fen, nav.lastSan, reviewing]);

  const startReview = (from: number) => {
    goTo(from);
    setReviewing(true);
    window.scrollTo(0, 0);
  };
  const progress = <AnalysisProgress analysis={analysis} game={game} />;
  const graph = (
    <>
      <h2 className="mb-2 font-semibold">Evaluation</h2>
      <Suspense fallback={<div className="h-48" />}>
        <AnalysisGraph game={game} positions={positions} report={report} position={position} onSelect={reviewing ? goTo : startReview} />
      </Suspense>
    </>
  );
  if (!reviewing) {
    return (
      <GameOverview
        game={game}
        report={report}
        opening={opening}
        running={status === 'idle' || status === 'loading-engine' || status === 'analysing'}
        multiPv={settings.multiPv}
        progress={progress}
        graph={graph}
        onStart={() => startReview(0)}
      />
    );
  }

  let badge: BoardBadge | null = null;
  if (ply && moveReport?.classification) {
    const { symbol, color } = CLASS_STYLE[moveReport.classification];
    badge = { square: ply.uci.slice(2, 4), text: symbol, color };
  }

  const atStart = position === 0 && !variation;
  const atEnd = variation ? variation.cursor === variation.moves.length : position === game.plies.length;
  const players = [
    { color: 'White', name: game.headers.White || 'White', elo: game.headers.WhiteElo },
    { color: 'Black', name: game.headers.Black || 'Black', elo: game.headers.BlackElo },
  ];
  const [bottom, top] = orientation === 'white' ? players : [players[1], players[0]];

  return (
    <main className="mx-auto grid max-w-[1500px] gap-4 px-3 py-4 sm:px-5 lg:grid-cols-[minmax(0,1fr)_24rem] lg:grid-rows-[auto_auto_1fr] xl:grid-cols-[minmax(0,1fr)_27rem]">
      <h1 className="sr-only">Analysis: {players[0]!.name} vs {players[1]!.name}</h1>

      <div className="flex min-w-0 justify-center">
        <div className="board-frame">
          <PlayerName {...top!} />
          <div className="flex gap-2">
            <EvaluationBar evaluation={shown?.lines[0]?.evaluation ?? null} orientation={orientation} />
            <div className="min-w-0 flex-1">
              <ChessBoard
                fen={fen}
                lastMove={nav.lastMove}
                orientation={orientation}
                arrow={showArrow ? (shown?.bestMove ?? null) : null}
                badge={badge}
                onMove={nav.playMove}
              />
            </div>
          </div>
          <PlayerName {...bottom!} />
          <div className="mt-1 flex flex-wrap items-center justify-center gap-2" role="toolbar" aria-label="Board controls">
            <Control label="First position" onClick={() => goTo(0)} disabled={atStart}><Icon name="first" /></Control>
            <Control label="Previous move" onClick={nav.previous} disabled={atStart}><Icon name="previous" /></Control>
            <Control label="Next move" onClick={nav.next} disabled={atEnd}><Icon name="next" /></Control>
            <Control label="Last position" onClick={() => goTo(game.plies.length)} disabled={atEnd && !variation}><Icon name="last" /></Control>
            <Control label="Flip board" onClick={() => setOrientation(orientation === 'white' ? 'black' : 'white')}><Icon name="flip" /></Control>
            <label className="flex min-h-10 cursor-pointer items-center gap-2 px-1 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={showArrow} onChange={(e) => setShowArrow(e.target.checked)} />
              Best move arrow
            </label>
          </div>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-4 lg:relative">
        {/* On wide screens the panel matches the board's height and the move list scrolls inside it. */}
        <div className="panel flex min-h-0 flex-col lg:absolute lg:inset-0">
          <EnginePanel
            fen={fen}
            analysis={shown}
            requestedDepth={settings.depth}
            busy={Boolean(variation) || status === 'analysing' || status === 'loading-engine'}
            ending={variation ? null : game.ending}
            played={ply && moveReport ? { ply, report: moveReport, before: positions[ply.index] ?? null } : null}
            onLine={(ucis, cursor) => nav.showLine(ucis, cursor)}
            onBestInstead={(ucis, from) => nav.showLine(ucis, 1, from)}
          />
          <MoveList
            game={game}
            report={report}
            position={position}
            variation={variation}
            onSelect={goTo}
            onSelectVariation={nav.goToVariation}
            onExitVariation={nav.exitVariation}
          />
        </div>
      </div>

      <div className="min-w-0 max-lg:order-first empty:hidden lg:col-start-1 lg:row-start-2">
        {progress}
      </div>
      <section className="panel min-w-0 p-4 lg:col-start-1 lg:row-start-3 lg:self-start" aria-label="Evaluation graph">
        {graph}
      </section>
      <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-2">
        <GameSummary game={game} report={report} opening={opening} multiPv={settings.multiPv} />
      </div>
    </main>
  );
}

function PlayerName({ color, name, elo }: { color: string; name: string; elo?: string }) {
  return (
    <div className="flex h-8 items-center gap-2 pl-9 text-sm sm:pl-10">
      <span className={`h-3 w-3 shrink-0 rounded-sm border border-muted ${color === 'White' ? 'bg-[#f1f3ef]' : 'bg-[#0d0f0e]'}`} aria-label={color} role="img" />
      <span className="truncate font-medium">{name}</span>
      {elo && elo !== '?' && <span className="text-muted">{elo}</span>}
    </div>
  );
}

function Control({ label, children, ...props }: { label: string; children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button className="btn btn-icon" aria-label={label} title={label} {...props}>
      {children}
    </button>
  );
}
