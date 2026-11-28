// Interactive part of the AWS section: the progress per exam domain and, under
// each task, its skills and published concepts with their "seen" marks.
import { useState, type CSSProperties } from 'react';
import { awsConceptHref, domainAnchor, type AwsCoverage, type AwsDomain } from '../../lib/aws';
import { getSlugProgress } from '../../lib/route-progress';
import ConceptCard from '../explorer/ConceptCard';
import explorerStyles from '../explorer/ConceptExplorer.module.css';
import { useThumbnailMotion } from '../explorer/useThumbnailMotion';
import routeStyles from '../routes/RoutePanel.module.css';
import { useRouteProgress } from '../routes/useRouteProgress';
import styles from './AwsExplorer.module.css';

interface Props {
  domains: readonly AwsDomain[];
  coverage: AwsCoverage;
}

const conceptsOf = (domain: AwsDomain) => domain.tasks.flatMap((task) => task.concepts);

export default function AwsExplorer({ domains, coverage }: Props) {
  const [done, mark] = useRouteProgress();
  const [announcement, setAnnouncement] = useState('');
  const motion = useThumbnailMotion<HTMLDivElement>();
  const seen = new Set(done);
  const published = domains.some((domain) => conceptsOf(domain).length > 0);

  const toggle = (domain: AwsDomain, slug: string, value: boolean) => {
    const progress = getSlugProgress(conceptsOf(domain), new Set(mark(slug, value)));
    setAnnouncement(
      `Dominio ${domain.id}: ${progress.seen} de ${progress.total} conceptos vistos.`,
    );
  };

  return (
    <div ref={motion.containerRef} className={styles.explorer}>
      <section className={styles.progress} aria-labelledby="aws-progress-title">
        <div className={styles.progressHead}>
          <h2 id="aws-progress-title">Tu avance</h2>
          <p data-coverage="">
            Habilidades cubiertas: {coverage.covered} de {coverage.total}
          </p>
        </div>
        <ol className={styles.rows}>
          {domains.map((domain) => {
            const progress = getSlugProgress(conceptsOf(domain), seen);

            return (
              <li key={domain.id} className={styles.row} data-domain-progress={domain.id}>
                <a href={`#${domainAnchor(domain.id)}`}>
                  <span className={styles.eyebrow}>Dominio {domain.id}</span>{' '}
                  <span className={styles.name}>{domain.name}</span>
                </a>
                <span className={styles.weight}>{domain.weight} % del examen</span>
                {progress.total === 0 ? (
                  <span className={styles.none}>Sin conceptos publicados</span>
                ) : (
                  <div className={styles.meter} data-requires-js="">
                    <div
                      className={styles.bar}
                      role="progressbar"
                      aria-label={`Avance en ${domain.name}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={progress.percent}
                      aria-valuetext={`${progress.seen} de ${progress.total} conceptos vistos`}
                    >
                      <div style={{ width: `${progress.percent}%` }} />
                    </div>
                    <span data-progress-count="">
                      {`${progress.seen} de ${progress.total} vistos`}
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <p className="visually-hidden" role="status" data-announcement="">
        {announcement}
      </p>

      {published ? (
        // The cards loop on their own, so they can be stopped (WCAG 2.2.2).
        <div className={styles.tools} data-requires-js="">
          <button type="button" className={explorerStyles.motion} onClick={motion.togglePaused}>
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
      ) : (
        <p className={styles.empty} data-empty="">
          Todavía no hay conceptos publicados. Mientras tanto, puedes consultar el temario del
          examen por dominios, tareas y habilidades.
        </p>
      )}

      {domains.map((domain) => {
        const anchor = domainAnchor(domain.id);

        return (
          <section
            key={domain.id}
            id={anchor}
            className={styles.domain}
            aria-labelledby={`${anchor}-title`}
          >
            <div className={styles.domainHead}>
              <p className={styles.eyebrow}>
                Dominio {domain.id} · {domain.weight} % del examen
              </p>
              <h2 id={`${anchor}-title`}>{domain.name}</h2>
            </div>
            {domain.tasks.map((task) => (
              <div key={task.id} className={styles.task} data-task={task.id}>
                <h3>
                  Tarea {task.id} · {task.title}
                </h3>
                <details className={styles.skills}>
                  <summary>Habilidades del examen ({task.skills.length})</summary>
                  <ul>
                    {task.skills.map((skill) => (
                      <li key={skill.id}>
                        <span>{skill.id}</span> {skill.text}
                      </li>
                    ))}
                  </ul>
                </details>
                {task.concepts.length > 0 && (
                  <ul
                    className={explorerStyles.grid}
                    aria-label={`Conceptos de la tarea ${task.id}`}
                  >
                    {task.concepts.map((concept, index) => (
                      <ConceptCard
                        key={concept.slug}
                        concept={concept}
                        areaName={`Dominio ${domain.id}`}
                        href={awsConceptHref(concept.slug)}
                        heading="h4"
                        hidden={false}
                        alternate={index % 2 === 1}
                        footer={
                          <label
                            className={styles.seen}
                            style={{ '--level-color': 'var(--color-accent)' } as CSSProperties}
                            data-requires-js=""
                          >
                            <span className={routeStyles.check}>
                              <input
                                type="checkbox"
                                aria-label={`Visto: ${concept.title}`}
                                checked={seen.has(concept.slug)}
                                onChange={(event) =>
                                  toggle(domain, concept.slug, event.target.checked)
                                }
                                data-concept={concept.slug}
                              />
                            </span>
                            Visto
                          </label>
                        }
                      />
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
