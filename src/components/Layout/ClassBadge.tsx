import type { MoveClass } from '../../chess/MoveClassifier';
import { CLASS_STYLE } from '../../utils/classification';

export function ClassBadge({ value, labelled = false }: { value: MoveClass; labelled?: boolean }) {
  const { symbol, color, label } = CLASS_STYLE[value];
  return (
    <span
      className="inline-grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] leading-none font-bold text-[#101211]"
      style={{ background: color }}
      title={label}
      aria-label={labelled ? undefined : label}
      aria-hidden={labelled || undefined}
      role={labelled ? undefined : 'img'}
    >
      {symbol}
    </span>
  );
}
