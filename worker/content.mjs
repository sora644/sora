import { z } from 'zod';
import { articleDraft, safeMarkdown } from './markdown.mjs';

const repo = '/repos/sora644/sora';
const branch = 'main';
const section = z.enum(['posts', 'books', 'movies', 'moments']);
const entryId = z.string().max(200).regex(/^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/i);
const version = z.string().regex(/^[a-f0-9]{40}$/);
const uuid = z.string().uuid();
const filePath = z.string().regex(/^images\/[a-z0-9/_-]+\.(webp|png|jpe?g)$/i);
const title = z.string().trim().min(1).max(100);
const body = z.string().trim().min(1).max(50000);
const line = (max) => z.string().trim().max(max);
const tags = z.array(line(40)).max(20);
const image = z.object({
  content: z.string().min(20).max(1_500_000).regex(/^[a-zA-Z0-9+/]+={0,2}$/),
  width: z.number().int().min(1).max(2400),
  height: z.number().int().min(1).max(2400),
}).refine(({ content }) => {
  try {
    const header = atob(content.slice(0, 16));
    return header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP';
  } catch {
    return false;
  }
}, '图片格式无效。');
const images = z.array(image).max(10);
const fields = { id: uuid, title };
const record = { section, category: line(40).min(1), summary: line(180), body, tags, images, author: line(100), location: line(100), rating: z.number().min(0).max(10).optional() };
const galleryFields = { description: line(300), tags };
const articleTarget = z.object({ section, id: entryId });
export const publicKinds = new Set(['article', 'gallery', 'edit-article', 'edit-gallery']);

const command = z.discriminatedUnion('kind', [
  z.object({ ...fields, ...record, kind: z.literal('article') }),
  z.object({ ...fields, ...galleryFields, kind: z.literal('gallery'), images: images.min(1) }),
  z.object({ ...fields, kind: z.literal('home'), subtitle: line(40), tagline: line(80).min(1), desktop: image.optional(), mobile: image.optional() }),
  z.object({ ...fields, kind: z.literal('about'), body, images }),
  z.object({ ...record, kind: z.literal('edit-article'), id: entryId, title, expected: version }),
  z.object({ ...galleryFields, kind: z.literal('edit-gallery'), file: filePath, title, expected: z.string().regex(/^[a-f0-9]{64}$/), images: images.max(1) }),
  z.object({ ...articleTarget.shape, kind: z.literal('delete-article'), expected: version }),
  z.object({ kind: z.literal('delete-gallery'), file: filePath }),
  z.object({ kind: z.literal('delete-about-image'), file: filePath }),
]);

export class RequestError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function github(token, endpoint, method = 'GET', data) {
  const response = await fetch('https://api.github.com' + endpoint, {
    method,
    redirect: 'error',
    headers: {
      Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'sora-editor',
      ...(data && { 'Content-Type': 'application/json' }),
    },
    body: data && JSON.stringify(data),
  });
  if (response.status === 401) throw new RequestError('GitHub 登录已过期，请重新登录。', 401);
  if ([403, 404].includes(response.status)) throw new RequestError('GitHub 拒绝访问，请检查 GitHub App 的仓库授权。', response.status);
  if ([409, 422].includes(response.status)) throw new RequestError('记录已更新或分支受限，请刷新后重试。', 409);
  if (!response.ok) throw new RequestError('GitHub 请求失败，请稍后重试。', 502);
  return response.json();
}

function readFile({ content }) {
  return new TextDecoder().decode(Uint8Array.from(atob(content), (char) => char.charCodeAt(0)));
}

async function galleryVersion(item) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(item))))).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function editSource(token, input) {
  const request = (endpoint) => github(token, repo + endpoint);
  if (input?.kind === 'gallery') {
    const file = filePath.safeParse(input.file);
    if (!file.success) throw new RequestError('图片路径无效。');
    const gallery = JSON.parse(readFile(await request(contents('src/data/gallery.json', branch))));
    const item = gallery.find((entry) => entry.file === file.data);
    if (!item) throw new RequestError('图片已不在收藏页。', 404);
    return { ...item, expected: await galleryVersion(item) };
  }
  const parsed = articleTarget.safeParse(input);
  if (!parsed.success) throw new RequestError('文章路径无效。');
  const { section, id } = parsed.data;
  const entry = await findArticle(request, section, id, branch);
  const { data, body } = articleDraft(readFile(entry), entry.file);
  return { title: data.title, category: data.category, summary: data.summary, tags: data.tags, author: data.author, location: data.location, rating: data.rating, body, expected: entry.sha };
}

const contents = (file, ref) => '/contents/' + file.split('/').map(encodeURIComponent).join('/') + `?ref=${ref}`;
const localDate = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const blobRow = (path, data) => ({ path, mode: '100644', type: 'blob', ...data });
const jsonRow = (name, data) => blobRow(`src/data/${name}.json`, { content: JSON.stringify(data, null, 2) + '\n' });
const defaultCover = 'images/gallery/snowfield-wide.webp';

export async function articleVersion(token, input) {
  const parsed = command.safeParse({ ...input, kind: 'delete-article', expected: '0'.repeat(40) });
  if (!parsed.success) throw new RequestError('文章路径无效。');
  const { section, id } = parsed.data;
  const result = await findArticle((...args) => github(token, repo + args[0], ...args.slice(1)), section, id, branch);
  return { version: result.sha };
}

async function findArticle(request, section, id, ref) {
  for (const suffix of ['md', 'mdx']) {
    const file = `src/content/${section}/${id}.${suffix}`;
    try {
      const asset = await request(contents(file, ref));
      return { ...asset, file };
    } catch (error) {
      if (!(error instanceof RequestError) || error.status !== 404) throw error;
    }
  }
  throw new RequestError('文章已不存在。', 404);
}

export async function mutate(token, input) {
  const parsed = command.safeParse(input);
  if (!parsed.success) throw new RequestError('提交的文字或图片格式不符合要求。');
  const draft = parsed.data;
  const request = (endpoint, method, data) => github(token, repo + endpoint, method, data);
  const { object: { sha: parent } } = await request(`/git/ref/heads/${branch}`);
  const { tree: { sha: baseTree } } = await request(`/git/commits/${parent}`);
  const rows = [];
  const mediaFolder = crypto.randomUUID();
  const root = '/sora/';
  let url = root;

  async function readJson(name) {
    const { content } = await request(contents(`src/data/${name}.json`, parent));
    return JSON.parse(readFile({ content }));
  }

  async function upload(folder, filename, { content, width, height }) {
    const { sha } = await request('/git/blobs', 'POST', { content, encoding: 'base64' });
    const file = `images/${folder}/${mediaFolder}/${filename}.webp`;
    rows.push(blobRow(`public/${file}`, { sha }));
    return { file, width, height };
  }

  async function uploadAll(folder, files) {
    const photos = [];
    for (const [index, file] of files.entries()) photos.push(await upload(folder, String(index + 1), file));
    return photos;
  }

  switch (draft.kind) {
    case 'article':
    case 'edit-article': {
      let original;
      if (draft.kind === 'edit-article') {
        original = await findArticle(request, draft.section, draft.id, parent);
        if (original.sha !== draft.expected) throw new RequestError('有人已修改此记录，请重新打开编辑表单。', 409);
      }
      const previous = original ? articleDraft(readFile(original), original.file).data : {};
      if (!original) {
        let existing;
        try { existing = await findArticle(request, draft.section, draft.id, parent); }
        catch (error) { if (!(error instanceof RequestError) || error.status !== 404) throw error; }
        if (existing) return { url: '/sora/' + draft.section + '/' + draft.id + '/', commit: `https://github.com/sora644/sora/commit/${parent}` };
      }
      const photos = await uploadAll(draft.section, draft.images);
      const data = {
        title: draft.title, date: previous.date ?? localDate(), category: draft.category, summary: draft.summary,
        cover: photos[0]?.file ?? previous.cover ?? defaultCover, coverAlt: photos.length ? '文章配图' : previous.coverAlt ?? '飘雪的蓝色旷野', tags: draft.tags,
        ...(draft.author && { author: draft.author }), ...(draft.location && { location: draft.location }),
        ...(draft.rating !== undefined && { rating: draft.rating }),
      };
      const header = Object.entries(data).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n');
      const photoMarkdown = photos.map(({ file }, index) => `![文章配图 ${index + 1}](../../${file})`).join('\n\n');
      const filename = `src/content/${draft.section}/${draft.id}.md`;
      if (original && original.file !== filename) rows.push(blobRow(original.file, { sha: null }));
      rows.push(blobRow(filename, { content: `---\n${header}\n---\n\n${safeMarkdown(draft.body)}\n\n${photoMarkdown}\n` }));
      url += `${draft.section}/${draft.id}/`;
      break;
    }
    case 'gallery': {
      const saved = await readJson('gallery');
      if (saved.some(({ batchId }) => batchId === draft.id)) return { url: '/sora/gallery/', commit: `https://github.com/sora644/sora/commit/${parent}` };
      const photos = (await uploadAll('gallery', draft.images)).map((photo, index) => ({
        ...photo, title: draft.images.length === 1 ? draft.title : `${draft.title} · ${index + 1}`, description: draft.description, tags: draft.tags, batchId: draft.id,
      }));
      rows.push(jsonRow('gallery', [...photos, ...saved]));
      url += 'gallery/';
      break;
    }
    case 'edit-gallery': {
      const saved = await readJson('gallery');
      const index = saved.findIndex((item) => item.file === draft.file);
      if (index === -1 || await galleryVersion(saved[index]) !== draft.expected) throw new RequestError('有人已修改此图片，请重新打开编辑表单。', 409);
      const replacement = draft.images[0] ? await upload('gallery', 'replacement', draft.images[0]) : {};
      saved[index] = { ...saved[index], ...replacement, title: draft.title, description: draft.description, tags: draft.tags };
      rows.push(jsonRow('gallery', saved));
      url += 'gallery/';
      break;
    }
    case 'home': {
      const saved = await readJson('home');
      const desktop = draft.desktop ? (await upload('home', 'desktop', draft.desktop)).file : saved.desktop;
      const mobile = draft.mobile ? (await upload('home', 'mobile', draft.mobile)).file : saved.mobile;
      rows.push(jsonRow('home', { title: draft.title, subtitle: draft.subtitle, tagline: draft.tagline, desktop, mobile }));
      break;
    }
    case 'about': {
      const saved = await readJson('about');
      const photos = [...saved.images, ...await uploadAll('about', draft.images)];
      rows.push(jsonRow('about', { title: draft.title, body: draft.body, images: photos }));
      url += 'about/';
      break;
    }
    case 'delete-article': {
      const entry = await findArticle(request, draft.section, draft.id, parent);
      if (entry.sha !== draft.expected) throw new RequestError('文章已更新。请刷新后重新确认删除。', 409);
      rows.push(blobRow(entry.file, { sha: null }));
      url += `${draft.section}/`;
      break;
    }
    case 'delete-gallery':
    case 'delete-about-image': {
      const gallery = draft.kind === 'delete-gallery';
      const name = gallery ? 'gallery' : 'about';
      const saved = await readJson(name);
      const photos = gallery ? saved : saved.images;
      const remaining = photos.filter(({ file }) => file !== draft.file);
      if (photos.length === remaining.length) throw new RequestError('图片已从页面移除。', 404);
      rows.push(jsonRow(name, gallery ? remaining : { ...saved, images: remaining }));
      url += `${name}/`;
      break;
    }
  }

  const tree = await request('/git/trees', 'POST', { base_tree: baseTree, tree: rows });
  const commit = await request('/git/commits', 'POST', { message: draft.title ? `发布站点内容：${draft.title}` : '从站点移除内容', tree: tree.sha, parents: [parent] });
  await request(`/git/refs/heads/${branch}`, 'PATCH', { sha: commit.sha, force: false });
  return { commit: commit.html_url, url };
}
