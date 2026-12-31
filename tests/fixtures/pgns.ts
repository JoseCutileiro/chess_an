export const OPERA_GAME = `[Event "Paris Opera"]
[Site "Paris FRA"]
[Date "1858.11.02"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0
`;

export const SCHOLARS_MATE = `[White "Teacher"]
[Black "Pupil"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0
`;

export const ANNOTATED = `[Event "Notes"]
[White "A"]
[Black "B"]
[Result "1/2-1/2"]

{Opening remarks} 1. e4 {[%clk 0:03:00] Best by test [Event "fake"] 1-0} e5 $1 (1... c5 2. Nf3 (2. c3 d5) d6 1-0) 2. Nf3!? ; a line comment 0-1
Nc6 3. Bb5 a6 1/2-1/2
`;

export const PROMOTION = `[White "P"]
[Black "K"]
[SetUp "1"]
[FEN "8/P6k/8/8/8/8/7K/8 w - - 0 1"]

1. a8=Q Kg7 2. Qb7+ *
`;

export const BLACK_TO_MOVE = `[SetUp "1"]
[FEN "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 7"]

7... e5 8. Nf3 Nc6 *
`;

export const EN_PASSANT = '1. e4 a6 2. e5 d5 3. exd6 e.p. cxd6 *';
export const CASTLING = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O d6 5. d3 Bg4 6. c3 Qd7 7. Nbd2 0-0-0 *';
export const STALEMATE = `[FEN "7k/8/6K1/8/8/8/8/5Q2 w - - 0 1"]
[Result "1/2-1/2"]

1. Qf7 1/2-1/2`;
export const REPETITION = '1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 1/2-1/2';
