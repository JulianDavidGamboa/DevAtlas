// One route: its stages of concepts, and the summary with the progress.
import type { CSSProperties } from 'react';
import { getLevel, type LevelId } from '../../lib/levels';
import { getRouteProgress } from '../../lib/route-progress';
import { getNextLevel, routeAnchor, type Route } from '../../lib/routes';
import styles from './RoutePanel.module.css';

interface Props {
  route: Route;
  hidden: boolean;
  done: ReadonlySet<string>;
  style: CSSProperties;
  onMark(slug: string, value: boolean): void;
  onContinue(level: LevelId): void;
}

export default function RoutePanel({ route, hidden, done, style, onMark, onContinue }: Props) {
  const level = getLevel(route.level);
  const progress = getRouteProgress(route, done);
  const next = getNextLevel(route.level);
  const id = routeAnchor(route.level);

  return (
    <section
      id={id}
      className={styles.panel}
      style={style}
      hidden={hidden}
      aria-labelledby={`${id}-title`}
      data-route-panel={route.level}
    >
      <div className={styles.timeline}>
        <h2 id={`${id}-title`} className="visually-hidden" data-route-title="">
          Ruta {level.name}
        </h2>
        <ol className={styles.stages}>
          {route.stages.map((stage, index) => (
            <li key={stage.title} className={styles.stage}>
              <div className={styles.head}>
                <span className={styles.number} aria-hidden="true">
                  {index + 1}
                </span>
                <span className={styles.eyebrow}>Etapa {index + 1}</span>
                <h3>{stage.title}</h3>
                <p>{stage.description}</p>
              </div>
              <ul className={styles.concepts}>
                {stage.concepts.map((concept) => {
                  const checked = done.has(concept.slug);

                  return (
                    <li key={concept.slug} className={styles.item} data-done={checked || undefined}>
                      <div className={styles.row}>
                        <label className={styles.check} data-requires-js="">
                          <input
                            type="checkbox"
                            aria-label={`Visto: ${concept.title}`}
                            checked={checked}
                            onChange={(event) => onMark(concept.slug, event.target.checked)}
                            data-concept={concept.slug}
                          />
                        </label>
                        <a href={`/conceptos/${concept.slug}`}>
                          <span className={styles.title}>{concept.title}</span>{' '}
                          <span className={styles.area}>{concept.areaName}</span>
                        </a>
                        <svg
                          width="16"
                          height="16"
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
                      </div>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ol>
      </div>

      <div className={styles.side}>
        <div className={styles.summary}>
          <span className={styles.badge}>{level.name}</span>
          <p>{level.description}</p>
          <div className={styles.progress} data-requires-js="">
            <div className={styles.progressLabel}>
              <span>Tu avance</span>
              <span data-progress-count="">{`${progress.seen} / ${progress.total}`}</span>
            </div>
            <div
              className={styles.bar}
              role="progressbar"
              aria-label="Avance en la ruta"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress.percent}
              aria-valuetext={`${progress.seen} de ${progress.total} conceptos vistos`}
            >
              <div style={{ width: `${progress.percent}%` }} />
            </div>
          </div>
        </div>

        {/* Always present, so screen readers hear the result when it appears. */}
        <div className={styles.completion} role="status" data-completion="">
          {progress.complete && (
            <>
              <strong>Completaste la ruta {level.name}</strong>
              <span>
                {next
                  ? `Marcaste sus ${progress.total} conceptos. Comprueba abajo lo que ya deberías poder hacer y sigue con el siguiente nivel.`
                  : `Marcaste sus ${progress.total} conceptos. Era la última ruta: comprueba abajo lo que ya deberías poder hacer.`}
              </span>
            </>
          )}
        </div>

        <div className={styles.outcomes}>
          <h3>Al terminar podrás</h3>
          <ul>
            {route.outcomes.map((outcome) => (
              <li key={outcome}>{outcome}</li>
            ))}
          </ul>
        </div>

        {next && (
          <button
            type="button"
            className={styles.next}
            onClick={() => onContinue(next)}
            data-next=""
            data-requires-js=""
          >
            Seguir con {getLevel(next).name}
          </button>
        )}
      </div>
    </section>
  );
}
