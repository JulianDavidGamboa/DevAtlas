// One study route per level: stages of concepts, as written in routes.json.
import { failContent } from './content-error';
import type { RouteData } from './content-schema';
import type { Area, ConceptSummary } from './filters';
import { LEVEL_IDS, type LevelId } from './levels';
import { LEVEL_PARAM } from './url-state';

export interface RouteConcept {
  slug: string;
  title: string;
  areaName: string;
}

export interface RouteStage {
  title: string;
  description: string;
  concepts: RouteConcept[];
}

export interface Route {
  level: LevelId;
  /** One line shown in the search results. */
  summary: string;
  /** "Al terminar podrás". */
  outcomes: readonly string[];
  /** Advice shown when the level test recommends this route. */
  recommendation: string;
  /** Replaces the advice when every answer of the test was right. */
  perfectRecommendation?: string | undefined;
  stages: RouteStage[];
}

/** Holds the concepts of a level that no stage lists yet. */
export const EXTRA_STAGE = {
  title: 'Más conceptos',
  description: 'Conceptos de este nivel que todavía no tienen etapa.',
};

export const DEFAULT_ROUTE_LEVEL: LevelId = 'senior';

interface Input {
  routes: readonly { id: string; data: RouteData }[];
  concepts: readonly ConceptSummary[];
  areas: readonly Area[];
}

const isLevel = (value: string | null): value is LevelId =>
  (LEVEL_IDS as readonly (string | null)[]).includes(value);

export function buildRoutes({ routes, concepts, areas }: Input): Route[] {
  const unknown = routes.find((route) => !isLevel(route.id));
  if (unknown) failContent(`route "${unknown.id}" is not a level`);

  const areaNames = new Map(areas.map((area) => [area.id, area.name]));
  const bySlug = new Map(concepts.map((concept) => [concept.slug, concept]));
  const toItem = ({ slug, title, area }: ConceptSummary): RouteConcept => ({
    slug,
    title,
    areaName: areaNames.get(area) ?? area,
  });

  return LEVEL_IDS.map((level) => {
    const found = routes.filter((route) => route.id === level);
    if (found.length !== 1) failContent(`there must be exactly one route for "${level}"`);
    const { stages, summary, outcomes, recommendation, perfectRecommendation } = found[0]!.data;
    const listed = new Set<string>();

    const built = stages.map((stage) => ({
      title: stage.title,
      description: stage.description,
      concepts: stage.concepts.map((slug) => {
        const concept = bySlug.get(slug);
        if (!concept) failContent(`the ${level} route lists missing concept "${slug}"`);
        if (concept.level !== level) {
          failContent(`the ${level} route lists "${slug}", which is ${concept.level}`);
        }
        if (listed.has(slug)) failContent(`the ${level} route lists "${slug}" twice`);
        listed.add(slug);

        return toItem(concept);
      }),
    }));

    // A new concept file shows up in its route without editing anything else.
    const extra = concepts.filter((concept) => concept.level === level && !listed.has(concept.slug));
    if (extra.length > 0) built.push({ ...EXTRA_STAGE, concepts: extra.map(toItem) });

    return {
      level,
      summary,
      outcomes,
      recommendation,
      perfectRecommendation,
      stages: built,
    };
  });
}

export function getNextLevel(level: LevelId): LevelId | undefined {
  return LEVEL_IDS[LEVEL_IDS.indexOf(level) + 1];
}

export function routeHref(level: LevelId): string {
  return `/rutas?${LEVEL_PARAM}=${level}`;
}

/** Id of the section of a route inside the routes page. */
export function routeAnchor(level: LevelId): string {
  return `ruta-${level}`;
}

/** Link for visitors without scripting, who see every route on one page. */
export function routeAnchorHref(level: LevelId): string {
  return `/rutas#${routeAnchor(level)}`;
}

export function parseRouteLevel(search: string): LevelId {
  const value = new URLSearchParams(search).get(LEVEL_PARAM);

  return isLevel(value) ? value : DEFAULT_ROUTE_LEVEL;
}

/** Query string with the level, or without it, keeping unrelated parameters. */
export function buildRouteSearch(currentSearch: string, level: LevelId | undefined): string {
  const params = new URLSearchParams(currentSearch);
  if (level) params.set(LEVEL_PARAM, level);
  else params.delete(LEVEL_PARAM);

  const search = params.toString();

  return search ? `?${search}` : '';
}

/** The query string without a level that does not exist. */
export function getCanonicalRouteSearch(search: string): string {
  const value = new URLSearchParams(search).get(LEVEL_PARAM);

  return value === null || isLevel(value) ? search : buildRouteSearch(search, undefined);
}
