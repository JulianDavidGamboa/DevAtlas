import type { CSSProperties } from 'react';
import {
  ALL,
  countByLevel,
  type ConceptSummary,
  type Filters,
  type LevelFilter as Level,
} from '../../lib/filters';
import { LEVELS } from '../../lib/levels';
import FilterCount from './FilterCount';
import styles from './LevelFilter.module.css';

const OPTIONS: readonly { id: Level; name: string; color: string }[] = [
  { id: ALL, name: 'Todos los niveles', color: 'var(--color-ink)' },
  ...LEVELS.map(({ id, name }) => ({ id, name, color: `var(--color-level-${id})` })),
];

interface Props {
  concepts: readonly ConceptSummary[];
  filters: Filters;
  onSelect(level: Level): void;
}

export default function LevelFilter({ concepts, filters, onSelect }: Props) {
  return (
    <div
      className={styles.pills}
      role="group"
      aria-label="Filtrar por seniority"
      data-filter="level"
      data-explorer-controls
    >
      {OPTIONS.map((option) => (
        <button
          key={option.id}
          type="button"
          className={styles.pill}
          style={{ '--level-color': option.color } as CSSProperties}
          aria-pressed={filters.level === option.id}
          onClick={() => onSelect(option.id)}
        >
          <span data-label>{option.name}</span>
          <FilterCount
            count={countByLevel(concepts, filters, option.id)}
            className={styles.count}
          />
        </button>
      ))}
    </div>
  );
}
