import type { APIRoute } from 'astro';
import { archive, entryPath } from '../lib/archive';
import { name, path, tagline } from '../lib/site';
import { escapeXml, xml } from '../lib/xml';

export const GET: APIRoute = async ({ site, url }) => {
  const absolute = (route: string) => escapeXml(new URL(route, site ?? url).href);
  const items = (await archive()).map((entry) => {
    const link = absolute(entryPath(entry));
    return `<item><title>${escapeXml(entry.data.title)}</title><link>${link}</link><guid>${link}</guid><description>${escapeXml(entry.data.summary)}</description><pubDate>${entry.data.date.toUTCString()}</pubDate></item>`;
  });
  return xml(`<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${escapeXml(name)}</title><description>${escapeXml(tagline)}</description><link>${absolute(path())}</link><language>zh-CN</language><atom:link href="${absolute(path('rss.xml'))}" rel="self" type="application/rss+xml"/>${items.join('\n')}</channel></rss>`, 'application/rss+xml');
};
