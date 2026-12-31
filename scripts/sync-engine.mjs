// Copies the Stockfish Lite single-threaded build out of node_modules into
// public/engine/stockfish-<version>/. The version is part of the path, so the
// files can be cached for as long as the browser likes.
import { copyFile, mkdir, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkgDir = path.join(root, 'node_modules/stockfish');
const { version } = JSON.parse(await readFile(path.join(pkgDir, 'package.json'), 'utf8'));

const config = await readFile(path.join(root, 'src/engine/engineConfig.ts'), 'utf8');
const expected = config.match(/ENGINE_VERSION = '([^']+)'/)?.[1];
if (expected !== version) {
  throw new Error(`Installed stockfish is ${version}, but engineConfig.ts expects ${expected}.`);
}

const outRoot = path.join(root, 'public/engine');
const out = path.join(outRoot, `stockfish-${version}`);
await rm(outRoot, { recursive: true, force: true });
await mkdir(out, { recursive: true });
for (const file of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) {
  await copyFile(path.join(pkgDir, 'bin', file), path.join(out, file));
}
await copyFile(path.join(root, 'scripts/engine-worker.js'), path.join(out, 'engine-worker.js'));
await copyFile(path.join(pkgDir, 'Copying.txt'), path.join(out, 'COPYING.txt'));
await copyFile(path.join(root, 'scripts/ENGINE_SOURCE.txt'), path.join(out, 'SOURCE.txt'));
console.log(`Stockfish ${version} (lite, single-threaded) -> ${path.relative(root, out)}`);
