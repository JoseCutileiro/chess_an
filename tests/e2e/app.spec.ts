import { expect, test, type Page } from '@playwright/test';
import { ANNOTATED, OPERA_GAME, SCHOLARS_MATE } from '../fixtures/pgns';

const paste = async (page: Page, pgn: string) => {
  await page.goto('/');
  await page.getByLabel(/^Paste a PGN/).fill(pgn);
  await page.getByRole('button', { name: 'Analyse game' }).click();
};
const board = (page: Page) => page.getByTestId('board');
const startReview = (page: Page) => page.getByRole('button', { name: /^(Start review|Go to the board now)$/ }).click();
/** Waits for the overview to be complete, then opens the board. */
const finished = async (page: Page) => {
  await expect(page.getByTestId('overview')).toHaveAttribute('data-complete', 'true', { timeout: 50_000 });
  await startReview(page);
};
const useSettings = (page: Page, settings: object) =>
  page.addInitScript((value) => localStorage.setItem('ocr-engine-settings', value), JSON.stringify(settings));

test('analyses a pasted game locally, start to finish @cross', async ({ page, baseURL }) => {
  const foreign: string[] = [];
  const bodies: string[] = [];
  const errors: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(baseURL!) && !/^(data|blob):/.test(request.url())) foreign.push(request.url());
    if (request.method() !== 'GET') bodies.push(request.url());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  const worker = page.waitForEvent('worker');

  await paste(page, OPERA_GAME);
  expect((await worker).url()).toContain('engine-worker.js');
  await finished(page);

  await expect(page.getByTestId('move-list').locator('[data-ply]')).toHaveCount(33);
  await expect(page.getByTestId('accuracy-white')).toHaveText(/^\d+\.\d%$/);
  await expect(page.getByTestId('summary')).toContainText('Philidor');
  await expect(page.getByTestId('graph').locator('svg').first()).toBeVisible();

  // 17. Rd8# is mate for White; before it, the engine must recommend exactly that.
  await page.locator('[data-ply="33"]').click();
  await expect(page.getByTestId('evaluation')).toHaveText('1-0');
  await expect(page.locator('[data-ply="33"]')).toBeInViewport();
  await page.locator('[data-ply="32"]').click();
  await expect(page.getByTestId('evaluation')).toHaveText('M1');
  await expect(board(page)).toHaveAttribute('data-arrow', 'd1d8');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  expect(foreign).toEqual([]);
  expect(bodies).toEqual([]);
  expect(errors).toEqual([]);
});

test('uploads a file with several games and lets the user choose', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('PGN file', { exact: true }).setInputFiles({
    name: 'games.pgn',
    mimeType: 'application/x-chess-pgn',
    buffer: Buffer.from([OPERA_GAME, '[White "Broken"]\n\n1. e4 e5 2. Ke4 *\n', SCHOLARS_MATE].join('\n')),
  });
  const selector = page.getByTestId('game-selector');
  await expect(selector).toContainText('Choose one of 3 games');
  await selector.getByText('Broken').click();
  await expect(selector.getByRole('alert')).toContainText('"Ke4" is not a legal move');
  await selector.getByText('Teacher').click();
  await finished(page);
  await expect(page.locator('[data-ply="6"]').getByRole('img', { name: 'Blunder' })).toBeVisible();
  await expect(page.locator('[data-class="blunder"] td').nth(1)).toHaveText('1');
});

test('accepts a dropped file and explains invalid input', async ({ page }) => {
  await paste(page, '1. e4 e5 2. Ke3');
  await expect(page.getByRole('alert')).toContainText('"Ke3" is not a legal move');
  const data = await page.evaluateHandle((pgn) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([pgn], 'game.pgn'));
    return transfer;
  }, SCHOLARS_MATE);
  await page.locator('form').dispatchEvent('drop', { dataTransfer: data });
  await startReview(page);
  await expect(page.getByTestId('move-list')).toContainText('Qxf7#');
});

test('keeps board, move list, evaluation bar and graph in sync', async ({ page }) => {
  await paste(page, SCHOLARS_MATE);
  await finished(page);
  const active = page.locator('[data-ply][aria-current="true"]');

  await page.keyboard.press('ArrowRight');
  await expect(active).toHaveText(/^e4/);
  await expect(board(page)).toHaveAttribute('data-fen', /4P3\/8\/PPPP1PPP/);
  await page.keyboard.press('End');
  await expect(active).toHaveText(/^Qxf7#/);
  await expect(page.getByTestId('eval-bar')).toHaveAttribute('data-white', '100.0');
  await page.getByRole('button', { name: 'Previous move' }).click();
  await expect(active).toHaveText(/^Nf6/);
  await expect(page.getByTestId('played-move')).toContainText('Blunder');

  await page.getByTestId('graph').scrollIntoViewIfNeeded();
  const graph = (await page.getByTestId('graph').boundingBox())!;
  await page.mouse.click(graph.x + 44, graph.y + graph.height / 2);
  await expect(active).toHaveCount(0);
  await page.mouse.click(graph.x + graph.width - 12, graph.y + graph.height / 2);
  await expect(active).toHaveText(/^Qxf7#/);

  await page.getByRole('button', { name: 'Flip board' }).click();
  await expect(page.locator('.cg-wrap.orientation-black')).toBeVisible();
});

test('explores a variation without changing the game', async ({ page }) => {
  await paste(page, SCHOLARS_MATE);
  await finished(page);
  const square = async (file: number, rank: number) => {
    const box = (await board(page).boundingBox())!;
    return [box.x + ((file - 0.5) * box.width) / 8, box.y + ((8.5 - rank) * box.height) / 8] as const;
  };
  await page.mouse.click(...(await square(4, 2)));
  await page.mouse.click(...(await square(4, 4)));
  const variation = page.getByTestId('variation');
  await expect(variation).toContainText('1. d4');
  await expect(page.getByTestId('depth')).toHaveText('Depth 15');
  await page.getByTestId('engine-line').getByRole('button').nth(1).click();
  await expect(variation.getByRole('button')).not.toHaveCount(2);
  await page.getByRole('button', { name: 'Back to game' }).click();
  await expect(variation).toHaveCount(0);
  await expect(page.locator('[data-ply]')).toHaveCount(7);

  // Playing the game's own move simply advances the game.
  await page.mouse.click(...(await square(5, 2)));
  await page.mouse.click(...(await square(5, 4)));
  await expect(page.locator('[data-ply="1"]')).toHaveAttribute('aria-current', 'true');

  // "Show line" starts from the position before the mistake.
  await page.locator('[data-ply="6"]').click();
  await page.getByRole('button', { name: 'Show line' }).click();
  await expect(variation).toContainText('3… ');
});

test('asks which piece to promote to', async ({ page }) => {
  await paste(page, '[FEN "8/P6k/8/8/8/8/7K/8 w - - 0 1"]\n\n1. Kg3 Kg7 *');
  await startReview(page);
  const box = (await board(page).boundingBox())!;
  const step = box.width / 8;
  await page.mouse.click(box.x + step / 2, box.y + step * 1.5);
  await page.mouse.click(box.x + step / 2, box.y + step / 2);
  await page.getByRole('button', { name: 'Promote to knight' }).click();
  await expect(page.getByTestId('variation')).toContainText('1. a8=N');
});

test('stops quickly, stays responsive and resumes', async ({ page }) => {
  await useSettings(page, { depth: 22, multiPv: 3, moveTimeMs: null });
  await paste(page, OPERA_GAME);
  const progress = page.getByTestId('progress');
  await expect(progress).toContainText(/depth 1\d/, { timeout: 30_000 });

  const longestFrame = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let longest = 0;
        let last = performance.now();
        const end = last + 2000;
        const tick = (now: number) => {
          longest = Math.max(longest, now - last);
          last = now;
          if (now < end) requestAnimationFrame(tick);
          else resolve(longest);
        };
        requestAnimationFrame(tick);
      }),
  );
  expect(longestFrame).toBeLessThan(250);

  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(progress).toHaveAttribute('data-status', 'stopped');
  // The same engine must be free for the user right after stopping.
  await page.getByRole('button', { name: 'Engine settings' }).click();
  await page.getByLabel('Search depth').selectOption('10');
  await page.getByRole('button', { name: 'Save and re-analyse' }).click();
  await finished(page);
});

test('honours the time limit and shows the depth really reached', async ({ page }) => {
  await useSettings(page, { depth: 25, multiPv: 1, moveTimeMs: 500 });
  await paste(page, SCHOLARS_MATE);
  await finished(page);
  await expect(page.getByTestId('depth')).toHaveText(/^Depth \d+ of 25$/);
});

test('second visit reuses the saved analysis without starting the engine', async ({ page }) => {
  await paste(page, SCHOLARS_MATE);
  await finished(page);
  const accuracy = await page.getByTestId('accuracy-black').textContent();
  const engineRequests: string[] = [];
  page.on('request', (request) => request.url().includes('/engine/') && engineRequests.push(request.url()));
  await page.waitForTimeout(300);
  await page.reload();
  await finished(page);
  await expect(page.getByTestId('accuracy-black')).toHaveText(accuracy!);
  expect(engineRequests).toEqual([]);

  await page.goto('/#/');
  await expect(page.getByLabel('Recent games')).toContainText('TeacherPupil');
});

test('explains an engine download failure and recovers', async ({ page }) => {
  await page.route('**/*.wasm', (route) => route.abort());
  await paste(page, SCHOLARS_MATE);
  await expect(page.getByRole('alert')).toContainText('could not be loaded', { timeout: 5_000 });
  await page.unroute('**/*.wasm');
  await page.getByRole('button', { name: 'Try again' }).click();
  await finished(page);
});

test('shows comments and brilliant or great moves with several lines', async ({ page }) => {
  await useSettings(page, { depth: 12, multiPv: 2, moveTimeMs: null });
  await paste(page, ANNOTATED);
  await finished(page);
  await expect(page.getByTestId('engine-line')).toHaveCount(2);
  await expect(page.getByTestId('move-list')).toContainText('Opening remarks');
  await expect(page.locator('[data-class="great"]')).not.toContainText('needs');
});

test('shows a summary first, and can jump from its graph to a move', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 700 });
  await page.goto('/');
  await expect(page.getByTestId('sample-board')).toBeVisible();
  await page.getByRole('button', { name: 'Review this game' }).click();
  const overview = page.getByTestId('overview');
  await expect(overview).toContainText('Paul Morphy');
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(overview).toHaveAttribute('data-complete', 'true', { timeout: 50_000 });
  await expect(overview).toContainText('Philidor');
  await expect(overview).toContainText(/\d\d\.\dAccuracy/);
  await expect(page.getByTestId('board')).toHaveCount(0);
  const graph = page.getByTestId('graph');
  await graph.scrollIntoViewIfNeeded();
  const box = (await graph.boundingBox())!;
  await page.mouse.click(box.x + box.width - 9, box.y + 50);
  await expect(page.locator('[data-ply="33"]')).toHaveAttribute('aria-current', 'true');
});

test('plays a sound per move unless muted', async ({ page }) => {
  await page.addInitScript(() => {
    const counter = window as unknown as { sounds: number };
    counter.sounds = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      counter.sounds++;
      return start.apply(this, args);
    };
  });
  const sounds = () => page.evaluate(() => (window as unknown as { sounds: number }).sounds);
  await paste(page, SCHOLARS_MATE);
  await startReview(page);
  expect(await sounds()).toBe(0);
  await page.keyboard.press('ArrowRight');
  await expect.poll(sounds).toBe(1);
  await page.getByRole('button', { name: 'Turn sound off' }).click();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-ply="2"]')).toHaveAttribute('aria-current', 'true');
  expect(await sounds()).toBe(1);
});
