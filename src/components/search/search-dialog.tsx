// The search as a modal dialog over any page. Loaded on first use, together with
// the index, so no page pays for it before it is asked for.
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import {
  SEARCH_INDEX_TIMEOUT_MS,
  SEARCH_INDEX_URL,
  type SearchEntry,
} from '../../lib/site-search';
import styles from './SearchDialog.module.css';
import SearchPalette from './SearchPalette';

const FOCUSABLE = 'input, button, a[href]';

interface Options {
  fetchIndex?: (
    url: string,
    init: { signal: AbortSignal },
  ) => Promise<Pick<Response, 'ok' | 'json'>>;
  navigate?: (href: string) => void;
  /** Aborted when the page stopped waiting: nothing may show up afterwards. */
  signal?: AbortSignal;
}

let index: Promise<SearchEntry[]> | undefined;
let view: { dialog: HTMLDialogElement; root: Root } | undefined;
let opener: HTMLElement | null = null;
/** A new number each time, so the search starts empty. */
let session = 0;

async function requestIndex(fetchIndex: NonNullable<Options['fetchIndex']>) {
  const request = new AbortController();
  // A stalled request has to fail, so that the next attempt asks again.
  const timeout = setTimeout(() => request.abort(), SEARCH_INDEX_TIMEOUT_MS);
  try {
    const response = await fetchIndex(SEARCH_INDEX_URL, { signal: request.signal });
    const data: unknown = response.ok ? await response.json() : undefined;
    if (!Array.isArray(data)) throw new Error('The search index is not available');

    return data as SearchEntry[];
  } finally {
    clearTimeout(timeout);
  }
}

function loadIndex(fetchIndex: NonNullable<Options['fetchIndex']>) {
  index ??= requestIndex(fetchIndex).catch((error: unknown) => {
    // The next attempt asks again.
    index = undefined;
    throw error;
  });

  return index;
}

function close(restoreFocus: boolean) {
  if (!view?.dialog.open) return;

  view.dialog.close();
  if (restoreFocus && opener?.isConnected) opener.focus({ preventScroll: true });
}

/** The browser lets the focus reach its own controls; this keeps it inside. */
function trapTab(dialog: HTMLElement, event: KeyboardEvent) {
  const stops = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) => element.tabIndex >= 0 && !element.closest('[hidden]'),
  );
  const edge = event.shiftKey ? stops[0] : stops.at(-1);
  if (document.activeElement !== edge) return;

  event.preventDefault();
  (event.shiftKey ? stops.at(-1) : stops[0])?.focus();
}

function createView() {
  const dialog = document.createElement('dialog');
  dialog.className = styles.dialog ?? '';
  dialog.setAttribute('aria-label', 'Buscar en Dev Atlas');
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Tab') trapTab(dialog, event);
    if (event.key !== 'Escape') return;

    // Otherwise a search field uses the first Escape to clear itself.
    event.preventDefault();
    close(true);
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close(true);
  });
  // The content covers the dialog, so only the backdrop reaches it directly. A
  // drag that starts or ends inside also clicks the dialog, and must not close it.
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (event) => {
    pressedOutside = event.target === dialog;
  });
  dialog.addEventListener('pointerup', (event) => {
    pressedOutside &&= event.target === dialog;
  });
  dialog.addEventListener('click', (event) => {
    if (pressedOutside && event.target === dialog) close(true);
    pressedOutside = false;
  });
  document.body.append(dialog);

  return { dialog, root: createRoot(dialog) };
}

/** Opens the search, or closes it. Rejects when the index cannot be loaded. */
export async function toggleSearchDialog(
  from: HTMLElement | null,
  { fetchIndex = (url, init) => fetch(url, init), navigate, signal }: Options = {},
): Promise<void> {
  if (view?.dialog.open) {
    close(true);

    return;
  }

  const entries = await loadIndex(fetchIndex);
  if (signal?.aborted) return;

  const { dialog, root } = (view ??= createView());
  const go = navigate ?? ((href: string) => window.location.assign(href));
  opener = from;
  session += 1;
  flushSync(() =>
    root.render(
      <SearchPalette
        key={session}
        entries={entries}
        variant="dialog"
        onClose={() => close(true)}
        navigate={(href) => {
          // The destination takes over the focus.
          close(false);
          go(href);
        }}
      />,
    ),
  );
  dialog.showModal();
  dialog.querySelector('input')?.focus();
}

export function disposeSearchDialog(): void {
  view?.root.unmount();
  view?.dialog.remove();
  view = undefined;
  index = undefined;
}
