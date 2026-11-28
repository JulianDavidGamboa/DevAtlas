import { describe, expect, it } from 'vitest';
import { toFrame } from './frame';
import { getDiagram } from './registry';
import {
  activeConnections,
  advance,
  createState,
  previewState,
  selectAlgorithm,
  selectStep,
  type SimulationState,
} from './simulation';

const diagram = getDiagram('load-balancer');

const entity = (state: SimulationState, id: string) =>
  toFrame(diagram, state).entities.find((candidate) => candidate.id === id)!;

const link = (state: SimulationState, id: string) =>
  toFrame(diagram, state).links.find((candidate) => candidate.id === id)!;

const chip = (state: SimulationState, id: string) =>
  toFrame(diagram, state).chips.find((candidate) => candidate.id === id)!;

function withPacket(changes: object): SimulationState {
  return {
    ...createState(diagram, { step: 2 }),
    packets: [
      {
        id: 1,
        route: ['entry', 'toA'],
        segment: 0,
        distance: 0,
        returning: false,
        dwell: 0,
        hidden: false,
        ...changes,
      },
    ],
  };
}

describe('toFrame: packets', () => {
  const first = (changes: object) => toFrame(diagram, withPacket(changes)).packets[0]!;

  it('places a request along its link', () => {
    // The entry link of the design starts at 135.8, 252.1.
    expect(first({})).toMatchObject({ x: 135.8, y: 252.1, reply: false, hidden: false });
  });

  it('places a reply from the far end of the link', () => {
    expect(first({ returning: true })).toMatchObject({ x: 270.3, y: 184.8, reply: true });
  });

  it('advances toward the end of the link', () => {
    const packet = first({ segment: 1, distance: 64 });

    expect(packet.y).toBe(175);
    expect(packet.x).toBe(394);
  });
});

describe('toFrame: entities and links', () => {
  it('drops an appearing entity into place', () => {
    const state = createState(diagram, { step: 0 });
    state.levels.entities.balancer = 0.5;

    expect(entity(state, 'balancer')).toMatchObject({ opacity: 0.5, offsetY: -9 });
    expect(entity(createState(diagram), 'users')).toMatchObject({ opacity: 1, offsetY: 0 });
  });

  it('pulses the glow of an overloaded entity according to the time', () => {
    const state = createState(diagram, { step: 0 });
    const low = entity({ ...state, time: 0 }, 'serverA');
    const high = entity({ ...state, time: 0.65 }, 'serverA');

    expect(low.glow).toBeCloseTo(0.28);
    expect(high.glow).toBeCloseTo(0.7);
    expect(low.overload).toBeCloseTo(0.3);
    expect(entity(createState(diagram, { step: 2 }), 'serverA').glow).toBe(0);
  });

  it('marks the failed server and cuts its link only after detection', () => {
    const state = createState(diagram, { step: 4 });

    expect(entity(state, 'serverB').outage).toBe(1);
    expect(link(state, 'toB').broken).toBe(false);
    const later = { ...state, elapsed: diagram.steps[4]!.outage!.detectAfter + 0.1 };
    expect(link(later, 'toB').broken).toBe(true);
    expect(link(later, 'toA').broken).toBe(false);
  });
});

describe('toFrame: bursts', () => {
  const state = {
    ...createState(diagram),
    bursts: [
      { id: 1, kind: 'ok' as const, x: 10, y: 20, age: 0.225 },
      { id: 2, kind: 'fail' as const, x: 30, y: 40, age: 0 },
    ],
  };

  it('grows and fades a burst with its age', () => {
    const [ok, fail] = toFrame(diagram, state).bursts;

    expect(ok).toMatchObject({ kind: 'ok', scale: 1.4, opacity: 0.45 });
    expect(fail).toMatchObject({ kind: 'fail', scale: 0.7, opacity: 1 });
  });
});

describe('toFrame: chips', () => {
  it('describes every metric in order', () => {
    const { chips } = toFrame(diagram, createState(diagram));

    expect(chips.map(({ id, value }) => `${id}=${value}`)).toEqual([
      'users=12,000',
      'rps=480',
      'p95=2.4 s',
      'err=17%',
      'srv=1',
    ]);
    expect(chips[0]).toMatchObject({ ring: 0, ringOpacity: 0, lift: 0, valueOpacity: 1 });
  });

  it('flashes a chip that changed, by age, and then rests', () => {
    let state = selectStep(diagram, createState(diagram, { step: 1 }), 2);
    expect(chip(state, 'p95')).toMatchObject({ valueOpacity: 0, valueShift: 4 });

    state = advance(diagram, state, 0.225, false);
    expect(chip(state, 'p95').ring).toBeCloseTo(4, 1);
    expect(chip(state, 'p95').ringOpacity).toBeCloseTo(0.55, 2);
    expect(chip(state, 'users').ring).toBe(0);

    for (let tick = 0; tick < 40; tick += 1) state = advance(diagram, state, 0.05, false);
    expect(chip(state, 'p95')).toMatchObject({ ring: 0, ringOpacity: 0, valueOpacity: 1 });
  });
});

describe('toFrame: connections of each server', () => {
  const loads = (state: SimulationState) => toFrame(diagram, state).loads;
  const row = (state: SimulationState, id: string) =>
    loads(state)!.rows.find((candidate) => candidate.id === id)!;
  const busy = (step: number, algorithm = 'round-robin') => previewState(diagram, step, algorithm);

  it('lists the servers in order with the connections open on each', () => {
    const state = busy(3);
    const open = activeConnections(diagram, state);

    expect(loads(state)!.label).toBe('Conexiones activas');
    expect(loads(state)!.rows.map(({ id, label, active }) => [id, label, active])).toEqual([
      ['serverA', 'Servidor 1', open.serverA],
      ['serverB', 'Servidor 2', open.serverB],
      ['serverC', 'Servidor 3', open.serverC],
    ]);
    expect(row(state, 'serverC').received).toBe(state.received.serverC);
  });

  it('marks the slow one and fills a bar according to its connections', () => {
    const state = busy(3);
    const slow = row(state, 'serverC');

    expect(slow.trait).toBe('lento');
    expect(row(state, 'serverA').trait).toBeUndefined();
    expect(slow.share).toBeCloseTo(slow.active / 12);
    expect(slow.high).toBe(false);
    // Only the lone saturated server is loaded enough to be flagged.
    expect(row(busy(1), 'serverA').high).toBe(true);
    expect(row({ ...state, packets: [] }, 'serverC')).toMatchObject({ share: 0, high: false });
  });

  it('is only on show in the steps that say so', () => {
    expect(loads(busy(0))!.visible).toBe(false);
    for (const step of [1, 2, 3, 4]) expect(loads(busy(step))!.visible).toBe(true);
  });

  it('says which servers are missing and which one was cut off', () => {
    expect(loads(busy(1))!.rows.map(({ status }) => status)).toEqual(['on', 'off', 'off']);
    expect(row(busy(4), 'serverB').status).toBe('cut');
    expect(row({ ...busy(4), elapsed: 1 }, 'serverB').status).toBe('on');
  });

  it('is absent from a diagram without such a readout', () => {
    const overview = getDiagram('load-balancer-overview');

    expect(toFrame(overview, createState(overview)).loads).toBeUndefined();
  });

  it('lists the clients that the hash places on each server', () => {
    const clientsOf = (state: SimulationState) => loads(state)!.rows.map((entry) => entry.clients);

    expect(clientsOf(busy(3, 'ip-hash'))).toEqual([
      ['A', 'D'],
      ['B', 'E'],
      ['C', 'F'],
    ]);
    expect(clientsOf({ ...busy(4, 'ip-hash'), elapsed: 1 })).toEqual([
      ['A', 'D'],
      ['B', 'E'],
      ['C', 'F'],
    ]);
    expect(clientsOf(busy(4, 'ip-hash'))).toEqual([['A', 'E', 'F'], [], ['B', 'C', 'D']]);
  });

  it.each([
    [2, 'ip-hash'],
    [3, 'round-robin'],
    [3, 'least-connections'],
  ])('lists no clients where the hash does not decide (step %i, %s)', (step, algorithm) => {
    for (const entry of loads(busy(step, algorithm))!.rows) expect(entry.clients).toBeUndefined();
  });
});

describe('toFrame: clients and waiting requests', () => {
  const packets = (state: SimulationState) => toFrame(diagram, state).packets;

  it('marks every packet with the letter of its client under the hash', () => {
    const state = previewState(diagram, 3, 'ip-hash');
    const frame = packets(state);

    expect(frame.length).toBeGreaterThan(4);
    frame.forEach((packet, index) => {
      expect(packet.mark).toBe(diagram.clients!.list[state.packets[index]!.client!]!.label);
    });
  });

  it('shows no letters with the other algorithms or in the other steps', () => {
    for (const [step, algorithm] of [
      [2, 'ip-hash'],
      [3, 'round-robin'],
      [3, 'least-connections'],
    ] as const) {
      expect(packets(previewState(diagram, step, algorithm)).some((p) => p.mark)).toBe(false);
    }
  });

  it('queues the requests a server is working on, on the front of its block', () => {
    const waiting = { segment: 1, distance: 185, processing: 1, server: 'serverC' };
    const state: SimulationState = {
      ...createState(diagram, { step: 2 }),
      packets: [1, 2, 3, 4].map((id) => ({
        id,
        route: ['entry', 'toC'],
        returning: false,
        dwell: 0,
        hidden: false,
        ...waiting,
      })),
    };
    const frame = packets(state);

    expect(frame.map(({ x, y, hidden }) => [x, y, hidden])).toEqual([
      [479, 302, false],
      [500, 313, false],
      [521, 302, false],
      // There is room for three: the readout counts the rest.
      [521, 302, true],
    ]);
  });
});

describe('toFrame: letters agree with the clients listed per server', () => {
  /**
   * Checks every request that already has a route against the list, and counts
   * the ones lettered, the ones left blank and the unplaced ones.
   */
  function inspect(state: SimulationState, tally = { lettered: 0, blank: 0, unplaced: 0 }) {
    const frame = toFrame(diagram, state);
    const { targets, via } = diagram.steps[state.step]!.routing;
    frame.packets.forEach(({ mark }, index) => {
      const packet = state.packets[index]!;
      const label = diagram.clients!.list[packet.client!]!.label;
      if (packet.route.length === via.length) {
        expect(mark).toBe(label);
        tally.unplaced += 1;

        return;
      }
      const server = targets.find((target) => target.link === packet.route.at(-1))!.entity;
      const listed = frame.loads!.rows.find((row) => row.clients!.includes(label))!.id;
      expect(mark).toBe(server === listed ? label : undefined);
      if (mark) tally.lettered += 1;
      else tally.blank += 1;
    });

    return tally;
  }

  const run = (start: SimulationState, seconds: number) => {
    let state = start;
    const tally = { lettered: 0, blank: 0, unplaced: 0 };
    for (let tick = 0; tick < seconds * 30; tick += 1) {
      state = advance(diagram, state, 1 / 30, true);
      inspect(state, tally);
    }

    return tally;
  };

  it('holds while server 2 drops, hiding the letters of requests placed before', () => {
    const start = selectStep(diagram, previewState(diagram, 3, 'ip-hash'), 4);
    const tally = run(start, 20);

    expect(tally.lettered).toBeGreaterThan(100);
    expect(tally.unplaced).toBeGreaterThan(100);
    expect(tally.blank).toBeGreaterThan(0);
  });

  it('holds in the still of step 5', () => {
    const tally = inspect(previewState(diagram, 4, 'ip-hash'));

    expect(tally.lettered).toBeGreaterThan(0);
    expect(tally.unplaced).toBeGreaterThan(0);
  });

  it('holds after changing to the hash in the middle of a step', () => {
    const start = selectAlgorithm(diagram, previewState(diagram, 3, 'round-robin'), 'ip-hash');
    const tally = run(start, 10);

    expect(tally.lettered).toBeGreaterThan(0);
    expect(tally.blank).toBeGreaterThan(0);
  });
});
