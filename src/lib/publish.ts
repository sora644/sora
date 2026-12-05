import { hero, path } from './site';

export const publisher = 'sora644';
const repo = `/repos/${publisher}/sora`;
const branch = 'main';

import type { AboutContent, GalleryPhoto, HomeContent, Photo, Section } from './editor-content';

type Draft = { id: string; title: string } & (
  | { kind: 'article'; section: Section; category: string; summary: string; body: string; tags: string[]; images: File[]; author: string; location: string; rating?: number }
  | { kind: 'gallery'; description: string; tags: string[]; images: File[] }
  | { kind: 'home'; subtitle: string; tagline: string; desktop?: File; mobile?: File }
  | { kind: 'about'; body: string; images: File[] }
);

async function github<T>(token: string, endpoint: string, method = 'GET', data?: object): Promise<T> {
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
    return new Promise<{ content: string; width: number; height: number }>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ content: String(reader.result).split(',')[1], width: canvas.width, height: canvas.height });
      reader.onerror = () => reject(new Error('读取图片失败，请重试。'));
      reader.readAsDataURL(blob);
    });
  } finally {
    bitmap.close();
  }
}

const localDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

type TreeRow = {
  path: string;
  mode: '100644';
  type: 'blob';
} & ({ sha: string } | { content: string });

function row(path: string, values: { sha: string } | { content: string }): TreeRow {
  return { path, mode: '100644', type: 'blob', ...values };
}

function jsonRow(file: string, data: object) {
  return row(`src/data/${file}.json`, { content: JSON.stringify(data, null, 2) + '\n' });
}

export async function publish(token: string, draft: Draft) {
  const request = <T>(endpoint: string, method = 'GET', data?: object) => github<T>(token, repo + endpoint, method, data);
  const head = await request<{ object: { sha: string } }>(`/git/ref/heads/${branch}`);
  const parent = head.object.sha;
  const base = await request<{ tree: { sha: string } }>(`/git/commits/${parent}`);
  const files: TreeRow[] = [];

  async function readJson<T>(name: string): Promise<T> {
    const { content } = await request<{ content: string }>(`/contents/src/data/${name}.json?ref=${parent}`);
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(content), (char) => char.charCodeAt(0)))) as T;
  }

  async function upload(folder: string, filename: string, input: File): Promise<Photo> {
    const file = `images/${folder}/${draft.id}/${filename}.webp`;
    const { content, width, height } = await webp(input);
    const { sha } = await request<{ sha: string }>('/git/blobs', 'POST', { content, encoding: 'base64' });
    files.push(row(`public/${file}`, { sha }));
    return { file, width, height };
  }

  async function uploadAll(folder: string, inputs: File[]) {
    const images: Photo[] = [];
    for (const [index, input] of inputs.entries()) {
      images.push(await upload(folder, String(index + 1), input));
    }
    return images;
  }

  let url;
  switch (draft.kind) {
    case 'article': {
      const images = await uploadAll(draft.section, draft.images);
      const metadata = {
        title: draft.title, date: localDate(), category: draft.category,
        summary: draft.summary, cover: images[0]?.file ?? hero,
        coverAlt: images.length ? '文章配图' : '飘雪的蓝色旷野', tags: draft.tags,
        ...(draft.author && { author: draft.author }),
        ...(draft.location && { location: draft.location }),
        ...(draft.rating !== undefined && { rating: draft.rating }),
      };
      const header = Object.entries(metadata).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n');
      const figures = images.map(({ file }, index) => `![文章配图 ${index + 1}](../../${file})`).join('\n\n');
      const content = `---\n${header}\n---\n\n${draft.body.replaceAll('<', '&lt;')}\n\n${figures}\n`;
      files.push(row(`src/content/${draft.section}/${draft.id}.md`, { content }));
      url = path(`${draft.section}/${draft.id}/`);
      break;
    }
    case 'gallery': {
      const gallery = await readJson<GalleryPhoto[]>('gallery');
      const images = await uploadAll('gallery', draft.images);
      const added = images.map((image, index) => ({
        ...image, title: images.length === 1 ? draft.title : `${draft.title} · ${index + 1}`,
        description: draft.description, tags: draft.tags,
      }));
      files.push(jsonRow('gallery', [...added, ...gallery.filter(({ file }) => !file.startsWith(`images/gallery/${draft.id}/`))]));
      url = path('gallery/');
      break;
    }
    case 'home': {
      const saved = await readJson<HomeContent>('home');
      const desktop = draft.desktop ? (await upload('home', 'desktop', draft.desktop)).file : saved.desktop;
      const mobile = draft.mobile ? (await upload('home', 'mobile', draft.mobile)).file : saved.mobile;
      files.push(jsonRow('home', { title: draft.title, subtitle: draft.subtitle, tagline: draft.tagline, desktop, mobile }));
      url = path();
      break;
    }
    case 'about': {
      const saved = await readJson<AboutContent>('about');
      const added = await uploadAll('about', draft.images);
      const images = [...saved.images.filter(({ file }) => !file.startsWith(`images/about/${draft.id}/`)), ...added];
      files.push(jsonRow('about', { title: draft.title, body: draft.body, images }));
      url = path('about/');
      break;
    }
  }

  const tree = await request<{ sha: string }>('/git/trees', 'POST', { base_tree: base.tree.sha, tree: files });
  const commit = await request<{ sha: string; html_url: string }>('/git/commits', 'POST', {
    message: `发布站点内容：${draft.title}`, tree: tree.sha, parents: [parent],
  });
  await request(`/git/refs/heads/${branch}`, 'PATCH', { sha: commit.sha, force: false });
  return { commit: commit.html_url, url };
}
