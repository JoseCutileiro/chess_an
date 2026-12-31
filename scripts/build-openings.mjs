// Regenerates src/data/openings.json from the CC0 lichess-org/chess-openings TSVs.
//   node scripts/build-openings.mjs <directory containing a.tsv ... e.tsv>
// Output: { names: ["ECO|Name", ...], positions: { "<epd>": index into names, or -1 } }
// -1 marks a position that is on the way to a named line but has no name itself.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Chess } from 'chess.js';

const dir = process.argv[2];
if (!dir) throw new Error('Usage: node scripts/build-openings.mjs <tsv directory>');

const names = [];
const positions = {};
const epd = (fen) => fen.split(' ').slice(0, 4).join(' ');

for (const volume of 'abcde') {
  const rows = (await readFile(path.join(dir, `${volume}.tsv`), 'utf8')).trim().split('\n').slice(1);
  for (const row of rows) {
    const [eco, name, pgn] = row.split('\t');
    const chess = new Chess();
    for (const token of pgn.trim().split(/\s+/)) {
      if (/^\d+\.+$/.test(token)) continue;
      chess.move(token);
      positions[epd(chess.fen())] ??= -1;
    }
    positions[epd(chess.fen())] = names.push(`${eco}|${name}`) - 1;
  }
}
await writeFile(new URL('../src/data/openings.json', import.meta.url), JSON.stringify({ names, positions }));
console.log(`${names.length} openings, ${Object.keys(positions).length} positions`);
