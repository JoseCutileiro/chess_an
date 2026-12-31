import type { Evaluation } from '../chess/EvaluationUtils';
import type { MoveClass } from '../chess/MoveClassifier';

export const SAMPLE_PGN = `[Event "Paris Opera"]
[Site "Paris FRA"]
[Date "1858.11.02"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0
`;

/** This app's own result for the sample at depth 18 with 2 lines, for the home page preview. */
const CENTIPAWNS = [
  29, 37, 26, 26, 62, 48, 98, 110, 140, 152, 134, 132, 289, 288, 298, 258, 279, 279, 406, 476, 703, 722, 738, 697, 762,
  769, 847, 825, 1216, 1179,
];
export const SAMPLE_EVALUATIONS: Evaluation[] = [
  ...CENTIPAWNS.map((cp): Evaluation => ({ type: 'cp', cp })),
  ...[2, 1, 1, 0].map((moves): Evaluation => ({ type: 'mate', winner: 'w', moves })),
];
export const SAMPLE_CLASSES: MoveClass[] = [
  'book', 'book', 'book', 'book', 'book', 'book', 'book', 'good', 'best', 'best', 'best', 'mistake', 'great',
  'excellent', 'good', 'best', 'best', 'inaccuracy', 'great', 'inaccuracy', 'best', 'best', 'great', 'excellent',
  'brilliant', 'excellent', 'great', 'good', 'best', 'good', 'brilliant', 'best', 'best',
];
