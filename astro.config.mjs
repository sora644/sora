import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';

const repository = process.env.GITHUB_REPOSITORY;
const [owner, name] = repository?.split('/') ?? [];
const isPagesBuild = process.env.GITHUB_ACTIONS === 'true' && owner && name;

export default defineConfig({
  output: 'static',
  devToolbar: { enabled: false },
  integrations: [mdx()],
  site: process.env.SORA_SITE || (isPagesBuild ? `https://${owner.toLowerCase()}.github.io` : undefined),
  base: process.env.SORA_BASE || (isPagesBuild && name.toLowerCase() !== `${owner.toLowerCase()}.github.io` ? `/${name}` : '/'),
  trailingSlash: 'always',
});
