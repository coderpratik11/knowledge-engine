import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';

// GitHub Pages project sites are served beneath /<repository-name>/.
// The production workflow sets SITE_URL and SITE_BASE_PATH.
const site = process.env.SITE_URL || 'https://coderpratik11.github.io';
const base = process.env.SITE_BASE_PATH || '/knowledge-engine/';

export default defineConfig({
  site,
  base,
  integrations: [mdx(), sitemap()],
  markdown: {
    shikiConfig: { theme: 'github-dark' },
  },
});
