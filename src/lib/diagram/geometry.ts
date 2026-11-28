// Placement of the links of a diagram, derived from its entities.
import { connect, type Link } from '../isometric';
import type { DiagramDefinition } from './types';

export interface LinkGeometry extends Link {
  length: number;
}

const cache = new WeakMap<DiagramDefinition, ReadonlyMap<string, LinkGeometry>>();

export function getLinkGeometry(diagram: DiagramDefinition): ReadonlyMap<string, LinkGeometry> {
  let links = cache.get(diagram);
  if (links) return links;

  const positions = new Map(diagram.entities.map((entity) => [entity.id, entity.position]));
  links = new Map(
    diagram.links.map(({ id, from, to, startGap, endGap }) => {
      const link = connect(positions.get(from)!, positions.get(to)!, startGap, endGap);
      const length = Math.hypot(link.to[0] - link.from[0], link.to[1] - link.from[1]);

      return [id, { ...link, length }];
    }),
  );
  cache.set(diagram, links);

  return links;
}
