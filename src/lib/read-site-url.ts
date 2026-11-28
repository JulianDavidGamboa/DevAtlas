// Used by astro.config.mjs, which runs before Astro loads the env files itself.
import { loadEnv } from 'vite';

/**
 * SITE_URL as a production build of the project in `root` sees it: the
 * environment first, then its env files, the most specific one winning.
 */
export function readSiteUrl(root: string): string | undefined {
  return loadEnv('production', root, 'SITE_URL').SITE_URL;
}
