import { ALL, countByArea, type Area, type ConceptSummary, type Filters } from '../../lib/filters';
import styles from './AreaFilter.module.css';
import FilterCount from './FilterCount';

const ALL_AREAS: Area = {
  id: ALL,
  name: 'Todas las áreas',
  iconPath: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
};

interface Props {
  areas: readonly Area[];
  concepts: readonly ConceptSummary[];
  filters: Filters;
  onSelect(area: string): void;
}

export default function AreaFilter({ areas, concepts, filters, onSelect }: Props) {
  return (
    <div className={styles.sidebar} data-explorer-controls>
      <h2 className={styles.heading} id="area-filter-heading">
        Áreas
      </h2>
      <div role="group" aria-labelledby="area-filter-heading" data-filter="area">
        <ul className={styles.list}>
          {[ALL_AREAS, ...areas].map((area) => (
            <li key={area.id}>
              <button
                type="button"
                className={styles.area}
                aria-pressed={filters.area === area.id}
                onClick={() => onSelect(area.id)}
              >
                <svg
                  className={styles.icon}
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={area.iconPath} />
                </svg>
                <span className={styles.name} data-label>
                  {area.name}
                </span>
                <FilterCount
                  count={countByArea(concepts, filters, area.id)}
                  className={styles.count}
                />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
