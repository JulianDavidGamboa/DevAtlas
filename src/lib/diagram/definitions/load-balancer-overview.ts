// The scene on top of the home page, from design/Main.dc.html: the load
// balancer already working, with nothing to choose.
import type { DiagramDefinition } from '../types';
import {
  LOAD_BALANCER_ENTITIES,
  LOAD_BALANCER_LINKS,
  LOAD_BALANCER_PEOPLE,
  throughBalancer,
} from './load-balancer';

export const loadBalancerOverview: DiagramDefinition = {
  id: 'load-balancer-overview',
  label:
    'Diagrama: las peticiones de los usuarios llegan a un balanceador, que las reparte entre tres servidores.',
  size: { width: 640, height: 340 },
  compactCrop: { x: 24, width: 532 },
  // The same drawing, with servers that answer at once: nothing here tells the
  // algorithms apart, and there is no readout to explain a queue.
  entities: LOAD_BALANCER_ENTITIES.map(
    ({ processingSeconds: _processing, trait: _trait, ...entity }) => entity,
  ),
  links: LOAD_BALANCER_LINKS,
  people: LOAD_BALANCER_PEOPLE,
  traffic: {
    rate: 2.2,
    speed: 155,
    segmentDwell: 0.16,
    bounceDwell: 0.12,
    failureRate: 0,
    seed: 7,
  },
  algorithms: [{ id: 'round-robin', name: 'Round robin', strategy: { kind: 'rotate' } }],
  defaultAlgorithm: 'round-robin',
  metrics: [],
  steps: [
    {
      entities: ['users', 'balancer', 'serverA', 'serverB', 'serverC'],
      links: ['entry', 'toA', 'toB', 'toC'],
      routing: throughBalancer(
        [
          { entity: 'serverA', link: 'toA' },
          { entity: 'serverB', link: 'toB' },
          { entity: 'serverC', link: 'toC' },
        ],
        'rotate',
      ),
      metrics: {},
      previewSeconds: 3.2,
    },
  ],
};
