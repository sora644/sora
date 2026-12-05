import { getCollection, type CollectionEntry } from 'astro:content';
import { path, sections } from './site';

export type ArchiveKey = (typeof sections)[number]['key'];
export type Entry = CollectionEntry<ArchiveKey>;

export async function archive() {
  const groups = await Promise.all(sections.map(({ key }) => getCollection(key)));
  return groups.flat().sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

export function entryPath(entry: Entry) {
  return path(`${entry.collection}/${entry.id}/`);
}

export function dateISO(date: Date) {
  return date.toISOString().slice(0, 10);
}
