# OpenChessReview

Chess analysis, powered by your own CPU.

Upload or paste a PGN and get an evaluation of every position, best moves, move classifications, accuracy for each
player and an evaluation graph. Stockfish runs as WebAssembly in a Web Worker inside the visitor's browser. Games are
never uploaded and there are no analytics.

## Run it locally

Requires Node.js 24 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Type check and production build in `dist/` |
| `npm run preview` | Serves the production build |
| `npm run typecheck` | TypeScript only |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Builds, then tests with the real engine in Chromium, Firefox, WebKit and two phone profiles |
| `npm run build-openings -- <dir>` | Rebuilds the opening book from the [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) TSV files |

The end-to-end tests need the browsers once: `npx playwright install chromium firefox webkit`.

`dev` and `build` first run `scripts/sync-engine.mjs`, which copies the engine from `node_modules/stockfish` to
`public/engine/stockfish-19.0.2/` (not committed).

## Architecture

```
src/
  engine/      UCI: worker lifecycle, parsing, timeouts, configuration
  chess/       Pure logic: PGN, evaluations, classification, accuracy, openings
  analysis/    Queue, controller, cache and game report
  storage/     IndexedDB, with a memory fallback
  hooks/       Connects the above to React
  components/  UI          pages/  Home and analysis
worker/        Premium check on 42Games (not needed elsewhere)
```

- **Engine.** `ChessEngineService` starts `engine-worker.js`, a small wrapper that loads the unmodified Stockfish script
  and forwards load failures that Stockfish.js would otherwise swallow. A hung or crashed engine is killed and restarted once.
- **One search at a time.** `AnalysisQueue` is strictly sequential. A position the user is exploring goes ahead of the
  remaining game positions.
- **Each position is searched once.** A game with N moves has N + 1 positions; the one after a move is also the one before
  the next. Finished positions (mate, stalemate, insufficient material) are scored by the rules.
- **One perspective.** UCI scores are relative to the side to move. `normalizeScore` converts them once, so everything
  else sees centipawns from White's side, or a mate with a named winner.
- **Routing** uses the URL hash (`#/game/<id>`), so static hosting needs no rewrite rules.

### Storage and caching

Games and results are kept in IndexedDB (the latest 50 games and 100 analyses) and can be deleted from the home page.
The cache key contains the format version, engine build, depth, time limit, lines, hash size, starting position and all
moves, so changing any of them triggers a new analysis. Stopped analyses resume where they ended. The engine files are
in a versioned folder and use the normal HTTP cache; if the browser drops them they are downloaded again.

### Privacy

Nothing is uploaded. The production build also has a Content Security Policy with `connect-src 'self'`, so the browser
blocks connections to other origins. An end-to-end test checks that no foreign or non-GET request is made.

## How moves are judged

Evaluations are converted to win probability with the curve published by
[Lichess](https://lichess.org/page/accuracy): `Win% = 100 / (1 + exp(-0.00368208 × centipawns))`. A forced mate is 100 or 0.
A move's **loss** is the drop in the mover's win probability, and is 0 for the engine's own choice.

| Class | Rule (defaults in `MoveClassifier.ts`) |
| --- | --- |
| Best | The engine's first choice, or checkmate |
| Excellent / Good | Loss up to 2 / 5 points |
| Inaccuracy / Mistake / Blunder | Loss up to 10 / up to 20 / above 20 |
| Book | Position in the bundled opening book, and loss up to 10 |
| Great | Best move, at least 10 points better than the second line, not a recapture, second line not already winning. Needs 2 or more lines |
| Brilliant | Loss up to 2, gives up at least 2 pawns of material that another move would have kept, still at least 50% afterwards, and not already winning without it |

**Accuracy** per move is `103.1668 × exp(-0.04354 × loss) - 3.1669 + 1`, limited to 0–100. A player's accuracy is the
average of a mean weighted by how volatile the game was and a harmonic mean.

Limitations:

- This is not Chess.com's accuracy; that formula is not public and the numbers will differ.
- Results depend on depth. Repeating an analysis at another depth can change a class near a threshold.
- The engine sees each position without its history, so it does not know about earlier repetitions.
- The sacrifice test looks at single exchanges on one square, so it misses deep sacrifices.
- Only the main line of a PGN is analysed. Chess960 and other variants are rejected.

## Engine configuration

Stockfish 19 Lite, single-threaded. The defaults are depth 15, no time limit, 2 lines and 32 MB hash (depth 12 and 16 MB on
phones and tablets). Users can choose depth 10–25, a time limit per position and 1–3 lines. The interface always shows
the depth the engine reported, not the one requested. Defaults are in `src/engine/engineConfig.ts`.

The browser needs WebAssembly SIMD: any current Chrome, Edge or Firefox, or Safari 16.4 or newer.

## Deployment

**On your own.** `npm run build` produces a static site in `dist/` that works on any host, at the root or in a folder.
Serve `.wasm` as `application/wasm`. `/assets/*` and `/engine/*/stockfish-*` can be cached forever. No cross-origin
isolation headers are needed.

**On 42Games** it is a Premium app at https://42games.pt/play/chess-review/. `worker/index.ts` signs people in with their
42Games account and serves files only to Premium players. It never sees a chess game. 42Games lists the app in
`UTILITIES` (`src/games.js` in 42GamesLauncher), which has to be deployed first.

```bash
openssl rand -hex 32 | npx wrangler secret put SESSION_SECRET   # once
npm run deploy
```

## Licensing

OpenChessReview is licensed under **GPL-3.0-or-later** (see `LICENSE`). This is required because it bundles Chessground,
which is GPL-3.0-or-later.

**Stockfish.js 19.0.2** (GPL-3.0) is distributed unmodified. Next to the engine files, every build contains:

- `COPYING.txt`: the full licence
- `SOURCE.txt`: authors, checksums, exact source tag and commit, and build command

The files match the checksums of the official [v19.0.2 release](https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2),
whose [source](https://github.com/nmrugg/stockfish.js/tree/v19.0.2) is linked in the site footer.

Before publishing the site:

- Keep this repository public and in step with the deployed site. The footer links to it (`Footer.tsx`).
- You remain responsible for the engine source being available for as long as you distribute the engine. Keeping your own
  copy of the [source archive](https://github.com/nmrugg/stockfish.js/archive/refs/tags/v19.0.2.tar.gz) avoids depending on GitHub.
- When updating the engine, update `ENGINE_VERSION` and `scripts/ENGINE_SOURCE.txt`.

Other bundled packages are listed with their licences in `THIRD_PARTY_LICENSES.md`, generated by the build. The piece set is
by Colin M.L. Burnett (GPL-2.0-or-later) and the opening names come from lichess-org/chess-openings (CC0).
