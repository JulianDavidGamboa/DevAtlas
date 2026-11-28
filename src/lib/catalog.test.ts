import { describe, expect, it } from 'vitest';
import { buildCatalog, buildConceptPages, type CatalogInput } from './catalog';
import type { ConceptData } from './content-schema';

const area = (id: string, order: number) => ({
  id,
  data: { name: id.toUpperCase(), iconPath: 'M0 0', order },
});

const entry = (slug: string, changes: Partial<ConceptData> = {}) => ({
  id: slug,
  data: {
    title: slug,
    slug,
    area: 'arq',
    level: 'junior' as const,
    summary: 'Summary',
    thumbnail: 'flow' as const,
    ...changes,
  },
});

const term = (concept: string | null, areaId = 'arq') => ({
  id: 'term',
  data: {
    term: 'Term',
    area: areaId,
    level: 'junior' as const,
    definition: 'Definition',
    concept,
  },
});

const input = (changes: Partial<CatalogInput> = {}): CatalogInput => ({
  areas: [area('db', 2), area('arq', 1)],
  concepts: [entry('b', { level: 'senior' }), entry('a', { level: 'trainee' })],
  ...changes,
});

describe('buildCatalog', () => {
  it('orders areas by their order field', () => {
    expect(buildCatalog(input()).areas).toEqual([
      { id: 'arq', name: 'ARQ', iconPath: 'M0 0' },
      { id: 'db', name: 'DB', iconPath: 'M0 0' },
    ]);
  });

  it('returns sorted card summaries without the heavy fields', () => {
    const concepts = [entry('b', { level: 'senior', senior: ['x'] }), entry('a', { order: 1 })];

    expect(buildCatalog(input({ concepts })).concepts).toEqual([
      {
        slug: 'a',
        title: 'a',
        summary: 'Summary',
        area: 'arq',
        level: 'junior',
        thumbnail: 'flow',
        order: 1,
      },
      {
        slug: 'b',
        title: 'b',
        summary: 'Summary',
        area: 'arq',
        level: 'senior',
        thumbnail: 'flow',
      },
    ]);
  });

  it('rejects a file whose name differs from its slug', () => {
    const concepts = [{ ...entry('a'), id: 'other-name' }];

    expect(() => buildCatalog(input({ concepts }))).toThrow(/other-name.*"a"/);
  });

  it('rejects repeated slugs', () => {
    expect(() => buildCatalog(input({ concepts: [entry('a'), entry('a')] }))).toThrow(
      /duplicate.*"a"/i,
    );
  });

  it('rejects a concept in an unknown area', () => {
    const concepts = [entry('a', { area: 'nope' })];

    expect(() => buildCatalog(input({ concepts }))).toThrow(/"a".*area "nope"/);
  });

  it('reserves the area id used by the "every area" filter', () => {
    expect(() => buildCatalog(input({ areas: [area('all', 1), area('arq', 2)] }))).toThrow(
      /"all"/,
    );
  });

  it('rejects a learning path that points to a missing concept', () => {
    const concepts = [entry('a', { path: ['ghost'] })];

    expect(() => buildCatalog(input({ concepts }))).toThrow(/"a".*"ghost"/);
  });

  it('accepts glossary terms that point to existing concepts', () => {
    expect(() => buildCatalog(input({ glossary: [term('a'), term(null)] }))).not.toThrow();
  });

  it('rejects a glossary term with a missing concept or area', () => {
    expect(() => buildCatalog(input({ glossary: [term('ghost')] }))).toThrow(/"ghost"/);
    expect(() => buildCatalog(input({ glossary: [term(null, 'nope')] }))).toThrow(/"nope"/);
  });
});

describe('buildCatalog: diagrams and learning paths', () => {
  const step = { title: 'Uno', text: 'Texto', watch: 'Mira', delta: '1' };
  const steps = [step, step, step, step, step];
  const algorithms = ['round-robin', 'least-connections', 'ip-hash'];
  const withDiagram = (changes: Partial<ConceptData> = {}) =>
    input({
      concepts: [entry('a', { diagram: 'load-balancer', algorithms, steps, ...changes })],
    });

  it('accepts a concept that matches its diagram', () => {
    expect(() => buildCatalog(withDiagram())).not.toThrow();
  });

  it('rejects a diagram that is not registered', () => {
    expect(() => buildCatalog(withDiagram({ diagram: 'ghost' }))).toThrow(/"a".*diagram "ghost"/);
  });

  it('rejects an algorithm the diagram does not have', () => {
    expect(() => buildCatalog(withDiagram({ algorithms: ['random'] }))).toThrow(/"a".*"random"/);
  });

  it('rejects algorithms without a diagram', () => {
    const concepts = [entry('a', { algorithms })];

    expect(() => buildCatalog(input({ concepts }))).toThrow(/"a".*algorithms.*diagram/);
  });

  it.each([[undefined], [steps.slice(1)]])('requires one guide step per diagram step', (guide) => {
    expect(() => buildCatalog(withDiagram({ steps: guide }))).toThrow(/"a".*5 steps/);
  });

  it('rejects texts and examples for an algorithm the concept does not offer', () => {
    const variant = { ...step, byAlgorithm: { random: { text: 'x' } } };

    expect(() => buildCatalog(withDiagram({ steps: [variant, ...steps.slice(1)] }))).toThrow(
      /"a".*"random"/,
    );
    expect(() =>
      buildCatalog(withDiagram({ examples: [{ algorithm: 'random', lang: 'nginx', code: 'x' }] })),
    ).toThrow(/"a".*"random"/);
  });

  it('accepts some of the algorithms when they keep the default and the order', () => {
    expect(() =>
      buildCatalog(withDiagram({ algorithms: ['round-robin', 'ip-hash'] })),
    ).not.toThrow();
  });

  it.each([
    ['leaves out the default', ['least-connections', 'ip-hash'], /"a".*default "round-robin"/],
    ['changes the order', ['round-robin', 'ip-hash', 'least-connections'], /"a".*order/],
    ['starts with another one', ['ip-hash', 'round-robin'], /"a".*order/],
    ['repeats one', ['round-robin', 'round-robin'], /"a".*twice/],
    ['is empty', [], /"a".*list the algorithms/],
    ['is missing', undefined, /"a".*list the algorithms/],
  ])('rejects an algorithm list that %s', (_case, list, message) => {
    expect(() => buildCatalog(withDiagram({ algorithms: list }))).toThrow(message);
  });

  it('asks for no list when no step of the diagram follows the choice', () => {
    const changes = { diagram: 'load-balancer-overview', algorithms: undefined, steps: [step] };

    expect(() => buildCatalog(withDiagram(changes))).not.toThrow();
  });

  const example = (algorithm?: string) => ({ algorithm, lang: 'nginx', code: 'x' });

  it.each([
    [['ip-hash'], 'round-robin'],
    [['round-robin', 'ip-hash'], 'least-connections'],
    [['round-robin', 'least-connections'], 'ip-hash'],
  ])('rejects examples tied only to %j, which leave out %s', (tied, missing) => {
    expect(() => buildCatalog(withDiagram({ examples: tied.map(example) }))).toThrow(
      new RegExp(`"a".*example.*"${missing}"`),
    );
  });

  it.each([
    ['every offered algorithm', algorithms],
    ['some of them and a fallback tied to none', ['ip-hash', undefined]],
    ['only the fallback', [undefined]],
  ])('accepts examples for %s', (_case, tied) => {
    expect(() => buildCatalog(withDiagram({ examples: tied.map(example) }))).not.toThrow();
  });

  it('asks for examples only of the algorithms the concept offers', () => {
    const offered = ['round-robin', 'ip-hash'];
    const changes = { algorithms: offered, examples: offered.map(example) };

    expect(() => buildCatalog(withDiagram(changes))).not.toThrow();
  });

  it('requires a learning path to include the concept itself, to place it', () => {
    const concepts = [entry('a', { path: ['b'] }), entry('b')];

    expect(() => buildCatalog(input({ concepts }))).toThrow(/path of "a".*itself/);
  });
});

describe('buildConceptPages', () => {
  const concepts = [
    entry('a', { title: 'A', level: 'trainee', path: ['a', 'b'] }),
    entry('b', { title: 'B', level: 'senior', path: ['a', 'b', 'c'] }),
    entry('c', { title: 'C', level: 'master', area: 'db' }),
  ];
  const pages = () => buildConceptPages(input({ concepts }));

  it('makes one page per concept, with all of its content and its area', () => {
    expect(pages().map((page) => [page.concept.slug, page.area.name])).toEqual([
      ['a', 'ARQ'],
      ['b', 'ARQ'],
      ['c', 'DB'],
    ]);
    expect(pages()[1]!.concept).toBe(concepts[1]!.data);
  });

  it('places the other concepts of the path before or after it', () => {
    expect(pages()[1]!.path).toEqual([
      { slug: 'a', title: 'A', level: 'trainee', relation: 'before' },
      { slug: 'c', title: 'C', level: 'master', relation: 'after' },
    ]);
    expect(pages()[0]!.path.map((item) => item.relation)).toEqual(['after']);
    expect(pages()[2]!.path).toEqual([]);
  });

  it('applies the same checks as the catalog', () => {
    const broken = [entry('a', { area: 'nope' })];

    expect(() => buildConceptPages(input({ concepts: broken }))).toThrow(/nope/);
  });
});
