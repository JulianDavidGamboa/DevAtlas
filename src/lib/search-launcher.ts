// Opens the site search from any page: Ctrl K, ⌘K and the link of the header.
// It ships with every page, so the search itself loads only when asked for.
import { SEARCH_NAV } from './navigation';

const TRIGGER = '[data-search-trigger]';

interface KeyPress {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat: boolean;
}

export function isSearchShortcut(event: KeyPress): boolean {
  return (
    event.key.toLowerCase() === 'k' &&
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey &&
    !event.repeat
  );
}

/** How long to wait for the search before going to its page instead. */
const OPEN_DEADLINE_MS = 5_000;

interface Options {
  document: Document;
  load: () => Promise<{
    toggleSearchDialog(opener: HTMLElement | null, options: { signal: AbortSignal }): Promise<void>;
  }>;
  navigate: (path: string) => void;
}

export function bindSearchLauncher({ document, load, navigate }: Options): () => void {
  /** The attempt to open the search that is still loading. */
  let pending: AbortController | undefined;

  /** Nothing of the pending attempt may show up afterwards. */
  const cancel = () => {
    pending?.abort();
    pending = undefined;
  };

  const goToSearchPage = () => {
    cancel();
    navigate(SEARCH_NAV.href);
  };

  const open = async (opener: HTMLElement | null) => {
    // The search page already shows the search: no need to cover it.
    const inline = document.querySelector<HTMLInputElement>('[data-search-page] input');
    if (inline) {
      inline.focus();
      inline.select();

      return;
    }
    const attempt = new AbortController();
    const { signal } = attempt;
    // A request that stalls must not leave the search out of reach.
    const deadline = setTimeout(goToSearchPage, OPEN_DEADLINE_MS);
    signal.addEventListener('abort', () => clearTimeout(deadline));
    pending = attempt;
    try {
      const search = await load();
      if (!signal.aborted) await search.toggleSearchDialog(opener, { signal });
    } catch {
      // Offline or an outdated deployment: the search page still works.
      if (!signal.aborted) goToSearchPage();
    } finally {
      clearTimeout(deadline);
      if (pending === attempt) pending = undefined;
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (!isSearchShortcut(event)) return;

    // Otherwise the browser moves to its own search field.
    event.preventDefault();
    // Asking again while it loads means it is taking too long.
    if (pending) goToSearchPage();
    else void open(document.activeElement as HTMLElement | null);
  };

  const onClick = (event: MouseEvent) => {
    const target = event.target as Element | null;
    const link = target?.closest?.<HTMLElement>(TRIGGER);
    if (!link || event.defaultPrevented || event.button !== 0) return;
    // Opening the link in another tab or window keeps working.
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    // On a second click while it loads, the link does its own job.
    if (pending) return cancel();

    event.preventDefault();
    void open(link);
  };

  for (const link of document.querySelectorAll(TRIGGER)) {
    link.setAttribute('aria-haspopup', 'dialog');
  }
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('click', onClick);

  return () => {
    cancel();
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('click', onClick);
  };
}
