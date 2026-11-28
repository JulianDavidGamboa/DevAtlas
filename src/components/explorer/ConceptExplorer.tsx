// Interactive part of the home page: area and level filters, search and cards.
// Every card is always rendered and the filtered ones are hidden, so the static
// page links the whole catalog for crawlers and for visitors without scripting.
import { useEffect, useRef, useState } from 'react';
import {
  ALL,
  filterConcepts,
  formatResultCount,
  sortConcepts,
  type Area,
  type ConceptSummary,
} from '../../lib/filters';
import { getLevel } from '../../lib/levels';
import AreaFilter from './AreaFilter';
import ConceptCard from './ConceptCard';
import styles from './ConceptExplorer.module.css';
import LevelFilter from './LevelFilter';
import { useThumbnailMotion } from './useThumbnailMotion';
import { useUrlFilters } from './useUrlFilters';

const ALL_LEVELS_INFO = {
  name: 'Todos los niveles',
  description: 'Ordenados de trainee a master. Elige tu nivel para ver solo lo que toca ahora.',
};

interface Props {
  areas: readonly Area[];
  concepts: readonly ConceptSummary[];
}

export default function ConceptExplorer({ areas, concepts }: Props) {
  const [urlFilters, selectFilters] = useUrlFilters(areas.map((area) => area.id));
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const motion = useThumbnailMotion<HTMLUListElement>();

  // Keeps text typed, or restored by the browser, before the page became interactive.
  useEffect(() => {
    const typed = inputRef.current?.value;
    if (typed) setQuery(typed);
  }, []);

  const filters = { ...urlFilters, query };
  const results = filterConcepts(concepts, filters);
  const positions = new Map(results.map((concept, index) => [concept.slug, index]));
  const areaNames = new Map(areas.map((area) => [area.id, area.name]));
  const title = areaNames.get(filters.area) ?? 'Todas las áreas';
  const level = filters.level === ALL ? undefined : getLevel(filters.level);
  const info = level ?? ALL_LEVELS_INFO;

  const clearFilters = () => {
    setQuery('');
    selectFilters({ area: ALL, level: ALL });
    // The button disappears with the empty state, so focus moves to the results.
    titleRef.current?.focus();
  };

  return (
    <div className={styles.explorer} data-explorer>
      <AreaFilter
        areas={areas}
        concepts={concepts}
        filters={filters}
        onSelect={(area) => selectFilters({ area })}
      />

      <div className={styles.results}>
        <div className={styles.toolbar} data-explorer-controls>
          <label className={styles.search}>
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
              aria-label="Buscar concepto"
              placeholder="Buscar concepto…"
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          {/* The cards loop on their own, so they can be stopped (WCAG 2.2.2). */}
          <button
            type="button"
            className={styles.motion}
            onClick={motion.togglePaused}
            data-motion-toggle
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              {motion.paused ? (
                <path d="M7 5l12 7-12 7z" />
              ) : (
                <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
              )}
            </svg>
            {motion.paused ? 'Reanudar' : 'Pausar'} animaciones de tarjetas
          </button>
        </div>

        <div className={styles.heading} data-explorer-filtered>
          <h2 ref={titleRef} className={styles.title} tabIndex={-1} data-results-title>
            {title}
          </h2>
          <p className={styles.count} role="status">
            {formatResultCount(results.length)}
            <span className="visually-hidden">
              {` en ${filters.area === ALL ? 'todas las áreas' : title}, ${
                level ? `nivel ${level.name}` : 'todos los niveles'
              }`}
            </span>
          </p>
        </div>
        {/* Replaces the filtered heading when scripting is off. */}
        <h2 className={styles.title} hidden data-explorer-all>
          Todos los conceptos
        </h2>

        <LevelFilter
          concepts={concepts}
          filters={filters}
          onSelect={(selected) => selectFilters({ level: selected })}
        />

        <div className={styles.info} data-explorer-filtered>
          <span
            className={styles.marker}
            style={{
              background: level ? `var(--color-level-${level.id})` : 'var(--color-ink)',
            }}
            aria-hidden="true"
          />
          <p data-level-info>
            <strong>{info.name}.</strong> {info.description}
          </p>
        </div>

        {results.length === 0 && (
          <div className={styles.empty} data-empty>
            <h3>Aún no hay conceptos con estos filtros</h3>
            <p>
              Prueba con otro nivel o área. El catálogo completo se irá llenando por áreas y
              niveles.
            </p>
            <button type="button" onClick={clearFilters}>
              Quitar filtros
            </button>
          </div>
        )}

        <ul ref={motion.containerRef} className={styles.grid} aria-label="Conceptos">
          {sortConcepts(concepts).map((concept) => {
            const position = positions.get(concept.slug);

            return (
              <ConceptCard
                key={concept.slug}
                concept={concept}
                areaName={areaNames.get(concept.area) ?? concept.area}
                hidden={position === undefined}
                alternate={(position ?? 0) % 2 === 1}
              />
            );
          })}
        </ul>
      </div>
    </div>
  );
}
