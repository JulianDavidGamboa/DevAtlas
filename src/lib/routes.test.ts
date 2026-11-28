import { describe, expect, it } from 'vitest';
import type { ConceptSummary } from './filters';
import { LEVEL_IDS, type LevelId } from './levels';
import {
  buildRouteSearch,
  buildRoutes,
  DEFAULT_ROUTE_LEVEL,
  EXTRA_STAGE,
  getNextLevel,
  parseRouteLevel,
  routeHref,
} from './routes';

const concept = (slug: string, level: LevelId, area = 'arq'): ConceptSummary => ({
  slug,
  title: slug.toUpperCase(),
  summary: 'Summary',
  area,
  level,
  thumbnail: 'flow',
});

const areas = [{ id: 'arq', name: 'Arquitectura', iconPath: 'M0 0' }];
const concepts = LEVEL_IDS.map((level) => concept(`c-${level}`, level));
const routes = LEVEL_IDS.map((level) => ({
  id: level as string,
  data: {
    summary: `Summary ${level}`,
    outcomes: ['One'],
    recommendation: 'Go.',
    stages: [{ title: 'Stage', description: 'About', concepts: [`c-${level}`] }],
  },
}));

type Input = Parameters<typeof buildRoutes>[0];
const build = (changes: Partial<Input> = {}) =>
  buildRoutes({ routes, concepts, areas, ...changes });
const withStages = (level: LevelId, stages: (typeof routes)[number]['data']['stages']) =>
  routes.map((route) =>
    route.id === level ? { ...route, data: { ...route.data, stages } } : route,
  );

describe('buildRoutes', () => {
  it('returns one route per level, from first to last, with resolved concepts', () => {
    const built = build({ routes: [...routes].reverse() });

    expect(built.map((route) => route.level)).toEqual([...LEVEL_IDS]);
    expect(built[0]!.stages).toEqual([
      {
        title: 'Stage',
        description: 'About',
        concepts: [{ slug: 'c-trainee', title: 'C-TRAINEE', areaName: 'Arquitectura' }],
      },
    ]);
    expect(built[0]!.summary).toBe('Summary trainee');
  });

  it('requires exactly one route per level', () => {
    expect(() => build({ routes: routes.slice(1) })).toThrow(/trainee/);
    expect(() => build({ routes: [...routes, { ...routes[0]!, id: 'expert' }] })).toThrow(
      /expert/,
    );
  });

  it('rejects a stage with a missing concept', () => {
    const broken = withStages('junior', [
      { title: 'Stage', description: 'About', concepts: ['nope'] },
    ]);

    expect(() => build({ routes: broken })).toThrow(/nope/);
  });

  it('rejects a concept of another level', () => {
    const broken = withStages('junior', [
      { title: 'Stage', description: 'About', concepts: ['c-senior'] },
    ]);

    expect(() => build({ routes: broken })).toThrow(/c-senior/);
  });

  it('rejects a concept listed twice', () => {
    const broken = withStages('junior', [
      { title: 'A', description: 'About', concepts: ['c-junior'] },
      { title: 'B', description: 'About', concepts: ['c-junior'] },
    ]);

    expect(() => build({ routes: broken })).toThrow(/twice/);
  });

  it('adds unlisted concepts to a last stage, so a new file needs nothing else', () => {
    const built = build({ concepts: [...concepts, concept('c-new', 'junior')] });
    const junior = built[1]!;

    expect(junior.stages.map((stage) => stage.title)).toEqual(['Stage', EXTRA_STAGE.title]);
    expect(junior.stages[1]!.concepts.map((item) => item.slug)).toEqual(['c-new']);
    expect(built[0]!.stages).toHaveLength(1);
  });
});

describe('route level in the URL', () => {
  it.each([
    ['', DEFAULT_ROUTE_LEVEL],
    ['?nivel=junior', 'junior'],
    ['?nivel=semi', DEFAULT_ROUTE_LEVEL],
  ])('reads "%s"', (search, level) => {
    expect(parseRouteLevel(search)).toBe(level);
  });

  it('writes the level and keeps other parameters', () => {
    expect(buildRouteSearch('?ref=a&nivel=junior', 'master')).toBe('?ref=a&nivel=master');
    expect(buildRouteSearch('?ref=a&nivel=x', undefined)).toBe('?ref=a');
    expect(buildRouteSearch('?nivel=x', undefined)).toBe('');
  });

  it('links to a route', () => {
    expect(routeHref('semisenior')).toBe('/rutas?nivel=semisenior');
  });

  it('knows which level comes next', () => {
    expect(getNextLevel('trainee')).toBe('junior');
    expect(getNextLevel('master')).toBeUndefined();
  });
});
