// The diagram of a concept page with its metrics and every control over it.
import { useState } from 'react';
import type { PlaybackStatus } from '../../lib/diagram/engine';
import type { ChipFrame, HistoryFrame, LoadFrame, LoadRow } from '../../lib/diagram/frame';
import type { DiagramDefinition } from '../../lib/diagram/types';
import styles from './ConceptDiagram.module.css';
import DiagramScene from './DiagramScene';
import { useAnimatedDiagram } from './useDiagram';

/** Marks explained by a diagram that does not list its own. */
const LEGEND: NonNullable<DiagramDefinition['legend']> = [
  { mark: 'request', label: 'petición' },
  { mark: 'reply', label: 'respuesta' },
  { mark: 'failure', label: 'fallo' },
];

const TOGGLE_LABELS: Record<PlaybackStatus, string> = {
  playing: 'Pausar',
  paused: 'Reanudar',
  still: 'Reproducir',
};

function Icon({ children, filled = false }: { children: React.ReactNode; filled?: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/** Metric values change many times a second, so none of this is a live region. */
function Metrics({ chips }: { chips: ChipFrame[] }) {
  return (
    <dl className={styles.chips}>
      {chips.map((chip) => (
        <div
          key={chip.id}
          className={styles.chip}
          data-chip=""
          data-level={chip.level}
          style={{
            boxShadow: chip.ring
              ? `0 0 0 ${chip.ring}px color-mix(in srgb, var(--color-metric-flash) ${Math.round(chip.ringOpacity * 100)}%, transparent)`
              : undefined,
            transform: chip.lift ? `translateY(${chip.lift}px)` : undefined,
          }}
        >
          <dt>{chip.label}</dt>
          <dd
            style={
              chip.valueOpacity < 1
                ? { opacity: chip.valueOpacity, transform: `translateY(${chip.valueShift}px)` }
                : undefined
            }
          >
            {chip.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

function LoadValue({ row }: { row: LoadRow }) {
  if (row.status === 'off') {
    return (
      <>
        <span aria-hidden="true">—</span>
        <span className="visually-hidden">no está en este paso</span>
      </>
    );
  }

  return (
    <>
      {row.status === 'cut' ? (
        <span className={styles.out}>Fuera de servicio</span>
      ) : (
        <>
          <span className={styles.bar} aria-hidden="true">
            <span style={{ width: `${row.share * 100}%` }} />
          </span>
          <span className={styles.active}>{plural(row.active, 'activa')}</span>
          <span className="visually-hidden">, </span>
          <span>{plural(row.received, 'recibida')}</span>
        </>
      )}
      {row.clients && (
        <span className={styles.clients}>
          Clientes: {row.clients.length > 0 ? row.clients.join(', ') : 'ninguno'}
        </span>
      )}
    </>
  );
}

/** Open connections of each server. Like the metrics, it is not a live region. */
function Loads({ loads }: { loads: LoadFrame }) {
  return (
    <div className={styles.loads} data-loads="" data-idle={loads.visible ? undefined : ''}>
      <p>{loads.label}</p>
      <dl>
        {loads.rows.map((row) => (
          <div
            key={row.id}
            className={styles.load}
            data-load=""
            data-status={row.status}
            data-high={row.high ? '' : undefined}
          >
            <dt>
              {row.label}
              {row.trait && (
                <>
                  {' '}
                  <span className={styles.trait}>{row.trait}</span>
                </>
              )}
            </dt>
            <dd>
              <LoadValue row={row} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Calls that reach the target over time. Like the metrics, not a live region. */
function History({ history }: { history: HistoryFrame }) {
  const { label, seconds, scale, bars, calls, retries } = history;

  return (
    <div className={styles.history} data-history="">
      <p>
        {label} · últimos {seconds} s
      </p>
      <div
        className={styles.timeline}
        role="img"
        aria-label={`${label} en los últimos ${seconds} s: ${calls}, de las cuales ${retries} son reintentos`}
      >
        {bars.map((bar, index) => {
          // A slice with more calls than the scale fills the whole height.
          const full = Math.max(scale, bar.first + bar.retries);

          return (
            <span key={index} className={styles.slice} data-bar="">
              <span className={styles.retried} style={{ height: `${(bar.retries / full) * 100}%` }} />
              <span className={styles.first} style={{ height: `${(bar.first / full) * 100}%` }} />
            </span>
          );
        })}
      </div>
      <p className={styles.keys}>
        <span className={styles.first}>primer intento</span>
        <span className={styles.retried}>reintento</span>
      </p>
    </div>
  );
}

interface Props {
  definition: DiagramDefinition;
  /** Algorithms the concept offers, among the ones of the diagram. */
  algorithms: readonly string[];
  stepTitles: readonly string[];
}

export default function ConceptDiagram({ definition, algorithms, stepTitles }: Props) {
  const { engine, ref, snapshot } = useAnimatedDiagram<HTMLDivElement>(definition);
  const { step, algorithm, fixed, status, frame } = snapshot;
  const fixedNote = `${definition.id}-fixed`;
  const total = definition.steps.length;
  const titleOf = (index: number) => stepTitles[index];
  const stepName = (index: number, prefix: string) =>
    titleOf(index) ? `${prefix}: ${titleOf(index)}` : prefix;

  // Announce steps only after the reader has moved away from the first one.
  const [moved, setMoved] = useState(false);
  if (!moved && step !== 0) setMoved(true);

  const choices = definition.algorithms.filter(({ id }) => algorithms.includes(id));
  const choiceLabel = definition.choiceLabel ?? 'Algoritmo de reparto';
  const toggle = () => (status === 'playing' ? engine.pause() : engine.play());
  // The buttons at the ends stay focusable (aria-disabled), so a click on them
  // still arrives here and must not restart the step.
  const move = (target: number) => {
    if (target >= 0 && target < total) engine.setStep(target);
  };

  return (
    <div className={styles.wrapper}>
      <div className={styles.panel} ref={ref}>
        <div className={styles.hud}>
          {frame.chips.length > 0 && <Metrics chips={frame.chips} />}
          <div className={styles.tools} data-requires-js="">
            <button
              type="button"
              className={styles.tool}
              title="Repetir este paso"
              onClick={() => engine.replay()}
            >
              <Icon>
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </Icon>
              <span>Repetir</span>
            </button>
            <button type="button" className={`${styles.tool} ${styles.toggle}`} onClick={toggle}>
              <Icon filled>
                {status === 'playing' ? (
                  <>
                    <rect x="6" y="5" width="4" height="14" rx="1" />
                    <rect x="14" y="5" width="4" height="14" rx="1" />
                  </>
                ) : (
                  <path d="M7 5l12 7-12 7z" />
                )}
              </Icon>
              <span>{TOGGLE_LABELS[status]}</span>
            </button>
          </div>
        </div>

        <DiagramScene definition={definition} frame={frame} />

        {frame.loads && <Loads loads={frame.loads} />}
        {frame.history && <History history={frame.history} />}

        <p className={styles.legend} data-legend="">
          {(definition.legend ?? LEGEND).map(({ mark, label }) => (
            <span key={mark} className={styles[mark]}>
              {label}
            </span>
          ))}
          {frame.loads?.rows.some((row) => row.clients) && <span>letra = cliente (una IP fija)</span>}
          {frame.history && <span>métricas de los últimos {frame.history.seconds} s</span>}
          <span className={styles.disclaimer}>simulación con valores de ejemplo</span>
        </p>
      </div>

      {total > 1 && (
        <section className={styles.steps} aria-label="Control de pasos" data-requires-js="">
          <button
            type="button"
            className={`${styles.tool} ${styles.previous}`}
            aria-label="Paso anterior"
            aria-disabled={step === 0}
            onClick={() => move(step - 1)}
          >
            <Icon>
              <path d="M15 5l-7 7 7 7" />
            </Icon>
            <span>Anterior</span>
          </button>
          <div
            className={styles.segments}
            role="group"
            aria-label="Pasos del diagrama"
            data-segments=""
            style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
          >
            {definition.steps.map((_, index) => (
              <button
                key={index}
                type="button"
                className={index <= step ? `${styles.segment} ${styles.reached}` : styles.segment}
                aria-label={stepName(index, `Paso ${index + 1}`)}
                aria-current={index === step ? 'step' : undefined}
                onClick={() => engine.setStep(index)}
              >
                <span />
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`${styles.tool} ${styles.primary} ${styles.next}`}
            aria-label="Paso siguiente"
            aria-disabled={step === total - 1}
            onClick={() => move(step + 1)}
          >
            <span>Siguiente</span>
            <Icon>
              <path d="M9 5l7 7-7 7" />
            </Icon>
          </button>
          <p className="visually-hidden" role="status">
            {moved ? stepName(step, `Paso ${step + 1} de ${total}`) : ''}
          </p>
        </section>
      )}

      {choices.length > 0 && (
        <div className={styles.algorithms} data-requires-js="">
          <h2>{choiceLabel}</h2>
          <div
            role="group"
            aria-label={choiceLabel}
            aria-describedby={fixed ? fixedNote : undefined}
            data-algorithms=""
          >
            {choices.map(({ id, name }) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === algorithm}
                disabled={fixed}
                onClick={() => engine.setAlgorithm(id)}
              >
                {name}
              </button>
            ))}
          </div>
          {fixed && (
            <p id={fixedNote} className={styles.fixedNote}>
              Este paso usa siempre la misma opción.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
