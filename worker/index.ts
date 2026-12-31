/**
 * OpenChessReview on 42Games, at 42games.pt/play/chess-review/.
 *
 * The whole app is Premium: without a Premium 42Games account none of its files are served, and
 * the visitor is sent to the app's page on 42Games. This Worker only checks accounts and hands
 * out files. Chess analysis happens in the player's browser, and no game is ever sent here.
 *
 * Sign-in: 42GamesLauncher/docs/INTEGRATION.md.
 */

interface Player {
  id: number;
  username: string;
  active: boolean;
  plan: 'free' | 'premium';
}

export interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  ACCOUNTS: {
    exchangeCode(input: { clientId: string; code: string; redirectUri: string }): Promise<Player | null>;
    getUser(id: number): Promise<Player | null>;
  };
  ACCOUNTS_URL: string;
  SESSION_SECRET: string;
}

const CLIENT_ID = 'chess-review';
const BASE = '/play/chess-review';
const CALLBACK = '/auth/42games/callback';
const SITE_HOST = '42games.pt';
const COOKIE = 'chess_review_session';
const STATE_COOKIE = 'chess_review_state';
const SESSION_DAYS = 30;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.hostname === SITE_HOST && url.protocol === 'http:') {
      url.protocol = 'https:';
      return redirect(url.toString());
    }
    // The final slash matters: the page loads its files with relative paths.
    if (!url.pathname.startsWith(`${BASE}/`)) return redirect(`${BASE}/`);
    if (request.method !== 'GET' && request.method !== 'HEAD') return text('Method not allowed', 405);

    const path = url.pathname.slice(BASE.length);
    const callbackUrl = url.origin + BASE + CALLBACK;
    if (path === CALLBACK) return finishSignIn(request, url, env, callbackUrl);

    const page = path === '/' || path === '/index.html';
    const userId = await readSession(request, env);
    // Always asked, never remembered: a plan can start or end at any moment.
    const player = userId === null ? null : await env.ACCOUNTS.getUser(userId);
    if (!player) return page ? startSignIn(env, callbackUrl) : text('Not signed in', 401);
    if (!player.active || player.plan !== 'premium') {
      // The session goes too, so that someone who switches accounts on 42Games is recognised.
      return page ? redirect(premiumPage(env), [cookie(COOKIE, '', 0)]) : text('Premium only', 403);
    }
    return file(request, url, env, page ? '/' : path);
  },
};

const premiumPage = (env: Env) => `${env.ACCOUNTS_URL}/utilities/${CLIENT_ID}`;

async function file(request: Request, url: URL, env: Env, path: string): Promise<Response> {
  const response = await env.ASSETS.fetch(new Request(new URL(path, url.origin), request));
  const headers = new Headers(response.headers);
  // These names change with their content. Everything is private: shared caches must not keep it.
  const versioned = /^\/assets\/|^\/engine\/[^/]+\/stockfish-/.test(path);
  if (path === '/') headers.set('Cache-Control', 'no-store');
  else if (versioned && response.ok) headers.set('Cache-Control', 'private, max-age=31536000, immutable');
  else headers.set('Cache-Control', 'private, no-cache');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'same-origin');
  if (path === '/') headers.set('Content-Security-Policy', "frame-ancestors 'none'");
  return new Response(response.body, { status: response.status, headers });
}

// ── Login with 42Games ──────────────────────────────────────────────────────

/** Silent check: people already signed in come straight back, nobody sees a form. */
function startSignIn(env: Env, callbackUrl: string): Response {
  const state = crypto.randomUUID();
  const to = new URL(`${env.ACCOUNTS_URL}/authorize`);
  to.search = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: callbackUrl,
    state,
    prompt: 'none',
  }).toString();
  return redirect(to.toString(), [cookie(STATE_COOKIE, state, 600)]);
}

async function finishSignIn(request: Request, url: URL, env: Env, callbackUrl: string): Promise<Response> {
  const forgetState = cookie(STATE_COOKIE, '', 0);
  const state = url.searchParams.get('state');
  const code = url.searchParams.get('code');
  // No account, a blocked one or an expired link: the app's page explains what to do next.
  if (!state || !code || state !== readCookie(request, STATE_COOKIE)) return redirect(premiumPage(env), [forgetState]);
  const player = await env.ACCOUNTS.exchangeCode({ clientId: CLIENT_ID, code, redirectUri: callbackUrl });
  if (!player?.active || player.plan !== 'premium') return redirect(premiumPage(env), [forgetState]);
  return redirect(`${BASE}/`, [cookie(COOKIE, await createSession(player.id, env), SESSION_DAYS * 86400), forgetState]);
}

// ── Session: a signed cookie holding the player's id and an expiry date ─────

const encoder = new TextEncoder();

function signingKey(env: Env): Promise<CryptoKey> {
  if (!(env.SESSION_SECRET?.length >= 32)) throw new Error('SESSION_SECRET is missing or too short');
  return crypto.subtle.importKey('raw', encoder.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

async function createSession(userId: number, env: Env): Promise<string> {
  const data = `${userId}.${Date.now() + SESSION_DAYS * 86_400_000}`;
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', await signingKey(env), encoder.encode(data)));
  return `${data}.${[...signature].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

async function readSession(request: Request, env: Env): Promise<number | null> {
  const match = /^(\d{1,12})\.(\d{13})\.([0-9a-f]{64})$/.exec(readCookie(request, COOKIE) ?? '');
  if (!match || Number(match[2]) < Date.now()) return null;
  const signature = Uint8Array.from(match[3]!.match(/../g)!, (pair) => parseInt(pair, 16));
  const data = encoder.encode(`${match[1]}.${match[2]}`);
  return (await crypto.subtle.verify('HMAC', await signingKey(env), signature, data)) ? Number(match[1]) : null;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

const cookie = (name: string, value: string, maxAge: number) =>
  `${name}=${value}; Path=${BASE}/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get('Cookie') ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return value.join('=');
  }
  return null;
}

const text = (body: string, status: number) =>
  new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });

function redirect(location: string, cookies: string[] = []): Response {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  for (const value of cookies) headers.append('Set-Cookie', value);
  return new Response(null, { status: 303, headers });
}
