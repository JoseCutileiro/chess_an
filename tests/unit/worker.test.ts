import { describe, expect, it } from 'vitest';
import worker, { type Env } from '../../worker/index';

const ORIGIN = 'https://42games.pt';
const APP = `${ORIGIN}/play/chess-review`;
const PREMIUM_PAGE = `${ORIGIN}/utilities/chess-review`;
const player = (plan: 'free' | 'premium', active = true) => ({ id: 7, username: 'ana', active, plan });

function setup(first: ReturnType<typeof player> | null) {
  let current = first;
  const served: string[] = [];
  const env: Env = {
    ACCOUNTS_URL: ORIGIN,
    SESSION_SECRET: 'x'.repeat(32),
    ASSETS: {
      fetch: async (request) => {
        served.push(new URL(request.url).pathname);
        return new Response('file');
      },
    },
    ACCOUNTS: {
      exchangeCode: async ({ code }) => (code === 'good' ? current : null),
      getUser: async (id) => (id === 7 ? current : null),
    },
  };
  const get = (url: string, cookie = '') => worker.fetch(new Request(url, { headers: { Cookie: cookie } }), env);
  /** Goes through the sign-in and returns the cookie the browser would keep. */
  const signIn = async () => {
    const start = await get(`${APP}/`);
    const state = new URL(start.headers.get('Location')!).searchParams.get('state')!;
    const done = await get(`${APP}/auth/42games/callback?code=good&state=${state}`, `chess_review_state=${state}`);
    const session = done.headers.getSetCookie().find((c) => c.startsWith('chess_review_session='))?.split(';')[0] ?? '';
    return { done, session };
  };
  return { get, signIn, served, become: (next: typeof current) => (current = next) };
}

describe('Premium gate', () => {
  it('sends unknown visitors to a silent 42Games check', async () => {
    const { get, served } = setup(null);
    const to = new URL((await get(`${APP}/`)).headers.get('Location')!);
    expect(to.pathname).toBe('/authorize');
    expect(Object.fromEntries(to.searchParams)).toMatchObject({
      client_id: 'chess-review',
      redirect_uri: `${APP}/auth/42games/callback`,
      prompt: 'none',
    });
    expect(served).toEqual([]);
  });

  it('shows the Premium page to people without an account', async () => {
    const { get } = setup(null);
    const res = await get(`${APP}/auth/42games/callback?error=login_required&state=s`, 'chess_review_state=s');
    expect(res.headers.get('Location')).toBe(PREMIUM_PAGE);
  });

  it('lets Premium players in', async () => {
    const { get, signIn, served } = setup(player('premium'));
    const { done, session } = await signIn();
    expect(done.headers.get('Location')).toBe('/play/chess-review/');
    const page = await get(`${APP}/`, session);
    expect(page.status).toBe(200);
    expect(page.headers.get('Cache-Control')).toBe('no-store');
    const wasm = await get(`${APP}/engine/stockfish-19.0.2/stockfish-19-lite-single.wasm`, session);
    expect(wasm.headers.get('Cache-Control')).toContain('private');
    expect(wasm.headers.get('Cache-Control')).toContain('immutable');
    expect(served).toEqual(['/', '/engine/stockfish-19.0.2/stockfish-19-lite-single.wasm']);
  });

  it('gives Free players no session and no files', async () => {
    const { signIn, served } = setup(player('free'));
    const { done, session } = await signIn();
    expect(done.headers.get('Location')).toBe(PREMIUM_PAGE);
    expect(session).toBe('');
    expect(served).toEqual([]);
  });

  it('closes as soon as Premium ends or the account is blocked', async () => {
    const { get, signIn, become, served } = setup(player('premium'));
    const { session } = await signIn();
    for (const next of [player('free'), player('premium', false)]) {
      become(next);
      expect((await get(`${APP}/`, session)).headers.get('Location')).toBe(PREMIUM_PAGE);
      expect((await get(`${APP}/assets/index.js`, session)).status).toBe(403);
    }
    expect(served).toEqual([]);
  });

  it('refuses files without a session, forged cookies and foreign sign-in links', async () => {
    const { get, signIn, served } = setup(player('premium'));
    const { session } = await signIn();
    expect((await get(`${APP}/assets/index.js`)).status).toBe(401);
    expect((await get(`${APP}/assets/index.js`, session.replace('=7.', '=8.'))).status).toBe(401);
    const foreign = await get(`${APP}/auth/42games/callback?code=good&state=theirs`, 'chess_review_state=mine');
    expect(foreign.headers.get('Location')).toBe(PREMIUM_PAGE);
    expect(served).toEqual([]);
  });

  it('adds the final slash', async () => {
    expect((await setup(null).get(APP)).headers.get('Location')).toBe('/play/chess-review/');
  });
});
