import { github, RequestError } from './content.mjs';

const encode = new TextEncoder();
let cached;

function base64url(input) {
  return btoa(String.fromCharCode(...input)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function asn1(tag, bytes) {
  if (bytes.length < 128) return [tag, bytes.length, ...bytes];
  const length = [];
  for (let remaining = bytes.length; remaining; remaining >>>= 8) length.unshift(remaining & 255);
  return [tag, 128 + length.length, ...length, ...bytes];
}

async function signingKey(pem) {
  const pkcs1 = pem.includes('BEGIN RSA PRIVATE KEY');
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----|\s/g, '')), (char) => char.charCodeAt(0));
  const pkcs8 = pkcs1 ? Uint8Array.from(asn1(48, [
    2, 1, 0, // PKCS#8 version
    48, 13, 6, 9, 42, 134, 72, 134, 247, 13, 1, 1, 1, 5, 0, // rsaEncryption algorithm identifier
    ...asn1(4, der),
  ])) : der;
  return crypto.subtle.importKey('pkcs8', pkcs8, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
}

export function publicConfigured(env) {
  return Boolean(/^\d+$/.test(env.GITHUB_APP_ID ?? '') && /^\d+$/.test(env.GITHUB_INSTALLATION_ID ?? '') && env.GITHUB_APP_PRIVATE_KEY);
}

export async function installationToken(env) {
  if (!publicConfigured(env)) throw new RequestError('公开编辑服务尚未配置。', 503);
  if (cached?.installation === env.GITHUB_INSTALLATION_ID && cached.expires > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(encode.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = base64url(encode.encode(JSON.stringify({ iss: env.GITHUB_APP_ID, iat: now - 60, exp: now + 540 })));
  const payload = header + '.' + claims;
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await signingKey(env.GITHUB_APP_PRIVATE_KEY), encode.encode(payload));
  const result = await github(payload + '.' + base64url(new Uint8Array(signature)),
    `/app/installations/${env.GITHUB_INSTALLATION_ID}/access_tokens`, 'POST',
    { repositories: ['sora'], permissions: { contents: 'write' } });
  cached = { installation: env.GITHUB_INSTALLATION_ID, token: result.token, expires: Date.parse(result.expires_at) };
  return cached.token;
}
