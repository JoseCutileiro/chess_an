import type { ParsedGame } from '../../chess/PgnParser';
import type { GameAnalysis } from '../../hooks/useAnalysis';

const megabytes = (bytes: number) => (bytes / 1_000_000).toFixed(1);

function formatRemaining(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  return seconds < 60 ? `about ${seconds} s left` : `about ${Math.round(seconds / 60)} min left`;
}

export function AnalysisProgress({ analysis, game }: { analysis: GameAnalysis; game: ParsedGame }) {
  const { status, progress, download, error, start, stop } = analysis;
  if (status === 'idle' || status === 'done') return null;

  const running = status === 'loading-engine' || status === 'analysing';
  const downloading = status === 'loading-engine' && download && download.loaded < download.total;
  const ratio = downloading
    ? download.loaded / download.total
    : progress
      ? progress.completed / progress.total
      : 0;

  let text = 'Starting Stockfish on your device';
  if (error) text = error;
  else if (status === 'stopped') text = `Stopped. ${progress?.completed ?? 0} of ${progress?.total ?? 0} positions analysed.`;
  else if (downloading) text = `Downloading the engine: ${megabytes(download.loaded)} of ${megabytes(download.total)} MB`;
  else if (status === 'analysing' && progress) {
    const ply = progress.current ? game.plies[progress.current - 1] : null;
    const where = ply ? `${ply.moveNumber}${ply.color === 'w' ? '.' : '…'} ${ply.san}` : 'starting position';
    text = `Analysing ${where}`;
    if (progress.depth > 0) text += `, depth ${progress.depth}`;
  }

  return (
    <div className="panel flex flex-wrap items-center gap-x-4 gap-y-2 p-3" data-testid="progress" data-status={status}>
      <div className="min-w-0 flex-1 basis-56">
        <div className={`flex flex-wrap justify-between gap-x-3 text-sm ${error ? 'text-danger' : ''}`}>
          <span role={error ? 'alert' : undefined}>{text}</span>
          {status === 'analysing' && progress && (
            <span className="text-muted tabular-nums">
              {progress.completed} / {progress.total}
              {progress.remainingMs !== null && `, ${formatRemaining(progress.remainingMs)}`}
            </span>
          )}
        </div>
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised"
          role="progressbar"
          aria-label={downloading ? 'Engine download' : 'Game analysis'}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(ratio * 100)}
        >
          <div className="h-full bg-accent" style={{ width: `${ratio * 100}%` }} />
        </div>
      </div>
      {running ? (
        <button className="btn" onClick={stop}>Stop</button>
      ) : (
        <button className="btn btn-primary" onClick={start}>{error ? 'Try again' : 'Resume'}</button>
      )}
    </div>
  );
}
