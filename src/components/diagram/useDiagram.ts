import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { connectDiagram } from '../../lib/diagram/environment';
import { getDiagramEngine } from '../../lib/diagram/session';
import type { DiagramDefinition } from '../../lib/diagram/types';

/** The engine shared by every island that shows or drives this diagram. */
export function useDiagramEngine(definition: DiagramDefinition) {
  // The definition arrives as island props, so only its id identifies it.
  return useMemo(() => getDiagramEngine(definition), [definition.id]);
}

/**
 * For the component that draws the diagram: runs the engine while the element is
 * on the page, and renders again on every frame.
 */
export function useAnimatedDiagram<Element extends HTMLElement>(definition: DiagramDefinition) {
  const engine = useDiagramEngine(definition);
  const ref = useRef<Element>(null);
  const snapshot = useSyncExternalStore(
    engine.subscribe,
    engine.getSnapshot,
    engine.getInitialSnapshot,
  );

  useEffect(() => connectDiagram(engine, ref.current!), [engine]);

  return { engine, ref, snapshot };
}
