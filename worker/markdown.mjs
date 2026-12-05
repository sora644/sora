import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkStringify from 'remark-stringify';
import { parse } from 'yaml';

const parser = unified().use(remarkParse).use(remarkStringify);

function allowedUrl(url, image) {
  // Drop invisible whitespace before checking schemes. The parser has already decoded Markdown entities.
  const value = url.trim().replace(/[\u0000-\u0020\u007f]/g, '');
  if (value.startsWith('//') || value.includes('\\')) return false;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) return true;
  return !image && /^(https?:|mailto:)/i.test(value);
}

function clean(node) {
  if (node.type === 'html') return { type: 'text', value: node.value };
  if (['link', 'image', 'definition'].includes(node.type) && !allowedUrl(node.url, node.type !== 'link')) {
    return { type: 'text', value: node.alt ?? node.children?.map((child) => child.value ?? '').join('') ?? '' };
  }
  if (node.children) node.children = node.children.map(clean);
  return node;
}

export function safeMarkdown(input) {
  return parser.stringify(clean(parser.parse(input)));
}

export function articleDraft(source, file) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) throw new Error('文章缺少元数据。');
  const data = parse(match[1], { maxAliasCount: 0 });
  let body = match[2].trim();
  if (file.endsWith('.mdx')) {
    body = body.replace(/^import\s+\{\s*path\s*\}\s+from\s+['"][^'"]+['"];?\s*$/m, '');
    body = body.replace(/<figure>\s*<img\s+src=\{path\(['"](images\/[\w/.-]+)['"]\)\}\s+alt="([^"]*)"[^>]*\/?>\s*<figcaption>([^<]*)<\/figcaption>\s*<\/figure>/g,
      (_whole, image, alt, caption) => `![${alt.replace(/[\[\]]/g, '')}](../../${image})\n\n${caption}`);
  }
  return { data, body: safeMarkdown(body) };
}
