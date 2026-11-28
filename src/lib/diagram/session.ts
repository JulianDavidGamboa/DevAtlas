// The islands and scripts of a page are separate programs on screen that show the
// same diagram, so they share one engine per diagram id.
import { DiagramEngine } from './engine';
import type { DiagramDefinition } from './types';

type Waiter = (engine: DiagramEngine) => void;

const engines = new Map<string, DiagramEngine>();
const waiters = new Map<string, Waiter[]>();

export function getDiagramEngine(definition: DiagramDefinition): DiagramEngine {
  // While building, every page starts from a fresh diagram.
  if (typeof window === 'undefined') return new DiagramEngine(definition);

  let engine = engines.get(definition.id);
  if (!engine) {
    engine = new DiagramEngine(definition);
    engines.set(definition.id, engine);
    waiters.get(definition.id)?.forEach((waiter) => waiter(engine!));
    waiters.delete(definition.id);
  }

  return engine;
}

/** Calls back with the engine of the diagram as soon as something creates it. */
export function onDiagramEngine(id: string, waiter: Waiter): void {
  const engine = engines.get(id);
  if (engine) waiter(engine);
  else waiters.set(id, [...(waiters.get(id) ?? []), waiter]);
}

/** For tests. */
export function resetSessions(): void {
  engines.clear();
  waiters.clear();
}

/** Shows, among the `[data-example]` blocks, the one of the chosen algorithm. */
export function bindAlgorithmExamples(root: Element, diagramId: string): void {
  const examples = [...root.querySelectorAll<HTMLElement>('[data-example]')];

  onDiagramEngine(diagramId, (engine) => {
    const show = (algorithm: string) => {
      for (const example of examples) example.hidden = example.dataset.example !== algorithm;
    };
    show(engine.getAlgorithm());
    engine.subscribe((snapshot) => show(snapshot.algorithm));
  });
}
