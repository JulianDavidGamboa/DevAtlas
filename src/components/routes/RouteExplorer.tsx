// Interactive part of the routes page. Every route is always rendered and the
// others are hidden, so the static page links the whole catalog for crawlers and
// for visitors without scripting.
import { useRef, useState, type CSSProperties } from 'react';
import { getLevel, type LevelId } from '../../lib/levels';
import { getRouteProgress } from '../../lib/route-progress';
import type { Route } from '../../lib/routes';
import styles from './RouteExplorer.module.css';
import RoutePanel from './RoutePanel';
import { useRouteLevel } from './useRouteLevel';
import { useRouteProgress } from './useRouteProgress';

const levelColor = (level: LevelId) =>
  ({ '--level-color': `var(--color-level-${level})` }) as CSSProperties;

export default function RouteExplorer({ routes }: { routes: readonly Route[] }) {
  const [selected, select] = useRouteLevel();
  const [done, mark] = useRouteProgress();
  const [announcement, setAnnouncement] = useState('');
  const buttons = useRef(new Map<LevelId, HTMLButtonElement>());
  const seen = new Set(done);

  const toggle = (route: Route, slug: string, value: boolean) => {
    const progress = getRouteProgress(route, new Set(mark(slug, value)));
    setAnnouncement(
      `Ruta ${getLevel(route.level).name}: ${progress.seen} de ${progress.total} conceptos vistos.`,
    );
  };

  /** The content above changes, so the focus moves to the new choice. */
  const goTo = (level: LevelId) => {
    select(level);
    buttons.current.get(level)?.focus();
  };

  return (
    <div className={styles.explorer}>
      <section className={styles.chooser} aria-label="Elegir nivel" data-requires-js="">
        <div
          className={styles.levels}
          role="group"
          aria-label="Nivel de la ruta"
          data-route-levels=""
        >
          {routes.map((route, index) => {
            const progress = getRouteProgress(route, seen);

            return (
              <button
                key={route.level}
                ref={(node) => {
                  if (node) buttons.current.set(route.level, node);
                }}
                type="button"
                className={styles.level}
                style={levelColor(route.level)}
                data-level={route.level}
                aria-pressed={route.level === selected}
                onClick={() => select(route.level)}
              >
                <span className={styles.levelNumber}>Nivel {index + 1}</span>{' '}
                <span className={styles.levelName}>{getLevel(route.level).name}</span>{' '}
                <span className={styles.levelSeen} data-seen="">
                  {`${progress.seen} de ${progress.total} vistos`}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <p className="visually-hidden" role="status" data-announcement="">
        {announcement}
      </p>

      {routes.map((route) => (
        <RoutePanel
          key={route.level}
          route={route}
          hidden={route.level !== selected}
          done={seen}
          style={levelColor(route.level)}
          onMark={(slug, value) => toggle(route, slug, value)}
          onContinue={goTo}
        />
      ))}
    </div>
  );
}
