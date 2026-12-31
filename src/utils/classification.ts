import type { MoveClass } from '../chess/MoveClassifier';

/** Colours always appear with the symbol and label, never alone. */
export const CLASS_STYLE: Record<MoveClass, { label: string; plural: string; symbol: string; color: string }> = {
  brilliant: { label: 'Brilliant', plural: 'Brilliant', symbol: '!!', color: '#35c9b0' },
  great: { label: 'Great', plural: 'Great', symbol: '!', color: '#7fb2e0' },
  best: { label: 'Best', plural: 'Best', symbol: '★', color: '#8cc152' },
  excellent: { label: 'Excellent', plural: 'Excellent', symbol: '✓', color: '#a5cf7a' },
  good: { label: 'Good', plural: 'Good', symbol: '•', color: '#b9c7ac' },
  book: { label: 'Book', plural: 'Book', symbol: '≡', color: '#c9a37e' },
  inaccuracy: { label: 'Inaccuracy', plural: 'Inaccuracies', symbol: '?!', color: '#f2cc5b' },
  mistake: { label: 'Mistake', plural: 'Mistakes', symbol: '?', color: '#f0993e' },
  blunder: { label: 'Blunder', plural: 'Blunders', symbol: '??', color: '#ff6b5e' },
};
export const CLASS_ORDER = Object.keys(CLASS_STYLE) as MoveClass[];
