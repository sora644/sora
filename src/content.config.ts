import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const schema = z.object({
  title: z.string(),
  date: z.coerce.date(),
  category: z.string(),
  summary: z.string(),
  cover: z.string().regex(/^images\//),
  coverAlt: z.string(),
  tags: z.array(z.string()),
  author: z.string().optional(),
  location: z.string().optional(),
  rating: z.number().min(0).max(10).optional(),
});

function archiveCollection(name: string) {
  return defineCollection({
    loader: glob({ pattern: '**/*.{md,mdx}', base: `./src/content/${name}` }),
    schema,
  });
}

export const collections = {
  posts: archiveCollection('posts'),
  books: archiveCollection('books'),
  movies: archiveCollection('movies'),
  moments: archiveCollection('moments'),
};
