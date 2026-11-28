import type { CSSProperties } from 'react';
import type { ConceptSummary } from '../../lib/filters';
import { getLevel } from '../../lib/levels';
import styles from './ConceptCard.module.css';
import ConceptThumbnail from './ConceptThumbnail';

interface Props {
  concept: ConceptSummary;
  areaName: string;
  hidden: boolean;
  alternate: boolean;
}

export default function ConceptCard({ concept, areaName, hidden, alternate }: Props) {
  const levelColors = {
    '--level-color': `var(--color-level-${concept.level})`,
    '--level-tint': `var(--color-level-${concept.level}-tint)`,
  } as CSSProperties;

  return (
    <li className={styles.item} hidden={hidden} data-concept-item>
      <a className={styles.card} href={`/conceptos/${concept.slug}`} style={levelColors}>
        <ConceptThumbnail kind={concept.thumbnail} alternate={alternate} />
        <span className={styles.meta}>
          <span className={styles.level}>{getLevel(concept.level).name}</span>
          <span aria-hidden="true">·</span>
          <span className={styles.area}>{areaName}</span>
        </span>
        <h3 className={styles.title}>{concept.title}</h3>
        <p className={styles.summary}>{concept.summary}</p>
      </a>
    </li>
  );
}
