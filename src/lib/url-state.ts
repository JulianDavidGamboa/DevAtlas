// The area and level filters are shareable through the URL: ?area=arq&nivel=senior
import { ALL, DEFAULT_AREA, type Filters, type LevelFilter } from './filters';
import { LEVEL_IDS } from './levels';

const AREA_PARAM = 'area';
export const LEVEL_PARAM = 'nivel';

/** Shared with src/scripts/filters-pending.js, which cannot import it. */
export const FILTERS_PENDING_ATTRIBUTE = 'data-filters-pending';
/** Shared with src/scripts/explorer-fallback.js, which cannot import it. */
export const EXPLORER_FAILED_ATTRIBUTE = 'data-explorer-failed';

export type UrlFilters = Pick<Filters, 'area' | 'level'>;

const isLevelFilter = (value: string | null): value is LevelFilter =>
  value === ALL || (LEVEL_IDS as readonly (string | null)[]).includes(value);

/** Missing or unknown values fall back to the defaults. */
export function parseFilterSearch(search: string, areaIds: readonly string[]): UrlFilters {
  const params = new URLSearchParams(search);
  const area = params.get(AREA_PARAM);
  const level = params.get(LEVEL_PARAM);

  return {
    area: area !== null && (area === ALL || areaIds.includes(area)) ? area : DEFAULT_AREA,
    level: isLevelFilter(level) ? level : ALL,
  };
}

/**
 * Query string for the given filters, keeping unrelated parameters. The default
 * view has a clean URL; otherwise the area is always written.
 */
export function buildFilterSearch(currentSearch: string, { area, level }: UrlFilters): string {
  const params = new URLSearchParams(currentSearch);
  params.delete(AREA_PARAM);
  params.delete(LEVEL_PARAM);

  if (area !== DEFAULT_AREA || level !== ALL) params.set(AREA_PARAM, area);
  if (level !== ALL) params.set(LEVEL_PARAM, level);

  const search = params.toString();

  return search ? `?${search}` : '';
}

/** Whether the query string carries any filter parameter, valid or not. */
export function hasFilterParams(search: string): boolean {
  const params = new URLSearchParams(search);

  return params.has(AREA_PARAM) || params.has(LEVEL_PARAM);
}
