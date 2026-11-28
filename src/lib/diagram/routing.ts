// Which target receives the next request.
import { crc32 } from './hash';
import type { RoutingDefinition, Strategy, TargetDefinition } from './types';

export interface RoutingContext {
  /** Picks made by rotation so far. */
  rotation: number;
  /** Open connections of an entity, as counted by whoever chooses. */
  active: (entity: string) => number;
  /** Address of the client that sent the request. */
  clientIp?: string | undefined;
}

/** The target of an address among the given ones: its hash modulo their number. */
export function hashTarget(ip: string, targets: readonly TargetDefinition[]): TargetDefinition {
  return targets[crc32(ip) % targets.length]!;
}

export function pickTarget(
  routing: RoutingDefinition,
  strategy: Strategy,
  { rotation, active, clientIp = '' }: RoutingContext,
  excluded?: string,
): { target: TargetDefinition; rotation: number } {
  const targets = routing.targets.filter((target) => target.entity !== excluded);
  // A single target leaves nothing to decide.
  if (targets.length === 1) return { target: targets[0]!, rotation };

  const kind = routing.balance === 'rotate' ? 'rotate' : strategy.kind;
  switch (kind) {
    // A retry strategy does not choose among targets.
    case 'retry':
    case 'rotate':
      return { target: targets[rotation % targets.length]!, rotation: rotation + 1 };
    case 'hash':
      return { target: hashTarget(clientIp, targets), rotation };
    case 'least-connections': {
      // On a tie the first of the list wins, as `min` does in the code samples.
      const target = targets.reduce((best, candidate) =>
        active(candidate.entity) < active(best.entity) ? candidate : best,
      );

      return { target, rotation };
    }
  }
}
