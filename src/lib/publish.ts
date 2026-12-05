import { hero, path } from './site';

export const publisher = 'sora644';
const repo = `/repos/${publisher}/sora`;
const branch = 'main';

interface Article {
  id: string;
  title: string;
  category: string;
  summary: string;
  body: string;
  tags: string[];
  images: File[];
}

export async function github<T>(token: string, endpoint: string, method = 'GET', data?: object): Promise<T> {
  const response = await fetch('https://api.github.com' + endpoint, {
    method,
    redirect: 'error',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(data && { 'Content-Type': 'application/json' }),
    },
    body: data && JSON.stringify(data),
  });
  if (!response.ok) {
    if (response.status === 401) throw new Error('GitHub 令牌无效或已过期。');
    if ([403, 404].includes(response.status)) throw new Error('GitHub 拒绝访问。请确认令牌已授权 sora 仓库的 Contents 读写权限。');
    if ([409, 422].includes(response.status)) throw new Error('GitHub 无法提交。仓库可能有其他更新或分支限制，请检查后重试。');
    throw new Error(`GitHub 请求失败（${response.status}）。`);
  }
  return response.json() as Promise<T>;
}

export async function signIn(token: string) {
  const user = await github<{ login: string }>(token, '/user');
  if (user.login.toLowerCase() !== publisher) throw new Error('请使用站点所有者的 GitHub 账号。');
  const repository = await github<{ permissions?: { push: boolean } }>(token, repo);
  if (repository.permissions?.push === false) throw new Error('当前账号没有仓库写入权限。');
}

async function webp(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 15 * 1024 * 1024) {
    throw new Error('请上传 15 MB 以内的 JPG、PNG 或 WebP 图片。');
  }
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('无法读取图片，请重新选择。'); });
  try {
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9));
    if (blob?.type !== 'image/webp') throw new Error('当前浏览器无法生成 WebP 图片。');
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = () => reject(new Error('读取图片失败，请重试。'));
      reader.readAsDataURL(blob);
    });
  } finally {
    bitmap.close();
  }
}

const localDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export async function publish(token: string, article: Article) {
  const request = <T>(endpoint: string, method = 'GET', data?: object) => github<T>(token, repo + endpoint, method, data);
  const entryPath = `src/content/posts/${article.id}.md`;
  const row = (path: string, values: { sha: string } | { content: string }) => ({
    path, mode: '100644', type: 'blob', ...values,
  });
  const images = [];
  for (const [index, file] of article.images.entries()) {
    const filename = `images/posts/${article.id}/${index + 1}.webp`;
    const { sha } = await request<{ sha: string }>('/git/blobs', 'POST', { content: await webp(file), encoding: 'base64' });
    images.push({ filename, sha });
  }

  const head = await request<{ object: { sha: string } }>(`/git/ref/heads/${branch}`);
  const base = await request<{ tree: { sha: string } }>(`/git/commits/${head.object.sha}`);
  const metadata = {
    title: article.title, date: localDate(), category: article.category,
    summary: article.summary, cover: images[0]?.filename ?? hero,
    coverAlt: images.length ? '文章配图' : '飘雪的蓝色旷野', tags: article.tags,
  };
  const header = Object.entries(metadata).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n');
  const figures = images.map(({ filename }, index) => `![文章配图 ${index + 1}](../../${filename})`).join('\n\n');
  const content = `---\n${header}\n---\n\n${article.body.replaceAll('<', '&lt;')}\n\n${figures}\n`;
  const tree = await request<{ sha: string }>('/git/trees', 'POST', {
    base_tree: base.tree.sha,
    tree: [row(entryPath, { content }), ...images.map(({ filename, sha }) => row(`public/${filename}`, { sha }))],
  });
  const commit = await request<{ sha: string; html_url: string }>('/git/commits', 'POST', {
    message: `发布文章：${article.title}`, tree: tree.sha, parents: [head.object.sha],
  });
  await request(`/git/refs/heads/${branch}`, 'PATCH', { sha: commit.sha, force: false });
  return { commit: commit.html_url, url: path(`posts/${article.id}/`) };
}
