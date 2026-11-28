// What the real file loader does with the project configuration when a data
// file breaks a rule that the collections cannot see afterwards.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { file } from 'astro/loaders';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import astroConfig from '../../astro.config.mjs';

let directory: string;

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'dev-atlas-content-'));
});

afterAll(() => rm(directory, { recursive: true, force: true }));

async function load(items: object[]) {
  await writeFile(join(directory, 'items.json'), JSON.stringify(items));
  const store = { clear: vi.fn(), set: vi.fn() };
  const context = {
    collection: 'items',
    config: {
      root: pathToFileURL(`${directory}/`),
      // Astro's own default only warns, and the last entry silently wins.
      prerenderConflictBehavior: astroConfig.prerenderConflictBehavior ?? 'warn',
    },
    logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    parseData: async ({ data }: { data: unknown }) => data,
    store,
  };
  await file('items.json').load(context as never);

  return store;
}

describe('data file collections', () => {
  it('stops the build on a duplicate id', async () => {
    await expect(load([{ id: 'api' }, { id: 'api' }])).rejects.toThrow(/api/);
  });

  it('loads entries with their own ids', async () => {
    const store = await load([{ id: 'api' }, { id: 'cdn' }]);

    expect(store.set).toHaveBeenCalledTimes(2);
  });
});
