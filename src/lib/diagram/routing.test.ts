import { describe, expect, it } from 'vitest';
import { crc32 } from './hash';
import { getDiagram } from './registry';
import { hashTarget, pickTarget } from './routing';

const diagram = getDiagram('load-balancer');
const algorithm = (id: string) => diagram.algorithms.find((candidate) => candidate.id === id)!;
const routing = (step: number) => diagram.steps[step]!.routing;

interface Choice {
  excluded?: string | undefined;
  rotation?: number;
  connections?: Record<string, number>;
  clientIp?: string;
}

const choose = (
  step: number,
  algorithmId: string,
  { excluded, rotation = 0, connections = {}, clientIp }: Choice = {},
) =>
  pickTarget(
    routing(step),
    algorithm(algorithmId).strategy,
    { rotation, active: (entity) => connections[entity] ?? 0, clientIp },
    excluded,
  );

/** Entities chosen by `count` consecutive picks. */
function picks(step: number, algorithmId: string, count: number, excluded?: string) {
  let rotation = 0;
  const chosen: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const pick = choose(step, algorithmId, { excluded, rotation });
    chosen.push(pick.target.entity);
    rotation = pick.rotation;
  }

  return chosen;
}

describe('crc32', () => {
  it('matches the standard function that the Python, Go and PHP samples use', () => {
    expect(crc32('')).toBe(0);
    expect(crc32('123456789')).toBe(0xcbf43926);
    expect(crc32('The quick brown fox jumps over the lazy dog')).toBe(0x414fa339);
  });
});

describe('pickTarget with round robin', () => {
  it('visits the servers in order, one after another', () => {
    expect(picks(3, 'round-robin', 7)).toEqual([
      'serverA',
      'serverB',
      'serverC',
      'serverA',
      'serverB',
      'serverC',
      'serverA',
    ]);
  });

  it('pays no attention to the open connections', () => {
    expect(choose(3, 'round-robin', { connections: { serverA: 40 } }).target.entity).toBe('serverA');
  });

  it('skips an excluded server and keeps alternating', () => {
    expect(picks(4, 'round-robin', 4, 'serverB')).toEqual([
      'serverA',
      'serverC',
      'serverA',
      'serverC',
    ]);
  });
});

describe('pickTarget with least connections', () => {
  const least = (connections: Record<string, number>, excluded?: string) =>
    choose(3, 'least-connections', { connections, excluded }).target.entity;

  it('takes the server with the fewest open connections', () => {
    expect(least({ serverA: 2, serverB: 1, serverC: 3 })).toBe('serverB');
    expect(least({ serverA: 5, serverB: 4, serverC: 0 })).toBe('serverC');
  });

  it('breaks a tie with the first server of the list, like the code samples', () => {
    expect(least({})).toBe('serverA');
    expect(least({ serverA: 3, serverB: 2, serverC: 2 })).toBe('serverB');
  });

  it('never picks an excluded server, however idle', () => {
    expect(least({ serverA: 4, serverC: 6 }, 'serverB')).toBe('serverA');
  });

  it('leaves the rotation where it was', () => {
    expect(choose(3, 'least-connections', { rotation: 7 }).rotation).toBe(7);
  });
});

describe('pickTarget with IP hash', () => {
  const targets = routing(3).targets;
  const addresses = Array.from({ length: 200 }, (_, index) => `10.0.${index}.7`);

  it('takes the hash of the address modulo the number of servers', () => {
    for (const ip of addresses) {
      expect(hashTarget(ip, targets)).toBe(targets[crc32(ip) % 3]);
      expect(choose(3, 'ip-hash', { clientIp: ip }).target).toBe(targets[crc32(ip) % 3]);
    }
  });

  it('ignores connections and rotation, so an address keeps its server', () => {
    const first = choose(3, 'ip-hash', { clientIp: '10.0.1.7' }).target;
    const busy = choose(3, 'ip-hash', {
      clientIp: '10.0.1.7',
      rotation: 5,
      connections: { [first.entity]: 99 },
    });

    expect(busy.target).toBe(first);
    expect(busy.rotation).toBe(5);
  });

  it('hashes over the healthy servers only, which moves clients of the others too', () => {
    const healthy = targets.filter((target) => target.entity !== 'serverB');
    let movedWithoutNeed = 0;
    for (const ip of addresses) {
      const before = choose(4, 'ip-hash', { clientIp: ip }).target;
      const after = choose(4, 'ip-hash', { clientIp: ip, excluded: 'serverB' }).target;

      expect(after).toEqual(healthy[crc32(ip) % 2]);
      if (before.entity !== 'serverB' && before.entity !== after.entity) movedWithoutNeed += 1;
    }

    expect(movedWithoutNeed).toBeGreaterThan(0);
  });
});

describe('pickTarget outside the algorithm steps', () => {
  it('ignores the chosen algorithm while the step only rotates', () => {
    expect(picks(2, 'ip-hash', 3)).toEqual(['serverA', 'serverB', 'serverC']);
  });

  it('does not advance the rotation when there is a single target', () => {
    const pick = choose(0, 'round-robin', { rotation: 2 });

    expect(pick.target).toEqual({ entity: 'serverA', link: 'direct' });
    expect(pick.rotation).toBe(2);
  });
});
