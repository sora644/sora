import type { APIRoute } from 'astro';
import { archive, dateISO, entryPath } from '../lib/archive';
import { navigation, path } from '../lib/site';
import { escapeXml, xml } from '../lib/xml';

export const GET: APIRoute = async ({ site, url }) => {
  const absolute = (route: string) => escapeXml(new URL(route, site ?? url).href);
  const pages = ['', ...navigation.map(({ key }) => key + '/')];
  const locations = pages.map((route) => `<url><loc>${absolute(path(route))}</loc></url>`);
  for (const entry of await archive()) {
    locations.push(`<url><loc>${absolute(entryPath(entry))}</loc><lastmod>${dateISO(entry.data.date)}</lastmod></url>`);
  }
  return xml(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${locations.join('\n')}</urlset>`);
};
