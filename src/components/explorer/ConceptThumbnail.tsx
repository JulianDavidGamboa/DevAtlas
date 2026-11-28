import type { ThumbnailKind } from '../../lib/thumbnails';
import styles from './ConceptThumbnail.module.css';

interface Props {
  kind: ThumbnailKind;
  /** Offsets the animation so neighboring cards do not move in unison. */
  alternate: boolean;
}

/** Decorative sketch shown on top of a card. Colors come from the card. */
export default function ConceptThumbnail({ kind, alternate }: Props) {
  return (
    <span
      className={styles.thumbnail}
      data-thumbnail
      data-alternate={alternate || undefined}
      aria-hidden="true"
    >
      {kind === 'flow' && (
        <>
          <span className={`${styles.node} ${styles.start}`} />
          <span className={styles.wire} />
          <span className={`${styles.node} ${styles.end}`} />
          <span className={styles.track}>
            <span className={styles.dot} />
          </span>
        </>
      )}
      {kind === 'bars' && (
        <span className={styles.bars}>
          <span className={styles.bar} />
          <span className={styles.bar} />
          <span className={styles.bar} />
          <span className={styles.bar} />
        </span>
      )}
      {kind === 'loop' && (
        <span className={styles.loop}>
          <span className={styles.ring} />
          <span className={styles.core} />
        </span>
      )}
    </span>
  );
}
