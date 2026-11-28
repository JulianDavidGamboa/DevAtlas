// The query string as React state, for views that keep their choices in the URL.
import { useSyncExternalStore } from 'react';

/** `popstate` does not fire for our own history writes. */
const URL_CHANGE_EVENT = 'dev-atlas:url-change';

function subscribe(listener: () => void) {
  window.addEventListener('popstate', listener);
  window.addEventListener(URL_CHANGE_EVENT, listener);

  return () => {
    window.removeEventListener('popstate', listener);
    window.removeEventListener(URL_CHANGE_EVENT, listener);
  };
}

const readSearch = () => window.location.search;
/** The static page is rendered without parameters. */
const readServerSearch = () => '';

export function useLocationSearch(): string {
  return useSyncExternalStore(subscribe, readSearch, readServerSearch);
}

export function writeLocationSearch(search: string, mode: 'pushState' | 'replaceState') {
  const { pathname, hash } = window.location;
  window.history[mode](window.history.state, '', `${pathname}${search}${hash}`);
  window.dispatchEvent(new Event(URL_CHANGE_EVENT));
}
