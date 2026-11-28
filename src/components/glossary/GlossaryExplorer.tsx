// Interactive glossary: search, area filter and alphabetical index. The static
// page renders every term, so it stays complete without scripting.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ALL, type Area } from '../../lib/filters';
import {
  countTermsByArea,
  filterTerms,
  formatTermCount,
  getInitial,
  getInitials,
  letterAnchor,
  termAnchor,
  type Term,
} from '../../lib/glossary';
import { getLevel } from '../../lib/levels';
import styles from './GlossaryExplorer.module.css';

interface Props {
  terms: readonly Term[];
  areas: readonly Area[];
}

export default function GlossaryExplorer({ terms, areas }: Props) {
  const [area, setArea] = useState(ALL);
  const [query, setQuery] = useState('');
  /** Term the address asks for, until it is shown. */
  const [target, setTarget] = useState<string>();
  const inputRef = useRef<HTMLInputElement>(null);

  // Keeps text typed, or restored by the browser, before the page became interactive.
  useEffect(() => {
    const typed = inputRef.current?.value;
    if (typed) setQuery(typed);
  }, []);

  useEffect(() => {
    const follow = () => {
      const anchor = window.location.hash.slice(1);
      const found = terms.find((term) => termAnchor(term.id) === anchor);
      if (found) setTarget(found.id);
    };

    follow();
    window.addEventListener('hashchange', follow);
    // Choosing the address already shown changes no hash, but does fire this.
    window.addEventListener('popstate', follow);

    return () => {
      window.removeEventListener('hashchange', follow);
      window.removeEventListener('popstate', follow);
    };
  }, [terms]);

  const results = filterTerms(terms, { area, query });

  useEffect(() => {
    if (!target) return;
    if (!results.some((term) => term.id === target)) {
      setArea(ALL);
      setQuery('');

      return;
    }

    const element = document.getElementById(termAnchor(target));
    element?.focus({ preventScroll: true });
    element?.scrollIntoView({ block: 'center' });
    setTarget(undefined);
    // Runs again once the filters that hid the term are gone.
  }, [target, area, query]);

  const inUse = new Set(results.map((term) => getInitial(term.term)));

  const clear = () => {
    setArea(ALL);
    setQuery('');
    // The button disappears with the empty state, so focus moves to the search.
    inputRef.current?.focus();
  };

  return (
    <div className={styles.glossary}>
      <div className={styles.controls}>
        <label className={styles.search} data-requires-js="">
          <svg
            width="16"
            height="16"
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
          <input
            ref={inputRef}
            type="search"
            aria-label="Buscar término"
            placeholder="Buscar un término…"
            autoComplete="off"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>

        <div
          className={styles.areas}
          role="group"
          aria-label="Filtrar por área"
          data-requires-js=""
        >
          {[{ id: ALL, name: 'Todas' }, ...areas].map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={area === option.id}
              onClick={() => setArea(option.id)}
              data-area={option.id}
            >
              <span>{option.name}</span>{' '}
              <span className={styles.count} data-count="">
                {countTermsByArea(terms, query, option.id)}
              </span>
            </button>
          ))}
        </div>

        <nav className={styles.letters} aria-label="Índice alfabético">
          {getInitials(terms).map((initial) =>
            inUse.has(initial) ? (
              <a key={initial} href={`#${letterAnchor(initial)}`}>
                {initial}
              </a>
            ) : (
              <span key={initial} aria-hidden="true">
                {initial}
              </span>
            ),
          )}
        </nav>

        <p className={styles.total} role="status">
          {formatTermCount(results.length)}
        </p>
      </div>

      {results.length === 0 && (
        <div className={styles.empty} data-empty="" data-requires-js="">
          <h2>No encontramos ese término</h2>
          <p>Prueba con otra palabra o quita el filtro de área.</p>
          <button type="button" onClick={clear}>
            Quitar filtros
          </button>
        </div>
      )}

      <dl className={styles.list}>
        {results.map((term, index) => {
          const initial = getInitial(term.term);
          const previous = results[index - 1];
          const first = !previous || getInitial(previous.term) !== initial;
          const colors = {
            '--level-color': `var(--color-level-${term.level})`,
            '--level-tint': `var(--color-level-${term.level}-tint)`,
          } as CSSProperties;

          return (
            <div
              key={term.id}
              id={first ? letterAnchor(initial) : undefined}
              className={styles.row}
              style={colors}
              data-term={term.id}
              data-letter={first ? initial : undefined}
            >
              <dt>
                <span
                  id={termAnchor(term.id)}
                  className={styles.name}
                  tabIndex={-1}
                  data-term-name=""
                >
                  {term.term}
                </span>{' '}
                <span className={styles.level}>{getLevel(term.level).name}</span>{' '}
                <span className={styles.area}>{term.areaName}</span>
              </dt>
              <dd className={styles.definition}>{term.definition}</dd>
              {term.concept && (
                <dd>
                  <a href={`/conceptos/${term.concept.slug}`}>
                    Ver concepto: {term.concept.title}
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M6 3l5 5-5 5" />
                    </svg>
                  </a>
                </dd>
              )}
            </div>
          );
        })}
      </dl>
    </div>
  );
}
