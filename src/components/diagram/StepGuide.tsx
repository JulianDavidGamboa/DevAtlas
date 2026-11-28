// "Guía paso a paso": the texts of the steps, which also drive the diagram.
import { useSyncExternalStore } from 'react';
import type { DiagramDefinition } from '../../lib/diagram/types';
import styles from './StepGuide.module.css';
import { useDiagramEngine } from './useDiagram';

export interface GuideStep {
  title: string;
  text: string;
  watch: string;
  delta: string;
  byAlgorithm?: Record<string, { text?: string | undefined; watch?: string | undefined }> | undefined;
}

interface Props {
  definition: DiagramDefinition;
  steps: readonly GuideStep[];
}

export default function StepGuide({ definition, steps }: Props) {
  const engine = useDiagramEngine(definition);
  // Read as plain values, so the guide does not render again on every frame.
  const current = useSyncExternalStore(engine.subscribe, engine.getStep, () => 0);
  const algorithm = useSyncExternalStore(
    engine.subscribe,
    engine.getAlgorithm,
    () => definition.defaultAlgorithm,
  );

  return (
    <ol className={styles.guide}>
      {steps.map((step, index) => {
        const open = index === current;
        const panel = `${definition.id}-guide-${index + 1}`;
        const { text = step.text, watch = step.watch } = step.byAlgorithm?.[algorithm] ?? {};

        return (
          <li key={step.title} className={open ? `${styles.step} ${styles.open}` : styles.step}>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={panel}
              aria-current={open ? 'step' : undefined}
              onClick={() => engine.setStep(index)}
            >
              {index < current ? (
                <span className={`${styles.number} ${styles.done}`} data-done="">
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M3 8.5l3.2 3.2L13 4.8" />
                  </svg>
                </span>
              ) : (
                <span className={styles.number}>{index + 1}</span>
              )}
              <span>{step.title}</span>
            </button>
            <div id={panel} className={styles.panel} data-guide-panel="" hidden={!open}>
              <p className={styles.text}>{text}</p>
              <p className={styles.watch}>
                <strong>Observa</strong> {watch}
              </p>
              <p className={styles.delta}>
                <strong>Cambia</strong> {step.delta}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
