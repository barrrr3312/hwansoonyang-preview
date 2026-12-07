import { catalogueJson } from './catalogue.mjs';

const editorId = 361523944;
const editorLogin = 'barrrr3312';
const sessionCookie = '__Host-hwansoo-catalogue';
const oauthCookie = '__Host-hwansoo-oauth';
const sessionTtl = 8 * 60 * 60;
const encoder = new TextEncoder();

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function random() {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

async function digest(value) {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))));
}

function cookie(request, name) {
  const part = request.headers.get('Cookie')?.split(';').map(value => value.trim())
    .find(value => value.startsWith(name + '='));
  return part?.slice(name.length + 1) || '';
}

function setCookie(name, value, seconds) {
  return `${name}=${value}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=Lax`;
}

function redirect(location, cookies = []) {
  const headers = new Headers({'Location': location, 'Cache-Control': 'no-store'});
  for (const value of cookies) headers.append('Set-Cookie', value);
  return new Response(null, {status: 303, headers});
}

export function authReady(env) {
  return Boolean(env.CATALOGUE_DB && env.CATALOGUE_OAUTH_CLIENT_ID &&
    env.CATALOGUE_OAUTH_CLIENT_SECRET && env.CATALOGUE_GITHUB_READ_TOKEN);
}

export async function catalogueEditor(request, db) {
  const token = cookie(request, sessionCookie);
  if (!/^[\w-]{43}$/.test(token)) return null;
  const row = await db.prepare('SELECT editor_id FROM catalogue_sessions WHERE token_hash = ? AND expires_at > ?')
    .bind(await digest(token), Math.floor(Date.now() / 1000)).first();
  return row?.editor_id === editorId ? editorLogin : null;
}

export async function catalogueLogin({env, request}) {
  if (!authReady(env)) return catalogueJson({error: '도감 등록 권한 설정을 준비하고 있습니다.'}, 503);
  const url = new URL(request.url);
  const redirectUri = url.origin + '/api/catalogue-login';
  const reviewPage = '/catalogue-review.html';
  if (!url.searchParams.has('code') && !url.searchParams.has('error')) {
    const state = random();
    const verifier = random();
    const authorize = new URL('https://github.com/login/oauth/authorize');
    authorize.search = new URLSearchParams({
      client_id: env.CATALOGUE_OAUTH_CLIENT_ID,
      redirect_uri: redirectUri,
      state,
      code_challenge: await digest(verifier),
      code_challenge_method: 'S256',
      allow_signup: 'false',
    });
    return redirect(authorize.href, [setCookie(oauthCookie, state + '.' + verifier, 600)]);
  }

  const clearState = setCookie(oauthCookie, '', 0);
  const [state, verifier] = cookie(request, oauthCookie).split('.');
  if (!/^[\w-]{43}$/.test(verifier || '') || !state || state !== url.searchParams.get('state') ||
      !url.searchParams.get('code')) {
    return redirect(reviewPage + '?login=failed', [clearState]);
  }

  try {
    const grant = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST', headers: {Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded'},
      redirect: 'error', signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({
        client_id: env.CATALOGUE_OAUTH_CLIENT_ID, client_secret: env.CATALOGUE_OAUTH_CLIENT_SECRET,
        code: url.searchParams.get('code'), redirect_uri: redirectUri, code_verifier: verifier,
      }),
    });
    const auth = await grant.json();
    if (!grant.ok || typeof auth.access_token !== 'string') throw Error('GitHub identity grant failed');
    const identity = await fetch('https://api.github.com/user', {
      headers: {Authorization: 'Bearer ' + auth.access_token, 'User-Agent': 'HwansoonyangCatalogue'},
      redirect: 'error', signal: AbortSignal.timeout(10000),
    });
    if (!identity.ok) throw Error('GitHub identity check failed');
    if ((await identity.json()).id !== editorId) return redirect(reviewPage + '?login=denied', [clearState]);

    const token = random();
    const now = Math.floor(Date.now() / 1000);
    await env.CATALOGUE_DB.batch([
      env.CATALOGUE_DB.prepare('DELETE FROM catalogue_sessions WHERE expires_at <= ?').bind(now),
      env.CATALOGUE_DB.prepare('INSERT INTO catalogue_sessions (token_hash, editor_id, expires_at) VALUES (?, ?, ?)')
        .bind(await digest(token), editorId, now + sessionTtl),
    ]);
    return redirect(reviewPage, [clearState, setCookie(sessionCookie, token, sessionTtl)]);
  } catch {
    return redirect(reviewPage + '?login=failed', [clearState]);
  }
}
