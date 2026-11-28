// The URL is the single source of truth for the selected route: ?nivel=junior
import { useEffect } from 'react';
import type { LevelId } from '../../lib/levels';
import { buildRouteSearch, getCanonicalRouteSearch, parseRouteLevel } from '../../lib/routes';
import { FILTERS_PENDING_ATTRIBUTE } from '../../lib/url-state';
import { useLocationSearch, writeLocationSearch } from '../shared/location-search';

export function useRouteLevel() {
  const search = useLocationSearch();
  const level = parseRouteLevel(search);

  useEffect(() => {
    // During hydration the first render still shows the server default.
    if (search !== window.location.search) return;

    const canonical = getCanonicalRouteSearch(search);
    if (canonical !== search) {
      writeLocationSearch(canonical, 'replaceState');
    } else {
      document.documentElement.removeAttribute(FILTERS_PENDING_ATTRIBUTE);
    }
  }, [search]);

  const select = (next: LevelId) => {
    const { search: current } = window.location;
    if (next === parseRouteLevel(current)) return;

    writeLocationSearch(buildRouteSearch(current, next), 'pushState');
  };

  return [level, select] as const;
}
