import { formatEvaluation, winPercent, type Evaluation } from '../../chess/EvaluationUtils';

/** Height follows White's winning chances; the number is the engine's evaluation. */
export function EvaluationBar({ evaluation, orientation }: { evaluation: Evaluation | null; orientation: 'white' | 'black' }) {
  const white = evaluation ? winPercent(evaluation, 'w') : 50;
  const text = evaluation ? formatEvaluation(evaluation) : null;
  const whiteAhead = white >= 50;
  const whiteAtBottom = orientation === 'white';
  return (
    <div
      className={`relative w-7 shrink-0 overflow-hidden rounded border border-line bg-[#0d0f0e] sm:w-8 ${evaluation ? '' : 'opacity-50'}`}
      role="img"
      aria-label={text ? `Evaluation ${text} from White's side` : 'Not evaluated yet'}
      data-testid="eval-bar"
      data-white={white.toFixed(1)}
    >
      <div
        className={`eval-fill absolute inset-x-0 bg-[#f1f3ef] ${whiteAtBottom ? 'bottom-0' : 'top-0'}`}
        style={{ height: `${white}%` }}
      />
      {text && (
        <span
          className={`absolute inset-x-0 text-center text-[10px] font-semibold tabular-nums ${
            whiteAhead === whiteAtBottom ? 'bottom-1' : 'top-1'
          } ${whiteAhead ? 'text-[#101211]' : 'text-[#f1f3ef]'}`}
        >
          {text.replace(/^[+-]/, '').replace(/(\.\d)\d$/, '$1')}
        </span>
      )}
    </div>
  );
}
