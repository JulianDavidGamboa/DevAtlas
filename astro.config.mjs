// @ts-check
import { fileURLToPath } from 'node:url';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import { defineConfig } from 'astro/config';
import { readSiteUrl } from './src/lib/read-site-url.ts';
import { resolveSiteUrl, siteUrlGuard } from './src/lib/site-url.ts';

// SITE_URL comes from the environment, or from a .env file next to this one.
const root = fileURLToPath(new URL('.', import.meta.url));
const siteUrl = resolveSiteUrl(readSiteUrl(root));

export default defineConfig({
  site: siteUrl.url,
  output: 'static',
  // A repeated id in a data file, or two pages with one address, stops the build
  // instead of silently keeping the last one.
  prerenderConflictBehavior: 'error',
  integrations: [react(), mdx(), siteUrlGuard(siteUrl, process.env)],
});
