import { inspect } from 'node:util';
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

  it.each([
    ['devatlas.test', 'start it with http:// or https://'],
    ['ftp://devatlas.test', 'start it with http:// or https://'],
    ['https://user:secret@devatlas.test', 'remove the user name and password'],
    ['https://devatlas.test/app', 'remove the path'],
    ['https://devatlas.test/?a=1', 'remove the query'],
    ['https://devatlas.test/#top', 'remove the fragment'],
  ])('says what is wrong with %j', (value, advice) => {
    expect(() => resolveSiteUrl(value)).toThrow(advice);
  });

  // Build logs are widely readable, so an error must not repeat a secret.
  it.each([
    'https://leak-user:leak-password@devatlas.test',
    'https://leak-token@devatlas.test',
    'https://devatlas.test/?token=leak-query',
    'https://devatlas.test/#leak-fragment',
    'ftp://leak-user:leak-password@devatlas.test',
    'leak-user:leak-password@devatlas.test',
    // These cannot be parsed as an address at all.
    'https://leak-user:leak-password@dev atlas.test',
    'https://devatlas.test:port?token=leak-query',
    'devatlas.test/#leak-fragment',
  ])('keeps the secrets of %j out of the error', (value) => {
    let thrown: unknown;
    try {
      resolveSiteUrl(value);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Error);
    // Everything a log would print, including a cause.
    expect(inspect(thrown)).not.toContain('leak-');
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
