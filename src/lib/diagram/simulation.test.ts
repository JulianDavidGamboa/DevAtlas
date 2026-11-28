import { describe, expect, it } from 'vitest';
import { toFrame } from './frame';
import { getLinkGeometry } from './geometry';
import { getDiagram } from './registry';
import {
  advance,
  BURST_SECONDS,
  createState,
  isOutageDetected,
  isSettled,
  previewState,
  replayStep,
  selectAlgorithm,
  selectStep,
  settle,
  type SimulationState,
} from './simulation';
import type { DiagramDefinition } from './types';

const diagram = getDiagram('load-balancer');
const TICK = 1 / 30;

function run(
  state: SimulationState,
  seconds: number,
  traffic = true,
  definition: DiagramDefinition = diagram,
) {
  let current = state;
  for (let tick = 0; tick < Math.round(seconds / TICK); tick += 1) {
    current = advance(definition, current, TICK, traffic);
  }

  return current;
}

const at = (step: number, algorithm = 'round-robin') =>
  settle(diagram, createState(diagram, { step, algorithm }));

/** A diagram that never loses packets by chance. */
const reliable: DiagramDefinition = {
  ...diagram,
  traffic: { ...diagram.traffic, failureRate: 0 },
};

describe('createState', () => {
  it('starts on the first step with the default algorithm and no traffic', () => {
    const state = createState(diagram);

    expect(state).toMatchObject({ step: 0, algorithm: 'round-robin', packets: [], bursts: [] });
    expect(state.levels.entities).toMatchObject({ users: 1, serverA: 1, balancer: 0 });
    expect(state.levels.links).toMatchObject({ direct: 1, entry: 0 });
    expect(state.levels.overload.serverA).toBe(1);
    expect(isSettled(diagram, state)).toBe(true);
  });

  it('clamps a step outside the range', () => {
    expect(createState(diagram, { step: 99 }).step).toBe(4);
    expect(createState(diagram, { step: -3 }).step).toBe(0);
  });
});

describe('advance', () => {
  it('is pure and deterministic', () => {
    const start = at(2);
    const copy = structuredClone(start);

    const first = run(start, 3);
    const second = run(start, 3);

    expect(start).toEqual(copy);
    expect(first).toEqual(second);
  });

  it('spawns packets at the configured rate', () => {
    expect(run(at(2), 0.3).packets).toHaveLength(0);
    expect(run(at(2), 0.4).packets).toHaveLength(1);
    expect(run(at(2), 0.8).packets).toHaveLength(2);
  });

  it('moves a packet along its link at the documented speed', () => {
    const spawned = run(at(2), 0.4);
    const later = advance(diagram, spawned, 0.05, true);

    expect(later.packets[0]!.distance - spawned.packets[0]!.distance).toBeCloseTo(155 * 0.05);
  });

  it('hides a packet while it stops at the balancer, then continues', () => {
    let state = run(at(2), 0.4);
    const id = state.packets[0]!.id;
    const find = () => state.packets.find((packet) => packet.id === id)!;

    while (!find().hidden) state = advance(diagram, state, TICK, true);
    expect(find()).toMatchObject({ segment: 0, route: ['entry'], dwell: 0.16 });

    state = run(state, 0.1);
    expect(find()).toMatchObject({ segment: 0, hidden: true });

    state = run(state, 0.1);
    expect(find()).toMatchObject({ segment: 1, hidden: false, route: ['entry', 'toA'] });
    expect(find().distance).toBeGreaterThan(0);
  });

  it('brings every delivered packet back as a reply that ends in a success burst', () => {
    let state = settle(reliable, createState(reliable, { step: 2 }));
    const kinds = new Set<string>();
    let sawReply = false;
    for (let tick = 0; tick < 200; tick += 1) {
      state = advance(reliable, state, TICK, true);
      sawReply ||= state.packets.some((packet) => packet.returning);
      state.bursts.forEach((burst) => kinds.add(burst.kind));
    }

    expect(sawReply).toBe(true);
    expect([...kinds]).toEqual(['ok']);
  });

  it('loses packets on the overloaded server of the first step', () => {
    let state = at(0);
    const seen = new Map<number, string>();
    for (let tick = 0; tick < 900; tick += 1) {
      state = advance(diagram, state, TICK, true);
      state.bursts.forEach((burst) => seen.set(burst.id, burst.kind));
    }
    const failures = [...seen.values()].filter((kind) => kind === 'fail').length;

    // The design loses 35% of them.
    expect(failures / seen.size).toBeGreaterThan(0.2);
    expect(failures / seen.size).toBeLessThan(0.5);
  });

  it('removes bursts once their time is over', () => {
    let state = at(0);
    while (state.bursts.length === 0) state = advance(diagram, state, TICK, true);
    const { id } = state.bursts[0]!;

    state = run(state, 0.7);

    expect(state.bursts.map((burst) => burst.id)).not.toContain(id);
  });

  it('freezes traffic and effects while there is none, but keeps the clock', () => {
    const busy = run(at(0), 2);
    const frozen = run(busy, 1, false);

    expect(frozen.packets).toEqual(busy.packets);
    expect(frozen.bursts).toEqual(busy.bursts);
    expect(frozen.elapsed).toBe(busy.elapsed);
    expect(frozen.time).toBeCloseTo(busy.time + 1);
  });

  it('ignores a negative time step', () => {
    const state = run(at(2), 1);

    expect(advance(diagram, state, -5, true).time).toBe(state.time);
  });
});

describe('selectStep', () => {
  it('clears the traffic and eases entities into view', () => {
    const state = selectStep(diagram, run(at(0), 2), 1);

    expect(state).toMatchObject({ step: 1, elapsed: 0, packets: [], bursts: [] });
    expect(state.levels.entities.balancer).toBe(0);
    expect(isSettled(diagram, state)).toBe(false);

    const halfway = advance(diagram, state, 0.05, false);
    expect(halfway.levels.entities.balancer).toBeCloseTo(0.25);
    expect(halfway.levels.links.direct).toBeCloseTo(0.75);

    const done = run(state, 2, false);
    expect(done.levels.entities.balancer).toBe(1);
    expect(done.levels.links.direct).toBe(0);
    expect(isSettled(diagram, done)).toBe(true);
  });

  it('routes the packets through the balancer from the second step', () => {
    const state = run(selectStep(diagram, at(0), 1), 0.4);

    expect(state.packets[0]!.route).toEqual(['entry']);
    expect(run(state, 1.2).packets[0]!.route).toEqual(['entry', 'toA']);
  });

  it('clamps the step', () => {
    expect(selectStep(diagram, at(0), 12).step).toBe(4);
  });
});

describe('metrics', () => {
  const reading = (state: SimulationState, id: string) => state.metrics[id]!;

  it('shows the readings of the step', () => {
    expect(reading(at(0), 'p95')).toMatchObject({ value: '2.4 s', level: 'bad' });
    expect(reading(at(2), 'err')).toMatchObject({ value: '0.2%', level: 'good' });
    expect(reading(at(2), 'users')).toMatchObject({ value: '12,000', level: 'none' });
  });

  it.each([
    ['round-robin', '180 ms', 'good'],
    ['least-connections', '140 ms', 'good'],
    ['ip-hash', '160 ms', 'good'],
  ])('depends on the algorithm: %s', (algorithm, value, level) => {
    expect(reading(at(3, algorithm), 'p95')).toMatchObject({ value, level });
    expect(
      reading(selectAlgorithm(diagram, at(3), algorithm), 'p95'),
    ).toMatchObject({ value, level });
  });

  it('records when a reading changes, and only then', () => {
    const state = selectStep(diagram, run(at(0), 1), 1);

    expect(reading(state, 'p95').changedAt).toBeNull();
    const next = selectStep(diagram, state, 2);
    expect(reading(next, 'p95').changedAt).toBe(next.time);
    expect(reading(next, 'users').changedAt).toBeNull();
  });
});

describe('outage', () => {
  const server = 'serverB';

  it('keeps routing to the failed server until the health check finds it', () => {
    const state = run(selectStep(diagram, at(3), 4), diagram.steps[4]!.outage!.detectAfter - 0.2);

    expect(state.packets.some((packet) => packet.route.includes('toB'))).toBe(true);
    expect(state.metrics.srv).toMatchObject({ value: '3 / 3' });
    expect(state.metrics.err).toMatchObject({ value: '6%', level: 'bad' });
  });

  it('stops routing to it afterwards and updates the readings', () => {
    let state = run(selectStep(diagram, at(3), 4), diagram.steps[4]!.outage!.detectAfter + 0.1);
    const before = new Set(state.packets.map((packet) => packet.id));
    expect(state.metrics.srv).toMatchObject({ value: '2 / 3', level: 'warn' });

    state = run(state, 1);
    const created = state.packets.filter((packet) => !before.has(packet.id));

    expect(created.length).toBeGreaterThan(0);
    expect(created.some((packet) => packet.route.includes('toB'))).toBe(false);
  });

  it('never answers from the failed server', () => {
    let state = selectStep(diagram, at(3), 4);
    for (let tick = 0; tick < 300; tick += 1) {
      state = advance(diagram, state, TICK, true);
      expect(
        state.packets.some((packet) => packet.returning && packet.route.includes('toB')),
      ).toBe(false);
    }
    expect(state.levels.outage[server]).toBe(1);
  });
});

describe('outage: failures show before the link is cut', () => {
  const ALGORITHMS = ['round-robin', 'least-connections', 'ip-hash'];
  const cutLink = getLinkGeometry(diagram).get('toB')!;
  const isLost = ({ kind, x, y }: { kind: string; x: number; y: number }) =>
    kind === 'fail' && x === cutLink.to[0] && y === cutLink.to[1];
  const boundForB = (state: SimulationState) =>
    state.packets.filter((packet) => packet.server === 'serverB');
  const readings = (state: SimulationState) =>
    ['p95', 'err', 'srv'].map((id) => state.metrics[id]!.value).join(' | ');

  /** Entering the step after different amounts of earlier traffic. */
  const histories = [0, 0.4, 1.3, 2.7, 5.1, 9.9];
  const enter = (algorithm: string, history: number) =>
    selectStep(diagram, run(at(3, algorithm), history), 4);

  /** Plays the step and records what the reader sees before and after the cut. */
  function watch(
    start: SimulationState,
    {
      tick = TICK,
      onTick = (state: SimulationState) => state,
    }: { tick?: number; onTick?: (state: SimulationState) => SimulationState } = {},
  ) {
    let state = start;
    /** Seconds each failure toward server 2 was on screen before the cut. */
    const seenBefore = new Map<number, number>();
    const bornAfter: number[] = [];
    const before = new Set<string>();
    const after = new Set<string>();
    let strandedAfter = 0;
    let repliesAfter = 0;
    let cut = false;

    while (state.elapsed < 14) {
      state = advance(diagram, onTick(state), tick, true);
      const detected = isOutageDetected(diagram, state);
      expect(toFrame(diagram, state).links.find(({ id }) => id === 'toB')!.broken).toBe(detected);
      if (cut) expect(detected, 'the link never comes back').toBe(true);
      cut ||= detected;
      const lost = state.bursts.filter(isLost);
      if (!detected) {
        before.add(readings(state));
        for (const burst of lost) seenBefore.set(burst.id, (seenBefore.get(burst.id) ?? 0) + tick);
      } else {
        after.add(readings(state));
        strandedAfter += boundForB(state).length;
        bornAfter.push(...lost.filter(({ id }) => !seenBefore.has(id)).map(({ id }) => id));
        repliesAfter += state.bursts.filter(({ kind }) => kind === 'ok').length;
      }
    }

    return { seenBefore, bornAfter, before, after, strandedAfter, repliesAfter, cut };
  }

  describe.each(ALGORITHMS)('%s', (algorithm) => {
    it.each(histories)(
      'shows failures toward server 2, then cuts the link (after %s s of traffic)',
      (history) => {
        for (const tick of [TICK, 0.05]) {
          const seen = watch(enter(algorithm, history), { tick });
          // Failures that were on screen for their whole life before the cut.
          const complete = [...seen.seenBefore.values()].filter(
            (seconds) => seconds >= BURST_SECONDS.fail - 2 * tick,
          );

          expect(complete.length).toBeGreaterThanOrEqual(2);
          expect(seen.cut).toBe(true);
          expect(seen.bornAfter).toEqual([]);
          expect(seen.strandedAfter).toBe(0);
          expect(seen.repliesAfter).toBeGreaterThan(0);
        }
      },
    );

    it('changes the readings exactly when the link is cut', () => {
      const seen = watch(enter(algorithm, 1.3));

      expect([...seen.before]).toEqual(['1.9 s | 6% | 3 / 3']);
      expect([...seen.after]).toEqual(['190 ms | 0.1% | 2 / 3']);
    });

    it('does the same when the step is replayed', () => {
      const seen = watch(replayStep(diagram, run(enter(algorithm, 0), 8)));

      expect(seen.seenBefore.size).toBeGreaterThanOrEqual(2);
      expect(seen.bornAfter).toEqual([]);
    });

    it.each([0.2, 1, 2.9])('still shows a failure first when chosen %s s in', (moment) => {
      for (const first of ALGORITHMS) {
        const seen = watch(enter(first, 0.4), {
          onTick: (state) =>
            state.elapsed >= moment && state.algorithm !== algorithm
              ? selectAlgorithm(diagram, state, algorithm)
              : state,
        });

        expect(seen.seenBefore.size).toBeGreaterThanOrEqual(1);
        expect(seen.bornAfter).toEqual([]);
      }
    });
  });

  it('loses the requests on their way to server 2 at the moment of the cut', () => {
    let lost = 0;
    for (const algorithm of ALGORITHMS) {
      for (const history of histories) {
        let state = enter(algorithm, history);
        let travelling: number[] = [];
        while (!isOutageDetected(diagram, state)) {
          travelling = boundForB(state).map((packet) => packet.id);
          state = advance(diagram, state, TICK, true);
        }
        const left = new Set(state.packets.map((packet) => packet.id));

        expect(travelling.filter((id) => left.has(id))).toEqual([]);
        lost += travelling.length;
      }
    }

    expect(lost).toBeGreaterThan(0);
  });
});

describe('replayStep', () => {
  it('restarts the traffic and brings back in what the step introduced', () => {
    const state = replayStep(diagram, run(at(2), 2));

    expect(state).toMatchObject({ step: 2, elapsed: 0, packets: [], bursts: [] });
    expect(state.levels.entities).toMatchObject({ serverB: 0, serverC: 0, serverA: 1, balancer: 1 });
    expect(state.levels.links).toMatchObject({ toB: 0, toC: 0, toA: 1 });
  });

  it('keeps everything on screen when replaying the first step', () => {
    const state = replayStep(diagram, run(at(0), 2));

    expect(state.levels.entities).toMatchObject({ users: 1, serverA: 1 });
  });
});

describe('previewState', () => {
  it('captures a settled moment with traffic on screen', () => {
    for (let step = 0; step < diagram.steps.length; step += 1) {
      const state = previewState(diagram, step, 'round-robin');

      expect(state.step).toBe(step);
      expect(state.packets.length).toBeGreaterThan(0);
      expect(isSettled(diagram, state)).toBe(true);
    }
  });

  it('shows the outage already detected', () => {
    expect(previewState(diagram, 4, 'round-robin').metrics.srv!.value).toBe('2 / 3');
  });

  describe.each(['round-robin', 'least-connections', 'ip-hash'])(
    'failure marks of the stills with %s',
    (algorithm) => {
      it.each([
        [1, 'direct'],
        [5, 'toB'],
      ])('step %i shows one clearly at the end of its failing link', (number, linkId) => {
        const frame = toFrame(diagram, previewState(diagram, number - 1, algorithm));
        const [x, y] = getLinkGeometry(diagram).get(linkId)!.to;
        const marks = frame.bursts.filter(
          (burst) =>
            burst.kind === 'fail' && Math.abs(burst.x - x) < 0.1 && Math.abs(burst.y - y) < 0.1,
        );

        expect(marks).toHaveLength(1);
        expect(marks[0]!.opacity).toBe(1);
        expect(marks[0]!.scale).toBeGreaterThanOrEqual(1);
      });
    },
  );

  it('keeps the cut link in the still of the outage', () => {
    const frame = toFrame(diagram, previewState(diagram, 4, 'ip-hash'));

    expect(frame.links.find(({ id }) => id === 'toB')!.broken).toBe(true);
  });

  it('is repeatable', () => {
    expect(previewState(diagram, 3, 'ip-hash')).toEqual(previewState(diagram, 3, 'ip-hash'));
  });
});
