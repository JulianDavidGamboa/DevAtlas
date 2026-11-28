// What the three algorithms do while the load balancer diagram plays.
import { describe, expect, it } from 'vitest';
import { crc32 } from './hash';
import { getDiagram } from './registry';
import {
  activeConnections,
  advance,
  createState,
  isOutageDetected,
  previewState,
  selectAlgorithm,
  selectStep,
  settle,
  type Packet,
  type SimulationState,
} from './simulation';

const diagram = getDiagram('load-balancer');
const SERVERS = ['serverA', 'serverB', 'serverC'] as const;
const TICK = 1 / 30;
const clients = diagram.clients!.list;
const ipOf = (packet: Packet) => clients[packet.client!]!.ip;

const at = (step: number, algorithm = 'round-robin') =>
  settle(diagram, createState(diagram, { step, algorithm }));

interface Assignment {
  id: number;
  server: string;
  client: string;
  /** Whether the health check had already cut the failed server off. */
  afterCut: boolean;
}

/** Plays a step and records every choice and the open connections over time. */
function play(start: SimulationState, seconds: number, tick = TICK) {
  let state = start;
  const assignments: Assignment[] = [];
  const known = new Set(state.packets.filter((packet) => packet.server).map(({ id }) => id));
  const samples: Record<string, number>[] = [];

  for (let index = 0; index < Math.round(seconds / tick); index += 1) {
    state = advance(diagram, state, tick, true);
    for (const packet of state.packets) {
      if (!packet.server || known.has(packet.id)) continue;
      known.add(packet.id);
      assignments.push({
        id: packet.id,
        server: packet.server,
        client: clients[packet.client!]!.label,
        afterCut: isOutageDetected(diagram, state),
      });
    }
    samples.push(activeConnections(diagram, state));
  }

  const received = (server: string) =>
    assignments.filter((assignment) => assignment.server === server).length;
  const average = (server: string) =>
    samples.reduce((total, sample) => total + sample[server]!, 0) / samples.length;
  const spread =
    samples.reduce((total, sample) => {
      const counts = SERVERS.map((server) => sample[server]!);

      return total + Math.max(...counts) - Math.min(...counts);
    }, 0) / samples.length;

  return { state, assignments, samples, received, average, spread };
}

const LONG = 90;

describe('open connections', () => {
  /** Two requests that leave the balancer in the same tick. */
  const waiting = (algorithm: string): SimulationState => ({
    ...at(3, algorithm),
    packets: [1, 2].map((id) => ({
      id,
      route: ['entry'],
      segment: 0,
      distance: 150,
      returning: false,
      dwell: 0.01,
      hidden: true,
      client: 0,
    })),
    nextId: 3,
  });

  it('counts a connection as soon as the server is chosen', () => {
    const state = advance(diagram, waiting('least-connections'), 0.02, true);

    expect(state.packets.map((packet) => packet.server)).toEqual(['serverA', 'serverB']);
    expect(activeConnections(diagram, state)).toEqual({ serverA: 1, serverB: 1, serverC: 0 });
  });

  it('is only chosen when the request leaves the balancer', () => {
    let state = at(3);
    for (let tick = 0; tick < 150; tick += 1) {
      state = advance(diagram, state, TICK, true);
      for (const packet of state.packets) {
        if (packet.segment === 0 && !packet.returning) expect(packet.server).toBeUndefined();
      }
    }
  });

  it('stays open while the server works and until the reply is back at the balancer', () => {
    let state = at(3);
    const seen = { working: 0, replying: 0, released: 0 };
    for (let tick = 0; tick < 600; tick += 1) {
      state = advance(diagram, state, TICK, true);
      for (const packet of state.packets) {
        if (packet.processing !== undefined) {
          expect(packet.server).toBeDefined();
          seen.working += 1;
        } else if (packet.returning && packet.segment === 1) {
          expect(packet.server).toBeDefined();
          seen.replying += 1;
        } else if (packet.returning && packet.segment === 0) {
          expect(packet.server).toBeUndefined();
          seen.released += 1;
        }
      }
      const open = Object.values(activeConnections(diagram, state)).reduce((a, b) => a + b);
      expect(open).toBe(state.packets.filter((packet) => packet.server).length);
    }

    expect(Math.min(seen.working, seen.replying, seen.released)).toBeGreaterThan(0);
  });

  it('closes when the request fails', () => {
    let state = at(1);
    let failures = 0;
    for (let tick = 0; tick < 600; tick += 1) {
      const before = new Set(state.bursts.map(({ id }) => id));
      const open = state.packets.filter((packet) => packet.server).map(({ id }) => id);
      state = advance(diagram, state, TICK, true);
      for (const burst of state.bursts) {
        if (burst.kind !== 'fail' || before.has(burst.id)) continue;
        failures += 1;
        const left = new Set(state.packets.map(({ id }) => id));
        expect(open.some((id) => !left.has(id))).toBe(true);
      }
    }

    expect(failures).toBeGreaterThan(0);
  });
});

describe('the slow server', () => {
  it('is configured to answer far later than the other two', () => {
    const time = (id: string) =>
      diagram.entities.find((entity) => entity.id === id)!.processingSeconds!;

    expect(time('serverC')).toBeGreaterThan(3 * Math.max(time('serverA'), time('serverB')));
  });

  it('keeps each request waiting for that long', () => {
    let state = at(2);
    const waited = new Map<number, [server: string, ticks: number]>();
    for (let tick = 0; tick < 900; tick += 1) {
      state = advance(diagram, state, TICK, true);
      for (const packet of state.packets) {
        if (packet.processing === undefined) continue;
        const ticks = waited.get(packet.id)?.[1] ?? 0;
        waited.set(packet.id, [packet.server!, ticks + 1]);
      }
    }
    const longest = (server: string) =>
      Math.max(...[...waited.values()].filter(([id]) => id === server).map(([, ticks]) => ticks));

    expect(longest('serverC') * TICK).toBeCloseTo(2.2, 0);
    expect(longest('serverA') * TICK).toBeLessThan(0.5);
  });
});

describe('round robin in the algorithm step', () => {
  const run = play(at(3, 'round-robin'), LONG);

  it('visits the servers in order, one after another', () => {
    expect(run.assignments.length).toBeGreaterThan(200);
    run.assignments.forEach(({ server }, index) => expect(server).toBe(SERVERS[index % 3]));
  });

  it('piles up connections on the slow server', () => {
    expect(run.average('serverC')).toBeGreaterThan(1.5 * run.average('serverA'));
    expect(run.average('serverC')).toBeGreaterThan(1.3 * run.average('serverB'));
  });

  it('sends the same client to different servers', () => {
    const servers = new Set(
      run.assignments.filter(({ client }) => client === 'A').map(({ server }) => server),
    );

    expect(servers.size).toBe(3);
  });
});

describe('least connections in the algorithm step', () => {
  const run = play(at(3, 'least-connections'), LONG);
  const rotation = play(at(3, 'round-robin'), LONG);

  it('always chooses a server with the fewest open connections, the first on a tie', () => {
    // With a tiny step, a choice and a release rarely share a tick; those are skipped.
    let state = at(3, 'least-connections');
    let checked = 0;
    for (let tick = 0; tick < 20_000; tick += 1) {
      const before = activeConnections(diagram, state);
      const open = new Set(state.packets.filter((packet) => packet.server).map(({ id }) => id));
      state = advance(diagram, state, 1 / 240, true);
      const now = new Set(state.packets.filter((packet) => packet.server).map(({ id }) => id));
      const chosen = state.packets.filter((packet) => packet.server && !open.has(packet.id));
      if (chosen.length !== 1 || [...open].some((id) => !now.has(id))) continue;
      const fewest = Math.min(...SERVERS.map((server) => before[server]!));

      expect(chosen[0]!.server).toBe(SERVERS.find((server) => before[server] === fewest));
      checked += 1;
    }

    expect(checked).toBeGreaterThan(100);
  });

  it('sends the slow server fewer requests than either of the others', () => {
    expect(run.received('serverC')).toBeLessThan(0.7 * run.received('serverA'));
    expect(run.received('serverC')).toBeLessThan(0.8 * run.received('serverB'));
  });

  it('keeps the connections of the slow server from piling up', () => {
    expect(run.average('serverC')).toBeLessThan(0.75 * rotation.average('serverC'));
    expect(run.spread).toBeLessThan(0.7 * rotation.spread);
  });
});

describe('IP hash in the algorithm step', () => {
  const run = play(at(3, 'ip-hash'), LONG);

  it('sends every request of a client to the server its address hashes to', () => {
    for (const client of clients) {
      const servers = new Set(
        run.assignments.filter(({ client: label }) => label === client.label).map((a) => a.server),
      );

      expect([...servers]).toEqual([SERVERS[crc32(client.ip) % 3]]);
    }
  });

  it('gives server 1 the most traffic, because the busiest client is there', () => {
    const requests = (label: string) =>
      run.assignments.filter(({ client }) => client === label).length;

    for (const { label } of clients.slice(1)) {
      expect(requests('A')).toBeGreaterThan(2 * requests(label));
    }
    expect(run.received('serverA')).toBeGreaterThan(1.5 * run.received('serverB'));
    expect(run.received('serverA')).toBeGreaterThan(1.5 * run.received('serverC'));
  });

  it('follows the sequence of clients of the configuration', () => {
    let state = at(3, 'ip-hash');
    const sent = new Map<number, string>();
    for (let tick = 0; tick < 600; tick += 1) {
      state = advance(diagram, state, TICK, true);
      for (const packet of state.packets) sent.set(packet.id, ipOf(packet));
    }
    const { sequence } = diagram.clients!;

    [...sent.values()].forEach((ip, index) => {
      const label = sequence[index % sequence.length]!;
      expect(ip).toBe(clients.find((client) => client.label === label)!.ip);
    });
    expect(sent.size).toBeGreaterThan(sequence.length);
  });
});

describe('IP hash when server 2 drops', () => {
  const run = play(selectStep(diagram, at(3, 'ip-hash'), 4), 60);
  const serversOf = (afterCut: boolean, label: string) => [
    ...new Set(
      run.assignments
        .filter((a) => a.afterCut === afterCut && a.client === label)
        .map((a) => a.server),
    ),
  ];

  it('keeps each client on one server while the healthy set stays the same', () => {
    for (const { label, ip } of clients) {
      expect(serversOf(false, label)).toEqual([SERVERS[crc32(ip) % 3]]);
      expect(serversOf(true, label)).toEqual([['serverA', 'serverC'][crc32(ip) % 2]]);
    }
  });

  it('moves the clients B, D, E and F, two of them from healthy servers', () => {
    const home = (label: string, healthy: readonly string[]) =>
      healthy[crc32(clients.find((client) => client.label === label)!.ip) % healthy.length]!;
    const moved = clients
      .map(({ label }) => label)
      .filter((label) => home(label, SERVERS) !== home(label, ['serverA', 'serverC']));

    expect(moved).toEqual(['B', 'D', 'E', 'F']);
    expect(['D', 'F'].map((label) => home(label, SERVERS))).toEqual(['serverA', 'serverC']);
  });

  it('shows failures before the cut with nothing but its own traffic', () => {
    expect(
      run.assignments.filter((a) => !a.afterCut && a.server === 'serverB').length,
    ).toBeGreaterThanOrEqual(2);
    expect(run.assignments.some((a) => a.afterCut && a.server === 'serverB')).toBe(false);
  });
});

describe('every algorithm when server 2 drops', () => {
  it.each(['round-robin', 'least-connections', 'ip-hash'])(
    '%s chooses server 2 on its own before the cut and never after',
    (algorithm) => {
      const run = play(selectStep(diagram, at(3, algorithm), 4), 30);

      expect(run.assignments.some((a) => !a.afterCut && a.server === 'serverB')).toBe(true);
      expect(run.assignments.some((a) => a.afterCut && a.server === 'serverB')).toBe(false);
      expect(activeConnections(diagram, run.state).serverB).toBe(0);
    },
  );

  it('needs no scripted requests in the configuration', () => {
    expect(Object.keys(diagram.steps[4]!.outage!).sort()).toEqual([
      'detectAfter',
      'entity',
      'metricsAfter',
    ]);
  });
});

describe('requests received', () => {
  it('counts the choices since the step started', () => {
    const run = play(at(3, 'least-connections'), 20);

    expect(run.state.received).toEqual(
      Object.fromEntries(
        SERVERS.map((server) => [server, run.received(server)]).filter(([, count]) => count),
      ),
    );
    expect(selectStep(diagram, run.state, 2).received).toEqual({});
  });

  it('starts again when the algorithm changes, keeping the open connections', () => {
    const run = play(at(3), 8);
    const switched = selectAlgorithm(diagram, run.state, 'ip-hash');

    expect(switched.received).toEqual({});
    expect(activeConnections(diagram, switched)).toEqual(activeConnections(diagram, run.state));
  });
});

describe('the stills of the algorithm step', () => {
  const still = (algorithm: string) => previewState(diagram, 3, algorithm);
  const open = (state: SimulationState) => activeConnections(diagram, state);

  it('show connections piled up on server 3 with round robin', () => {
    const state = still('round-robin');
    const { serverA, serverB, serverC } = open(state);

    expect(serverC).toBeGreaterThanOrEqual(serverA! + 2);
    expect(serverC).toBeGreaterThanOrEqual(serverB! + 1);
  });

  it('show fewer requests and no pile on server 3 with least connections', () => {
    const state = still('least-connections');
    const { serverA, serverB, serverC } = open(state);

    expect(serverC).toBeLessThanOrEqual(Math.max(serverA!, serverB!));
    expect(serverC).toBeLessThan(open(still('round-robin')).serverC!);
    expect(state.received.serverC).toBeLessThan(state.received.serverA!);
    expect(state.received.serverC).toBeLessThan(state.received.serverB!);
  });

  it('show server 1 receiving the most with IP hash, with clients on screen', () => {
    const state = still('ip-hash');

    expect(state.received.serverA).toBeGreaterThan(state.received.serverB!);
    expect(state.received.serverA).toBeGreaterThan(state.received.serverC!);
    expect(state.packets.some((packet) => packet.client !== undefined)).toBe(true);
  });
});
