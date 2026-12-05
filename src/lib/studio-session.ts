import { service, studioEnabled } from './studio';

const key = 'sora-editor-session';
let current = '';
export const changeEvent = 'sora-session-change';
export let loginError = '';
export let loginTarget = '';

try {
  if (studioEnabled) current = sessionStorage.getItem(key) ?? '';
} catch {
  // Keep the session in memory when tab storage is disabled.
}

const fragment = new URLSearchParams(location.hash.slice(1));
if (studioEnabled && (fragment.has('sora-session') || fragment.has('sora-error'))) {
  const session = fragment.get('sora-session');
  current = session ?? '';
  loginError = fragment.get('sora-error') ?? '';
  try {
    loginTarget = sessionStorage.getItem('sora-editor-target') ?? '';
    sessionStorage.removeItem('sora-editor-target');
    if (session) sessionStorage.setItem(key, session);
    else sessionStorage.removeItem(key);
  } catch {
    // The current document can still use the session.
  }
  history.replaceState(null, '', location.pathname + location.search);
}

export function signedIn() {
  return Boolean(current);
}

export function logIn(target: string) {
  try { sessionStorage.setItem('sora-editor-target', target); } catch { /* The first editor can still open. */ }
  const url = new URL('/auth/login', service);
  url.searchParams.set('return', location.pathname + location.search);
  location.assign(url.href);
}

export function logOut() {
  current = '';
  try { sessionStorage.removeItem(key); } catch { /* No stored session is available. */ }
  window.dispatchEvent(new Event(changeEvent));
}

export async function studioRequest<T>(endpoint: '/api/change' | '/api/article-version' | '/api/public-change' | '/api/edit-source', data: object): Promise<T> {
  const publicRequest = endpoint === '/api/public-change' || endpoint === '/api/edit-source';
  const response = await fetch(service + endpoint, {
    method: 'POST',
    redirect: 'error',
    headers: { ...(!publicRequest && { Authorization: `Bearer ${current}` }), 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (response.status === 401 && !publicRequest) logOut();
  if (!response.ok) throw new Error(result.error ?? '暂时无法完成操作，请稍后重试。');
  return result as T;
}
