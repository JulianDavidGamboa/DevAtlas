import type { CSSProperties, ReactNode } from 'react';
import type { ConceptSummary } from '../../lib/filters';
import { getLevel } from '../../lib/levels';
import styles from './ConceptCard.module.css';
import ConceptThumbnail from './ConceptThumbnail';

interface Props {
  /** Without a level the card shows none and takes the accent color. */
  concept: Omit<ConceptSummary, 'area' | 'level'> & Partial<Pick<ConceptSummary, 'level'>>;
  areaName: string;
  hidden: boolean;
  alternate: boolean;
  /** Address of a concept outside /conceptos. */
  href?: string;
  /** Rank of the title, under a deeper outline. */
  heading?: 'h3' | 'h4';
  /** Controls under the card, outside its link. */
  footer?: ReactNode;
}

export default function ConceptCard({
  concept,
  areaName,
  hidden,
  alternate,
  href = `/conceptos/${concept.slug}`,
  heading: Heading = 'h3',
  footer,
}: Props) {
  const { level } = concept;
  const levelColors = {
    '--level-color': level ? `var(--color-level-${level})` : 'var(--color-accent)',
    '--level-tint': level ? `var(--color-level-${level}-tint)` : 'var(--color-selected-bg)',
  } as CSSProperties;

  return (
    <li className={styles.item} hidden={hidden} data-concept-item>
      <a className={styles.card} href={href} style={levelColors}>
        <ConceptThumbnail kind={concept.thumbnail} alternate={alternate} />
        <span className={styles.meta}>
          {level && (
            <>
              <span className={styles.level}>{getLevel(level).name}</span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span className={styles.area}>{areaName}</span>
        </span>
        <Heading className={styles.title}>{concept.title}</Heading>
        <p className={styles.summary}>{concept.summary}</p>
      </a>
      {footer}
    </li>
  );
}
