// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
export default defineConfig({
  // GitHub Pages user site (.github/workflows/deploy.yml); served at the root, so no `base`
  site: 'https://zkil27.github.io',
  integrations: [mdx()],
  // the old work index now lives in the flight; /design and /code are real pages
  redirects: {
    '/work': '/',
  },
  devToolbar: { enabled: false },
});
