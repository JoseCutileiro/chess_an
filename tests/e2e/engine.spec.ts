import { expect, test } from '@playwright/test';
import { ENGINE_VERSION } from '../../src/engine/engineConfig';

const SCRIPT = `/engine/stockfish-${ENGINE_VERSION}/stockfish-19-lite-single.js`;

test('the real engine speaks UCI in a Web Worker @cross', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async (script) => {
    const worker = new Worker(script);
    const lines: string[] = [];
    const waiting: { test: RegExp; resolve: () => void }[] = [];
    worker.onmessage = ({ data }) => {
      lines.push(String(data));
      for (const item of [...waiting]) {
        if (item.test.test(String(data))) {
          waiting.splice(waiting.indexOf(item), 1);
          item.resolve();
        }
      }
    };
    const until = (test: RegExp) => new Promise<void>((resolve) => waiting.push({ test, resolve }));
    const ask = (command: string, test: RegExp) => {
      const done = until(test);
      worker.postMessage(command);
      return done;
    };
    await ask('uci', /^uciok/);
    await ask('isready', /^readyok/);
    worker.postMessage('position fen 6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1');
    await ask('go depth 8', /^bestmove/);
    const mate = lines.slice(-2);

    worker.postMessage('position startpos');
    const deep = until(/info depth 14 /);
    const finished = until(/^bestmove/);
    worker.postMessage('go depth 60');
    await deep;
    const started = performance.now();
    worker.postMessage('stop');
    await finished;
    const stopMs = performance.now() - started;
    worker.terminate();
    return { mate, stopMs };
  }, SCRIPT);
  expect(result.mate[0]).toContain('score mate 1');
  expect(result.mate[1]).toMatch(/^bestmove a1a8/);
  expect(result.stopMs).toBeLessThan(1500);
});

test('the engine is served with the right type and its licence', async ({ request }) => {
  const wasm = await request.get(SCRIPT.replace('.js', '.wasm'));
  expect(wasm.headers()['content-type']).toBe('application/wasm');
  for (const file of ['COPYING.txt', 'SOURCE.txt']) {
    expect((await request.get(SCRIPT.replace(/[^/]+$/, file))).ok()).toBe(true);
  }
});
