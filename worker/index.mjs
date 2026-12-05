import { articleVersion, editSource, github, mutate, publicKinds, RequestError } from './content.mjs';
import { installationToken, publicConfigured } from './installation.mjs';

const stateCookie = '__Host-sora-login';
const maxBytes = 16 * 1024 * 1024;
const utf8 = new TextEncoder();
const decode = new TextDecoder();
const cookieOptions = 'Path=/; Secure; HttpOnly; SameSite=Lax';
const noStore = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' };

function b64(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function unb64(value) {
  return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0));
}

async function key(secret) {
  if (typeof secret !== 'string' || secret.length < 32) throw new RequestError('认证服务尚未配置。', 503);
  return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', utf8.encode(secret)), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function seal(secret, purpose, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8.encode(purpose) }, await key(secret), utf8.encode(JSON.stringify(value)));
  return b64(iv) + '.' + b64(new Uint8Array(encrypted));
}

async function unseal(secret, purpose, value) {
  if (!value || value.length > 4096) throw new RequestError('请重新登录。', 401);
  try {
    const [iv, ciphertext, extra] = value.split('.');
    if (extra !== undefined || !iv || !ciphertext) throw new Error();
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv), additionalData: utf8.encode(purpose) }, await key(secret), unb64(ciphertext));
    const result = JSON.parse(decode.decode(plain));
    if (!Number.isFinite(result.expires) || result.expires <= Date.now()) throw new Error();
    return result;
  } catch {
    throw new RequestError('登录已失效，请重新登录。', 401);
  }
}

function returnUrl(value, env) {
  const fallback = new URL('/sora/', env.APP_ORIGIN);
  if (!value?.startsWith('/sora/')) return fallback;
  const url = new URL(value, env.APP_ORIGIN);
  if (url.origin !== fallback.origin || !url.pathname.startsWith('/sora/')) return fallback;
  url.hash = '';
  return url;
}

function redirect(url, cookie) {
  return new Response(null, {
    status: 303,
    headers: { ...noStore, Location: url.href, ...(cookie && { 'Set-Cookie': cookie }) },
  });
}

function json(data, status = 200, origin) {
  return Response.json(data, {
    status, headers: {
      ...noStore, Vary: 'Origin',
      ...(origin && {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      }),
    },
  });
}

async function boundedJson(request) {
  if (!(request.headers.get('Content-Type') ?? '').startsWith('application/json')) throw new RequestError('请求格式无效。', 415);
  if (Number(request.headers.get('Content-Length')) > maxBytes) throw new RequestError('这次上传的图片总大小超出限制。', 413);
  if (!request.body) throw new RequestError('请求为空。');
  const reader = request.body.getReader();
  let size = 0;
  let text = '';
  const decoder = new TextDecoder();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      throw new RequestError('这次上传的图片总大小超出限制。', 413);
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    return JSON.parse(text + decoder.decode());
  } catch {
    throw new RequestError('请求格式无效。');
  }
}

function configured(env) {
  return Boolean(env.APP_ORIGIN && env.OWNER_ID && env.SERVICE_ORIGIN && env.GITHUB_CLIENT_ID
    && env.GITHUB_CLIENT_SECRET && env.SESSION_SECRET?.length >= 32);
}

async function startLogin(url, env) {
  if (!configured(env)) throw new RequestError('认证服务尚未配置。', 503);
  const nonce = b64(crypto.getRandomValues(new Uint8Array(24)));
  const destination = returnUrl(url.searchParams.get('return'), env);
  const state = await seal(env.SESSION_SECRET, 'login', {
    nonce, destination: destination.pathname + destination.search, expires: Date.now() + 600_000,
  });
  const authorize = new URL('https://github.com/login/oauth/authorize');
  authorize.search = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID, state: nonce,
    redirect_uri: new URL('/auth/callback', env.SERVICE_ORIGIN).href,
  }).toString();
  return redirect(authorize, `${stateCookie}=${state}; ${cookieOptions}; Max-Age=600`);
}

async function finishLogin(request, url, env) {
  let destination = returnUrl(null, env);
  const clear = `${stateCookie}=; ${cookieOptions}; Max-Age=0`;
  try {
    const cookie = (request.headers.get('Cookie') ?? '').split(';').map((part) => part.trim()).find((part) => part.startsWith(stateCookie + '='));
    const state = await unseal(env.SESSION_SECRET, 'login', cookie?.slice(stateCookie.length + 1));
    destination = returnUrl(state.destination, env);
    const code = url.searchParams.get('code');
    if (state.nonce !== url.searchParams.get('state') || !code) throw new RequestError('GitHub 登录未完成。', 401);
    const response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST', redirect: 'error', headers: { Accept: 'application/json' },
      body: new URLSearchParams({
        client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code,
        redirect_uri: new URL('/auth/callback', env.SERVICE_ORIGIN).href,
      }),
    });
    if (!response.ok) throw new RequestError('GitHub 登录失败。', 401);
    const { access_token: token, expires_in: expiresIn } = await response.json();
    if (typeof token !== 'string') throw new RequestError('GitHub 登录失败。', 401);
    const user = await github(token, '/user');
    if (String(user.id) !== env.OWNER_ID) throw new RequestError('此页面仅允许站点所有者编辑。', 403);
    await github(token, '/repos/sora644/sora');
    const expires = Date.now() + Math.min(1800, Number(expiresIn) > 0 ? Number(expiresIn) : 1800) * 1000;
    destination.hash = new URLSearchParams({ 'sora-session': await seal(env.SESSION_SECRET, 'session', { token, expires }) }).toString();
  } catch (error) {
    destination.hash = new URLSearchParams({ 'sora-error': error instanceof RequestError ? error.message : 'GitHub 登录失败，请重试。' }).toString();
  }
  return redirect(destination, clear);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/health') {
      const ok = configured(env) && publicConfigured(env);
      return json({ ok }, ok ? 200 : 503);
    }
    if (request.method === 'GET' && url.pathname === '/auth/login') {
      try {
        return await startLogin(url, env);
      } catch {
        return new Response('认证服务尚未配置。', { status: 503, headers: noStore });
      }
    }
    if (request.method === 'GET' && url.pathname === '/auth/callback') return finishLogin(request, url, env);
    if (!['/api/change', '/api/article-version', '/api/public-change', '/api/edit-source'].includes(url.pathname)) return json({ error: '页面不存在。' }, 404);
    if (request.headers.get('Origin') !== env.APP_ORIGIN) return json({ error: '请求来源无效。' }, 403);
    if (request.method === 'OPTIONS') return json({}, 200, env.APP_ORIGIN);
    if (request.method !== 'POST') return json({ error: '请求方法无效。' }, 405, env.APP_ORIGIN);
    try {
      if (url.pathname === '/api/public-change' || url.pathname === '/api/edit-source') {
        const address = request.headers.get('CF-Connecting-IP') ?? 'unknown';
        const limited = await env.PUBLIC_WRITE_LIMITER?.limit({ key: address });
        if (limited && !limited.success) throw new RequestError('操作太频繁，请稍后再试。', 429);
        const data = await boundedJson(request);
        if (url.pathname === '/api/public-change' && !publicKinds.has(data?.kind)) {
          throw new RequestError('此操作仅限登录后的站主。', 403);
        }
        const writer = await installationToken(env);
        const result = url.pathname === '/api/public-change' ? await mutate(writer, data) : await editSource(writer, data);
        return json(result, 200, env.APP_ORIGIN);
      }
      const match = request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_.-]+)$/);
      const { token } = await unseal(env.SESSION_SECRET, 'session', match?.[1]);
      const data = await boundedJson(request);
      const result = url.pathname === '/api/change' ? await mutate(token, data) : await articleVersion(token, data);
      return json(result, 200, env.APP_ORIGIN);
    } catch (error) {
      return error instanceof RequestError
        ? json({ error: error.message }, error.status, env.APP_ORIGIN)
        : json({ error: '暂时无法完成操作，请稍后重试。' }, 500, env.APP_ORIGIN);
    }
  },
};
