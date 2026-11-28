// The URL is the single source of truth for the area and level filters.
import { useEffect } from 'react';
import {
  FILTERS_PENDING_ATTRIBUTE,
  buildFilterSearch,
  hasFilterParams,
  parseFilterSearch,
  type UrlFilters,
} from '../../lib/url-state';
import { useLocationSearch, writeLocationSearch } from '../shared/location-search';

export function useUrlFilters(areaIds: readonly string[]) {
  const search = useLocationSearch();
  const filters = parseFilterSearch(search, areaIds);
  const canonical = hasFilterParams(search) ? buildFilterSearch(search, filters) : search;

  useEffect(() => {
    // During hydration the first render still shows the server defaults.
    if (search !== window.location.search) return;

    if (canonical !== search) {
      writeLocationSearch(canonical, 'replaceState');
    } else {
      document.documentElement.removeAttribute(FILTERS_PENDING_ATTRIBUTE);
    }
  }, [search, canonical]);

  /** Applies a filter change as a new history entry. */
  const select = (changes: Partial<UrlFilters>) => {
    const current = parseFilterSearch(window.location.search, areaIds);
    const next = { ...current, ...changes };
    if (next.area === current.area && next.level === current.level) return;

    writeLocationSearch(buildFilterSearch(window.location.search, next), 'pushState');
  };

  return [filters, select] as const;
}
