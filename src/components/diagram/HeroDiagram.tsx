// The animated scene on top of the home page: nothing to choose, only to pause.
import type { PlaybackStatus } from '../../lib/diagram/engine';
import type { DiagramDefinition } from '../../lib/diagram/types';
import DiagramScene from './DiagramScene';
import styles from './HeroDiagram.module.css';
import { useAnimatedDiagram } from './useDiagram';

const TOGGLE_LABELS: Record<PlaybackStatus, string> = {
  playing: 'Pausar la animación',
  paused: 'Reanudar la animación',
  still: 'Reproducir la animación',
};

export default function HeroDiagram({ definition }: { definition: DiagramDefinition }) {
  const { engine, ref, snapshot } = useAnimatedDiagram<HTMLElement>(definition);
  const { status, frame } = snapshot;
  const playing = status === 'playing';

  return (
    <figure className={styles.panel} ref={ref}>
      <DiagramScene definition={definition} frame={frame} />
      <div className={styles.controls} data-requires-js="">
        <button
          type="button"
          aria-label={TOGGLE_LABELS[status]}
          title={TOGGLE_LABELS[status]}
          onClick={() => (playing ? engine.pause() : engine.play())}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            {playing ? (
              <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
            ) : (
              <path d="M7 5l12 7-12 7z" />
            )}
          </svg>
        </button>
      </div>
    </figure>
  );
}
