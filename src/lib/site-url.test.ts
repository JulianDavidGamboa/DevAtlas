import { describe, expect, it } from 'vitest';
import { PLACEHOLDER_SITE_URL, resolveSiteUrl, siteUrlGuard } from './site-url';

describe('resolveSiteUrl', () => {
  it.each([undefined, '', '   '])('falls back to a marked placeholder for %j', (value) => {
    expect(resolveSiteUrl(value)).toEqual({ url: PLACEHOLDER_SITE_URL, isPlaceholder: true });
  });

  it('uses a reserved domain as the placeholder, so it cannot belong to anyone', () => {
    // RFC 2606 reserves the .example top level domain.
    expect(new URL(PLACEHOLDER_SITE_URL).hostname.endsWith('.example')).toBe(true);
  });

  it('treats the placeholder written by hand as not configured', () => {
    expect(resolveSiteUrl(`${PLACEHOLDER_SITE_URL}/`).isPlaceholder).toBe(true);
  });

  it.each([
    ['https://devatlas.test', 'https://devatlas.test'],
    ['  https://devatlas.test/  ', 'https://devatlas.test'],
    ['https://WWW.DevAtlas.test', 'https://www.devatlas.test'],
    ['http://127.0.0.1:4173', 'http://127.0.0.1:4173'],
  ])('reduces %j to its origin', (value, url) => {
    expect(resolveSiteUrl(value)).toEqual({ url, isPlaceholder: false });
  });

  it.each([
    'devatlas.test',
    '/rutas',
    'ftp://devatlas.test',
    'https://devatlas.test/app',
    'https://devatlas.test/?a=1',
    'https://devatlas.test/#top',
    'https://user:secret@devatlas.test',
  ])('rejects %j', (value) => {
    expect(() => resolveSiteUrl(value)).toThrow(/SITE_URL/);
  });
});

describe('siteUrlGuard', () => {
  const run = (value: string | undefined, command: string, env: Record<string, string> = {}) => {
    const warnings: string[] = [];
    const guard = siteUrlGuard(resolveSiteUrl(value), env);
    const setup = guard.hooks['astro:config:setup'] as unknown as (options: object) => void;
    setup({ command, logger: { warn: (message: string) => warnings.push(message) } });

    return warnings;
  };

  it('warns when a local build has no site URL', () => {
    const warnings = run(undefined, 'build');

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('SITE_URL');
    expect(warnings[0]).toContain(PLACEHOLDER_SITE_URL);
    expect(warnings[0]).toContain('Do not deploy');
  });

  it.each(['1', 'true'])('fails an automated build without a site URL (CI=%s)', (ci) => {
    expect(() => run(undefined, 'build', { CI: ci })).toThrow(/SITE_URL/);
  });

  it.each(['', '0', 'false'])('only warns when CI is %j', (ci) => {
    expect(run(undefined, 'build', { CI: ci })).toHaveLength(1);
  });

  it.each(['dev', 'preview', 'sync'])('stays quiet for astro %s', (command) => {
    expect(run(undefined, command, { CI: 'true' })).toEqual([]);
  });

  it('stays quiet once the site URL is configured', () => {
    expect(run('https://devatlas.test', 'build', { CI: 'true' })).toEqual([]);
  });
});
