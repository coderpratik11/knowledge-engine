import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';

const site =
  process.env.SITE_URL || 'https://coderpratik11.github.io';

const configuredBase =
  process.env.SITE_BASE_PATH || '/knowledge-engine/';

const base = configuredBase.endsWith('/')
  ? configuredBase
  : `${configuredBase}/`;

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  integrations: [mdx(), sitemap()],
  markdown: {
    shikiConfig: { theme: 'github-dark' },
  },
});