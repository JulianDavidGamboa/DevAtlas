// Where SITE_URL comes from: the environment, or the env files of the project.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readSiteUrl } from './read-site-url';

let root: string;
const envFile = (name: string, value: string) =>
  writeFile(join(root, name), `SITE_URL=${value}\n`);

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'dev-atlas-env-'));
  // Whatever the machine running the tests has configured must not leak in.
  vi.stubEnv('SITE_URL', undefined);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

describe('readSiteUrl', () => {
  it('finds nothing without a variable or a file', () => {
    expect(readSiteUrl(root)).toBeUndefined();
  });

  it('reads the .env file of the given folder', async () => {
    await envFile('.env', 'https://from-file.test');

    expect(readSiteUrl(root)).toBe('https://from-file.test');
  });

  it('prefers the environment over the files', async () => {
    await envFile('.env', 'https://from-file.test');
    vi.stubEnv('SITE_URL', 'https://from-environment.test');

    expect(readSiteUrl(root)).toBe('https://from-environment.test');
  });

  it('lets an empty variable override the files', async () => {
    await envFile('.env', 'https://from-file.test');
    vi.stubEnv('SITE_URL', '');

    expect(readSiteUrl(root)).toBe('');
  });

  it('prefers the more specific file, as a production build does', async () => {
    const order = ['.env', '.env.local', '.env.production', '.env.production.local'];

    for (const [index, name] of order.entries()) {
      await envFile(name, `https://file-${index}.test`);

      expect(readSiteUrl(root), name).toBe(`https://file-${index}.test`);
    }
  });

  it('ignores the files of other modes', async () => {
    await envFile('.env.development', 'https://development.test');

    expect(readSiteUrl(root)).toBeUndefined();
  });
});

describe('astro configuration', () => {
  afterEach(() => {
    vi.doUnmock('./read-site-url');
    vi.resetModules();
  });

  /** The configuration of the project, with the given reader of SITE_URL. */
  const loadConfig = async (read: () => string | undefined) => {
    vi.resetModules();
    vi.doMock('./read-site-url', () => ({ readSiteUrl: read }));

    return (await import('../../astro.config.mjs')).default;
  };

  it('builds the site from the value read for the project folder, and guards it', async () => {
    const read = vi.fn(() => 'https://configured.test/');

    const config = await loadConfig(read);

    const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
    expect(read).toHaveBeenCalledExactlyOnceWith(projectRoot);
    expect(config.site).toBe('https://configured.test');
    expect(
      (config.integrations as { name: string }[]).map((integration) => integration.name),
    ).toContain('dev-atlas:site-url');
  });

  /** A build without a site URL, as the guard of the configuration sees it. */
  const buildWithoutSiteUrl = async (ci: string) => {
    vi.stubEnv('CI', ci);
    const config = await loadConfig(() => undefined);
    const guard = (config.integrations as AstroIntegration[]).find(
      (integration) => integration.name === 'dev-atlas:site-url',
    )!;
    const setup = guard.hooks['astro:config:setup'] as unknown as (options: object) => void;
    const warn = vi.fn();

    return { warn, run: () => setup({ command: 'build', logger: { warn } }) };
  };

  it('fails a CI build that has no site URL', async () => {
    const { run } = await buildWithoutSiteUrl('true');

    expect(run).toThrow(/SITE_URL/);
  });

  it('only warns when that build is not in CI', async () => {
    const { run, warn } = await buildWithoutSiteUrl('');

    expect(run).not.toThrow();
    expect(warn).toHaveBeenCalledOnce();
  });
});
