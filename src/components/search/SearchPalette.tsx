// The search box of the site: an ARIA combobox over a list of results grouped by
// kind. Used inline on /buscar and inside the dialog of every other page.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import {
  countByKind,
  filterByKind,
  formatSearchCount,
  getLevelTag,
  moveSelection,
  SEARCH_KINDS,
  searchEntries,
  type KindFilter,
  type SearchEntry,
} from '../../lib/site-search';
import styles from './SearchPalette.module.css';

interface Props {
  entries: readonly SearchEntry[];
  /** Inside the dialog, Escape and a close button dismiss the whole search. */
  variant: 'page' | 'dialog';
  navigate?: (href: string) => void;
  onClose?: () => void;
}

const goTo = (href: string) => window.location.assign(href);

export default function SearchPalette({ entries, variant, navigate = goTo, onClose }: Props) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<KindFilter>('all');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // Only the keyboard scrolls the list: following the pointer would move it away.
  const reveal = useRef(false);

  // Keeps text typed, or restored by the browser, before the page became interactive.
  useEffect(() => {
    const typed = inputRef.current?.value;
    if (typed) setQuery(typed);
  }, []);

  const matches = searchEntries(entries, query);
  const results = filterByKind(matches, kind);
  const selected = Math.min(active, results.length - 1);
  const optionId = (index: number) => `${id}-option-${index}`;

  useEffect(() => {
    if (!reveal.current) return;
    reveal.current = false;
    document.getElementById(optionId(selected))?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const restart = () => {
    setActive(0);
    if (listRef.current) listRef.current.scrollTop = 0;
  };
  const search = (value: string) => {
    setQuery(value);
    restart();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Keys that compose a character belong to the input method.
    if (event.nativeEvent.isComposing) return;

    const target = moveSelection(event.key, selected, results.length);
    if (target !== null) {
      event.preventDefault();
      reveal.current = true;
      setActive(target);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const entry = results[selected];
      if (entry) navigate(entry.href);
    } else if (event.key === 'Escape' && variant === 'page') {
      event.preventDefault();
      search('');
    }
  };

  const open = (event: MouseEvent, href: string) => {
    // Opening a result in another tab or window keeps working.
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

    event.preventDefault();
    navigate(href);
  };

  return (
    <div className={styles.palette} data-variant={variant} role="search">
      <div className={styles.field}>
        <label>
          <svg
            width="20"
            height="20"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="7" cy="7" r="5" />
            <path d="M11 11l3.5 3.5" />
          </svg>
          <span className="visually-hidden">Buscar en Dev Atlas</span>
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls={`${id}-results`}
            aria-activedescendant={results.length > 0 ? optionId(selected) : undefined}
            aria-autocomplete="list"
            placeholder="Busca un concepto, término o ruta…"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="go"
            value={query}
            onChange={(event) => search(event.target.value)}
            onKeyDown={onKeyDown}
          />
        </label>
        {variant === 'dialog' ? (
          <button
            type="button"
            className={styles.close}
            // Starts with the visible text, so voice control can reach it.
            aria-label="Esc: cerrar búsqueda"
            onClick={onClose}
          >
            <kbd>ESC</kbd>
          </button>
        ) : (
          <kbd className={styles.hint} aria-hidden="true">
            ESC
          </kbd>
        )}
      </div>

      <div className={styles.kinds} role="group" aria-label="Filtrar por tipo">
        {[{ id: 'all' as const, name: 'Todo' }, ...SEARCH_KINDS].map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={kind === option.id}
            onClick={() => {
              setKind(option.id);
              restart();
            }}
            data-kind={option.id}
          >
            {option.name} <span>{countByKind(matches, option.id)}</span>
          </button>
        ))}
      </div>

      <div
        ref={listRef}
        id={`${id}-results`}
        className={styles.results}
        role="listbox"
        aria-label="Resultados"
        hidden={results.length === 0}
      >
        {SEARCH_KINDS.map((group) => {
          const items = results.filter((entry) => entry.kind === group.id);
          if (items.length === 0) return null;

          return (
            <div key={group.id} role="group" aria-labelledby={`${id}-${group.id}`}>
              <div id={`${id}-${group.id}`} className={styles.heading} role="presentation">
                {group.heading}
              </div>
              {items.map((entry) => {
                const index = results.indexOf(entry);

                return (
                  <a
                    key={entry.href}
                    id={optionId(index)}
                    className={styles.option}
                    role="option"
                    aria-selected={index === selected}
                    href={entry.href}
                    // The focus stays in the input, which points at the selection.
                    tabIndex={-1}
                    data-result-kind={entry.kind}
                    onClick={(event) => open(event, entry.href)}
                    onMouseMove={() => setActive(index)}
                  >
                    <span className={styles.icon} aria-hidden="true">
                      {entry.title.charAt(0)}
                    </span>
                    <span className={styles.text}>
                      <span className={styles.title} data-result-title="">
                        {entry.title}
                      </span>{' '}
                      <span className={styles.description}>{entry.description}</span>
                    </span>{' '}
                    {entry.level && (
                      <span className={styles.tag}>{getLevelTag(entry.level)}</span>
                    )}
                    <kbd className={styles.enter} aria-hidden="true">
                      ↵
                    </kbd>
                  </a>
                );
              })}
            </div>
          );
        })}
      </div>

      {results.length === 0 && (
        <div className={styles.empty} data-empty="">
          <p>Nada para “{query}”</p>
          <p>
            Prueba con otra palabra, sin tildes, o quita el filtro de tipo. También puedes explorar
            por área en Conceptos.
          </p>
          <a href="/">Ir a Conceptos</a>
        </div>
      )}

      <p className="visually-hidden" role="status">
        {formatSearchCount(results.length)}
      </p>

      <div className={styles.keys} aria-hidden="true">
        <span>↑↓ moverse</span>
        <span>↵ abrir</span>
        <span>{variant === 'dialog' ? 'esc cerrar' : 'esc limpiar'}</span>
      </div>
    </div>
  );
}
