// The public address of the site comes from one value, SITE_URL. Canonical
// links, social cards, the sitemap and robots.txt are all built from it.
//
// astro.config.mjs imports this file before the build starts, so it must not
// import other modules of the project.
import type { AstroIntegration } from 'astro';

/**
 * Stands in while SITE_URL is not set. The `.example` domain is reserved
 * (RFC 2606): it can never point to somebody's real site.
 */
export const PLACEHOLDER_SITE_URL = 'https://site-url-not-configured.example';

export interface SiteUrl {
  /** Origin of the site, without a trailing slash. */
  url: string;
  isPlaceholder: boolean;
}

export function resolveSiteUrl(value: string | undefined): SiteUrl {
  const text = value?.trim();
  if (!text) return { url: PLACEHOLDER_SITE_URL, isPlaceholder: true };

  const invalid = () =>
    new Error(
      `Invalid SITE_URL "${text}": use only the origin of the site, such as ` +
        `"${PLACEHOLDER_SITE_URL}" with your own domain.`,
    );
  let parsed: URL;
  try {
    parsed = new URL(text);
  } catch {
    throw invalid();
  }
  // Every link of the site starts at the root, so a subfolder would break them.
  const isOrigin =
    ['http:', 'https:'].includes(parsed.protocol) &&
    parsed.pathname === '/' &&
    !parsed.search &&
    !parsed.hash &&
    !parsed.username &&
    !parsed.password;
  if (!isOrigin) throw invalid();

  return { url: parsed.origin, isPlaceholder: parsed.origin === PLACEHOLDER_SITE_URL };
}

const isSet = (value: string | undefined) =>
  value !== undefined && !['', '0', 'false'].includes(value);

/**
 * Keeps a build without a real address from going unnoticed: it warns on a
 * developer machine and fails where `CI` is set, as hosting services do.
 */
export function siteUrlGuard(
  siteUrl: SiteUrl,
  env: Record<string, string | undefined>,
): AstroIntegration {
  return {
    name: 'dev-atlas:site-url',
    hooks: {
      'astro:config:setup': ({ command, logger }) => {
        if (command !== 'build' || !siteUrl.isPlaceholder) return;

        const problem =
          'SITE_URL is not set, so canonical links, social cards, sitemap.xml and robots.txt ' +
          `would point to the placeholder ${siteUrl.url}.`;
        if (isSet(env.CI)) {
          throw new Error(`${problem} Set SITE_URL to the address of the site (see README.md).`);
        }
        logger.warn(`${problem} Do not deploy this build; set SITE_URL (see README.md).`);
      },
    },
  };
}
