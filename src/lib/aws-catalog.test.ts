import { describe, expect, it } from 'vitest';
import { frontmatter as written } from '../tests/aws-checked-dates.mdx';
import { awsEntry, awsFrontmatter, SYNTHETIC_EXAM } from '../tests/aws-fixtures';
import { buildAwsCatalog, type AwsCatalogInput } from './aws-catalog';
import { awsConceptSchema, type ConceptData } from './content-schema';

const generic = (slug: string, changes: Partial<ConceptData> = {}) => ({
  id: slug,
  data: {
    title: `Genérico ${slug}`,
    slug,
    area: 'arq',
    level: 'junior' as const,
    summary: 'Summary',
    thumbnail: 'flow' as const,
    ...changes,
  },
});

const build = (aws: AwsCatalogInput['aws'], concepts: AwsCatalogInput['concepts'] = []) =>
  buildAwsCatalog({ aws, concepts, exam: SYNTHETIC_EXAM });

const parses = (changes: Record<string, unknown>) =>
  awsConceptSchema.safeParse(awsFrontmatter('a', changes)).success;

const sample = { file: 'a.txt', note: 'Nota', code: 'x' };
const source = (url: string) => ({ title: 'Fuente', url, checked: '2026-12-01' });

describe('awsConceptSchema', () => {
  it('needs no area, and refuses one', () => {
    expect(parses({})).toBe(true);
    expect(parses({ area: 'arq' })).toBe(false);
  });

  it('has no seniority level, and refuses one', () => {
    expect(awsConceptSchema.parse(awsFrontmatter('a'))).not.toHaveProperty('level');
    expect(parses({ level: 'junior' })).toBe(false);
    // The section about what a senior is expected to know goes with it.
    expect(parses({ senior: ['Algo'] })).toBe(false);
  });

  it.each(['skills', 'services', 'sources'])('requires at least one entry in %s', (field) => {
    expect(parses({ [field]: [] })).toBe(false);
    expect(parses({ [field]: undefined })).toBe(false);
  });

  it('requires only the Node.js and Python samples', () => {
    expect(parses({ code: { node: sample, python: sample } })).toBe(true);
    expect(parses({ code: { node: sample, python: sample, java: sample } })).toBe(true);
    expect(parses({ code: { node: sample } })).toBe(false);
    expect(parses({ code: { python: sample } })).toBe(false);
  });

  it.each([
    'https://docs.aws.amazon.com/lambda/latest/dg/welcome.html',
    'https://aws.amazon.com/blogs/containers/post/',
  ])('accepts the official source %s', (url) => {
    expect(parses({ sources: [source(url)] })).toBe(true);
  });

  it.each([
    'http://docs.aws.amazon.com/page.html',
    'https://example.com/aws.amazon.com',
    'https://aws.amazon.com.example.com/',
    'https://notaws.amazon.com/',
    'javascript:alert(1)',
    'not a url',
    // Without both slashes a browser reads these as addresses of this site.
    'https:docs.aws.amazon.com/lambda',
    'https:/docs.aws.amazon.com/lambda',
    'https:\\docs.aws.amazon.com/lambda',
    'https:\\\\docs.aws.amazon.com\\lambda',
    'https://user@docs.aws.amazon.com/lambda',
    'https://user:secret@docs.aws.amazon.com/lambda',
    'https://:secret@docs.aws.amazon.com/lambda',
  ])('rejects the source %s', (url) => {
    expect(parses({ sources: [source(url)] })).toBe(false);
  });

  const checking = (checked: unknown) =>
    awsConceptSchema.safeParse(
      awsFrontmatter('a', { sources: [{ ...source('https://aws.amazon.com/'), checked }] }),
    );

  it('reads a consultation date written in quotes', () => {
    expect(checking(written.quoted).data?.sources[0]!.checked).toEqual(new Date('2026-12-01'));
  });

  // An unquoted date is converted before the schema sees it, and an impossible
  // one rolls over to another day, so only the text of a real date is accepted.
  it('gets unquoted dates already converted from an MDX import', () => {
    expect(written.unquoted).toBe('2026-12-01T00:00:00.000Z');
    expect(written.impossibleUnquoted).toBe('2026-03-02T00:00:00.000Z');
  });

  it.each([
    ['an unquoted date', written.unquoted],
    ['an unquoted impossible date', written.impossibleUnquoted],
    ['a quoted impossible date', written.impossibleQuoted],
    ['the Date of the content loader', new Date('2026-12-01')],
    ['a word', 'ayer'],
  ])('rejects %s, saying how to write it', (_, checked) => {
    expect(checked).toBeDefined();
    expect(checking(checked).error?.message).toContain('in quotes');
  });
});

describe('buildAwsCatalog: publication', () => {
  const stub = { id: 'stub', data: awsConceptSchema.parse(awsFrontmatter('stub')) };

  it('describes the whole exam while there is no concept', () => {
    const catalog = build([]);

    expect(catalog.pages).toEqual([]);
    expect(catalog.concepts).toEqual([]);
    expect(catalog.coverage).toEqual({ covered: 0, total: 4 });
    expect(catalog.domains.map((domain) => [domain.id, domain.weight])).toEqual([
      [1, 60],
      [2, 40],
    ]);
    expect(catalog.domains[0]!.tasks.map((task) => task.skills.length)).toEqual([2, 1]);
  });

  it('leaves a concept with nothing to teach out of everything', () => {
    const catalog = build([stub]);

    expect(catalog.pages).toEqual([]);
    expect(catalog.concepts).toEqual([]);
    expect(catalog.coverage.covered).toBe(0);
  });

  // A learning path is navigation: two stubs must not publish each other.
  it('does not publish a concept for its learning path alone', () => {
    const stubs = ['a', 'b'].map((slug) => ({
      id: slug,
      data: awsConceptSchema.parse(awsFrontmatter(slug, { path: ['a', 'b'] })),
    }));

    expect(build(stubs).pages).toEqual([]);
  });

  it('publishes a concept only with a diagram, whatever else it has', () => {
    const withoutDiagram = awsEntry('a', {
      diagram: undefined,
      algorithms: undefined,
      code: { node: sample, python: sample },
    });
    const catalog = build([withoutDiagram, awsEntry('b')]);

    expect(withoutDiagram.data.quiz).toHaveLength(1);
    expect(catalog.pages.map((page) => page.concept.slug)).toEqual(['b']);
  });

  it('counts each covered skill once', () => {
    const catalog = build([
      awsEntry('a', { skills: ['1.1.1', '1.1.2'] }),
      awsEntry('b', { skills: ['1.1.2', '2.1.1'] }),
    ]);

    expect(catalog.coverage).toEqual({ covered: 3, total: 4 });
  });

  it('places a concept only under the task of its first skill', () => {
    const catalog = build([awsEntry('a', { skills: ['2.1.1', '1.1.1'] })]);
    const placed = catalog.domains.flatMap((domain) =>
      domain.tasks.flatMap((task) => task.concepts.map((concept) => [task.id, concept.slug])),
    );

    expect(placed).toEqual([['2.1', 'a']]);
    expect(catalog.concepts[0]!.domain).toBe(2);
    expect(catalog.pages[0]!.domain).toEqual({ id: 2, name: 'Segundo dominio' });
  });

  it('lists concepts by task, then by order and title', () => {
    const catalog = build([
      awsEntry('c', { skills: ['2.1.1'], order: 1 }),
      awsEntry('a', { title: 'Zeta' }),
      awsEntry('b', { title: 'Alfa' }),
      awsEntry('e', { order: 2 }),
      awsEntry('d', { skills: ['1.2.1'], order: 1 }),
    ]);

    expect(catalog.concepts.map((concept) => concept.slug)).toEqual(['e', 'b', 'a', 'd', 'c']);
    for (const concept of catalog.concepts) expect(concept).not.toHaveProperty('level');
  });
});

describe('buildAwsCatalog: relations', () => {
  const finished = generic('base', { senior: ['x'] });

  it('links the generic concepts it builds on once they have content', () => {
    const catalog = build(
      [awsEntry('a', { buildsOn: ['vacio', 'base'] })],
      [generic('vacio'), finished],
    );

    expect(catalog.pages[0]!.buildsOn).toEqual([{ slug: 'base', title: 'Genérico base' }]);
  });

  it('shows only the published part of a learning path', () => {
    const stub = {
      id: 'stub',
      data: awsConceptSchema.parse(awsFrontmatter('stub')),
    };
    const path = ['stub', 'a', 'b'];
    const catalog = build([stub, awsEntry('a', { path }), awsEntry('b')]);

    expect(catalog.pages.find((page) => page.concept.slug === 'a')!.path).toEqual([
      { slug: 'b', title: 'Concepto AWS b', relation: 'after' },
    ]);
  });

  it.each([
    ['an unknown skill', [awsEntry('a', { skills: ['1.1.1', '9.9.9'] })], /9\.9\.9/],
    ['a file named otherwise', [{ ...awsEntry('a'), id: 'other' }], /other.*"a"/],
    ['a repeated slug', [awsEntry('a'), awsEntry('a')], /duplicate.*"a"/i],
    ['the reserved slug', [awsEntry('simulacro')], /simulacro.*reserved/i],
    ['a missing base concept', [awsEntry('a', { buildsOn: ['nada'] })], /"nada"/],
    ['a missing path target', [awsEntry('a', { path: ['a', 'nada'] })], /"nada"/],
    ['a path without itself', [awsEntry('a', { path: ['b'] }), awsEntry('b')], /include itself/],
    ['an unregistered diagram', [awsEntry('a', { diagram: 'nada' })], /unregistered.*"nada"/],
    [
      'algorithms without a diagram',
      [awsEntry('a', { diagram: undefined, algorithms: ['x'] })],
      /no diagram/,
    ],
  ])('rejects %s', (_case, aws, message) => {
    expect(() => build(aws)).toThrow(message);
  });

  // Progress and quiz results are stored by slug.
  it('rejects a slug already used by a generic concept', () => {
    expect(() => build([awsEntry('base')], [finished])).toThrow(/"base".*both/);
  });

  it('checks relations of unpublished concepts too', () => {
    const data = awsConceptSchema.parse(awsFrontmatter('a', { skills: ['9.9.9'] }));

    expect(() => build([{ id: 'a', data }])).toThrow(/9\.9\.9/);
  });
});
