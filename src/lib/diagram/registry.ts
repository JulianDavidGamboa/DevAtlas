// Every diagram a concept can use, by id. A new diagram is a definition file in
// ./definitions plus one entry here.
import { loadBalancer } from './definitions/load-balancer';
import { loadBalancerOverview } from './definitions/load-balancer-overview';
import { retryAndDegradation } from './definitions/retry-and-degradation';
import type { DiagramDefinition } from './types';

const DIAGRAMS: ReadonlyMap<string, DiagramDefinition> = new Map(
  [loadBalancer, loadBalancerOverview, retryAndDegradation].map((diagram) => [diagram.id, diagram]),
);

export const DIAGRAM_IDS: readonly string[] = [...DIAGRAMS.keys()];

export function findDiagram(id: string): DiagramDefinition | undefined {
  return DIAGRAMS.get(id);
}

export function getDiagram(id: string): DiagramDefinition {
  const diagram = findDiagram(id);
  if (!diagram) throw new Error(`No diagram is registered with the id "${id}"`);

  return diagram;
}
