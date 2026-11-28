// Retries, circuit breaker and degraded replies, on a synthetic diagram so that
// the rules do not depend on the numbers of any concept.
import { describe, expect, it } from 'vitest';
import { DiagramEngine } from './engine';
import { createFakeClock } from './engine.fakes';
import { toFrame } from './frame';
import { getLinkGeometry } from './geometry';
import {
  advance,
  createState,
  previewState,
  replayStep,
  selectAlgorithm,
  selectStep,
  type Burst,
  type Packet,
  type SimulationState,
} from './simulation';
import type { DiagramDefinition, StepDefinition } from './types';

const base = {
  entities: ['client', 'caller', 'target'],
  links: ['entry', 'call'],
  routing: { via: ['entry'], targets: [{ entity: 'target', link: 'call' }], balance: 'rotate' },
  metrics: {},
  previewSeconds: 4,
} satisfies StepDefinition;

const BREAKER = { failureThreshold: 3, openSeconds: 5 };
const DOWN = { failureRates: { call: 1 } };

const STEPS = {
  healthy: 0,
  hammering: 1,
  chosen: 2,
  guarded: 3,
  recovering: 4,
  unguarded: 5,
  calm: 6,
} as const;

const diagram: DiagramDefinition = {
  id: 'synthetic-calls',
  label: 'Synthetic',
  size: { width: 640, height: 340 },
  entities: [
    { id: 'client', kind: 'clients', label: 'Client', position: [100, 250], size: [72, 36, 10] },
    { id: 'caller', kind: 'function', label: 'Caller', position: [300, 150], size: [36, 18, 30] },
    { id: 'target', kind: 'server', label: 'Target', position: [500, 250], size: [36, 18, 30] },
  ],
  links: [
    { id: 'entry', from: 'client', to: 'caller', startGap: 40, endGap: 30 },
    { id: 'call', from: 'caller', to: 'target', startGap: 30, endGap: 30 },
  ],
  traffic: {
    rate: 1,
    speed: 200,
    segmentDwell: 0.1,
    bounceDwell: 0.1,
    failureRate: 0,
    seed: 7,
    wave: { size: 4, spacing: 0.1 },
  },
  calls: {
    maxAttempts: 3,
    baseSeconds: 1,
    capSeconds: 4,
    togetherSeconds: 0.5,
    capacity: { calls: 6, seconds: 3 },
    pending: 'Measuring',
    history: { label: 'Calls', seconds: 8, bucketSeconds: 0.5, scale: 6 },
    circuit: {
      badge: 'Circuit',
      none: 'None',
      closed: 'Closed',
      open: 'Open',
      'half-open': 'Half',
    },
  },
  choiceLabel: 'Retry strategy',
  algorithms: [
    { id: 'immediate', name: 'Now', strategy: { kind: 'retry', wait: 'none' } },
    { id: 'backoff', name: 'Backoff', strategy: { kind: 'retry', wait: 'exponential' } },
    { id: 'jitter', name: 'Jitter', strategy: { kind: 'retry', wait: 'full-jitter' } },
  ],
  defaultAlgorithm: 'jitter',
  metrics: [
    { id: 'circuit', label: 'Circuit', source: 'circuit' },
    { id: 'attempts', label: 'Attempts', source: 'attempts', warnAt: 1.2, badAt: 2 },
    { id: 'together', label: 'Together', source: 'together', warnAt: 1, badAt: 4 },
    { id: 'errors', label: 'Errors', source: 'errors', warnAt: 1, badAt: 20 },
    { id: 'degraded', label: 'Degraded', source: 'degraded', warnAt: 1, badAt: 101 },
  ],
  steps: [
    { ...base, retry: 'selected' },
    { ...base, ...DOWN, retry: 'immediate' },
    { ...base, ...DOWN, retry: 'selected' },
    { ...base, ...DOWN, retry: 'selected', breaker: BREAKER, fallback: true },
    { ...base, retry: 'selected', breaker: { ...BREAKER, startsOpen: true }, fallback: true },
    { ...base, ...DOWN, retry: 'immediate', breaker: BREAKER },
    { ...base, ...DOWN, retry: 'immediate', hidesOverload: true },
  ],
};

const TICK = 1 / 30;
const geometry = getLinkGeometry(diagram);

/** Everything that happens while a step plays from its start. */
function play(step: number, algorithm = 'jitter', seconds = 40) {
  let state = createState(diagram, { step, algorithm });
  const states: SimulationState[] = [];
  const bursts = new Map<number, Burst>();
  /** One entry per call that leaves the caller. */
  const calls: { id: number; attempt: number; at: number; circuit: string | undefined }[] = [];
  const seen = new Set<string>();

  for (let tick = 0; tick < Math.round(seconds / TICK); tick += 1) {
    state = advance(diagram, state, TICK, true);
    states.push(state);
    for (const burst of state.bursts) bursts.set(burst.id, burst);
    for (const packet of state.packets) {
      const key = `${packet.id}-${packet.attempt}`;
      if (packet.server === undefined || seen.has(key)) continue;
      seen.add(key);
      calls.push({
        id: packet.id,
        attempt: packet.attempt!,
        at: state.elapsed,
        circuit: state.circuit?.status,
      });
    }
  }
  const of = (kind: Burst['kind']) => [...bursts.values()].filter((burst) => burst.kind === kind);

  return { state, states, calls, of };
}

const attemptsOf = (calls: ReturnType<typeof play>['calls'], id: number) =>
  calls.filter((call) => call.id === id).map((call) => call.attempt);
const value = (state: SimulationState, id: string) => state.metrics[id]!.value;
const waits = (states: SimulationState[], attempt: number) => {
  const longest = new Map<number, number>();
  for (const state of states) {
    for (const packet of state.packets) {
      if (packet.waiting === undefined || packet.attempt !== attempt) continue;
      longest.set(packet.id, Math.max(longest.get(packet.id) ?? 0, packet.waiting));
    }
  }

  return [...longest.values()];
};

describe('waves', () => {
  it('sends the first requests at once, a short moment apart', () => {
    const state = advance(diagram, createState(diagram), TICK, true);

    expect(state.packets).toHaveLength(4);
    const delays = state.packets.map((packet) => packet.dwell);
    expect(new Set(delays).size).toBe(4);
    expect(Math.max(...delays)).toBeLessThanOrEqual(0.3);
  });

  it('keeps the average rate', () => {
    expect(play(STEPS.healthy, 'jitter', 41).state.spawned).toBe(44);
  });
});

describe('a healthy target', () => {
  const run = play(STEPS.healthy);

  it('answers every request with a single call', () => {
    for (const { attempt } of run.calls) expect(attempt).toBe(1);
    expect(run.of('fail')).toEqual([]);
    expect(run.of('ok').length).toBeGreaterThan(20);
    expect(value(run.state, 'attempts')).toBe('1,0');
    expect(value(run.state, 'errors')).toBe('0%');
    expect(value(run.state, 'together')).toBe('0');
    expect(value(run.state, 'circuit')).toBe('None');
    expect(run.state.metrics.attempts!.level).toBe('good');
  });
});

describe('a failing target without a breaker', () => {
  const run = play(STEPS.hammering);

  it('calls three times for each request and then replies with an error', () => {
    const finished = [...new Set(run.calls.map((call) => call.id))].filter(
      (id) => !run.state.packets.some((packet) => packet.id === id),
    );

    expect(finished.length).toBeGreaterThan(20);
    for (const id of finished) expect(attemptsOf(run.calls, id)).toEqual([1, 2, 3]);
    expect(value(run.state, 'attempts')).toBe('3,0');
    expect(value(run.state, 'errors')).toBe('100%');
    expect(run.state.metrics.errors!.level).toBe('bad');
    expect(run.of('ok')).toEqual([]);
  });

  it('marks each lost call at the target and each error at the client', () => {
    const places = new Set(run.of('fail').map((burst) => `${burst.x},${burst.y}`));

    expect(places).toEqual(
      new Set([geometry.get('call')!.to.join(), geometry.get('entry')!.from.join()]),
    );
  });

  it('carries the error back to the caller before retrying', () => {
    const replies = run.states.flatMap((state) =>
      state.packets.filter((packet) => packet.returning && packet.route[packet.segment] === 'call'),
    );

    expect(replies.length).toBeGreaterThan(0);
    for (const reply of replies) expect(reply.result).toBe('error');
    const frames = run.states.flatMap((state) => toFrame(diagram, state).packets);
    expect(frames.some((packet) => packet.tone === 'error')).toBe(true);
  });

  it('shows the target as overloaded once the calls exceed its capacity', () => {
    const index = diagram.entities.findIndex(({ id }) => id === 'target');

    expect(run.states.some((state) => state.levels.overload.target === 1)).toBe(true);
    expect(toFrame(diagram, run.state).entities[index]!.overload).toBeGreaterThanOrEqual(0);
    expect(play(STEPS.healthy).states.every((state) => state.levels.overload.target === 0)).toBe(
      true,
    );
  });
});

describe('the wait before a retry', () => {
  it('is nothing when retrying at once', () => {
    const { states } = play(STEPS.chosen, 'immediate');

    expect(waits(states, 1)).toEqual([]);
  });

  it('doubles with exponential backoff', () => {
    const { states } = play(STEPS.chosen, 'backoff');

    for (const [attempt, seconds] of [
      [1, 1],
      [2, 2],
    ] as const) {
      const found = waits(states, attempt);

      expect(found.length).toBeGreaterThan(10);
      for (const wait of found) {
        expect(wait).toBeGreaterThan(seconds - 2 * TICK);
        expect(wait).toBeLessThanOrEqual(seconds);
      }
    }
  });

  it('is spread between zero and the backoff with full jitter', () => {
    const { states } = play(STEPS.chosen, 'jitter');
    const found = waits(states, 2);

    for (const wait of found) expect(wait).toBeLessThanOrEqual(2);
    expect(Math.min(...found)).toBeLessThan(0.5);
    expect(Math.max(...found)).toBeGreaterThan(1.5);
  });

  it('keeps the request at the caller, numbered with its next attempt', () => {
    const state = play(STEPS.chosen, 'backoff', 40).states.find((each) =>
      each.packets.some((packet) => packet.waiting !== undefined),
    )!;
    const index = state.packets.findIndex((packet) => packet.waiting !== undefined);
    const packet = state.packets[index]!;
    const frame = toFrame(diagram, state).packets[index]!;

    expect(packet.server).toBeUndefined();
    expect(frame.mark).toBe(String(packet.attempt! + 1));
    expect(frame.y).toBeGreaterThan(150 + 40);
    expect(Math.abs(frame.x - 300)).toBeLessThan(60);
  });

  it('numbers the retries on their way, not the first calls', () => {
    const frames = play(STEPS.chosen, 'jitter').states.flatMap((state) => {
      const painted = toFrame(diagram, state).packets;

      return state.packets.map((packet, index) => ({ packet, frame: painted[index]! }));
    });
    const going = frames.filter(({ packet }) => packet.server !== undefined && !packet.returning);

    for (const { packet, frame } of going) {
      expect(frame.mark).toBe(packet.attempt === 1 ? undefined : String(packet.attempt));
    }
  });

  it('counts the retries that reach the target together', () => {
    const together = (algorithm: string) =>
      Number(value(play(STEPS.chosen, algorithm).state, 'together'));

    expect(together('immediate')).toBeGreaterThanOrEqual(4);
    expect(together('backoff')).toBeGreaterThanOrEqual(4);
    expect(together('jitter')).toBeLessThan(together('backoff'));
  });
});

describe('the circuit breaker', () => {
  const run = play(STEPS.guarded, 'immediate');
  const opened = run.states.findIndex((state) => state.circuit!.status === 'open');

  it('starts closed and opens at the threshold of failures', () => {
    expect(run.states[0]!.circuit!.status).toBe('closed');
    expect(opened).toBeGreaterThan(0);
    expect(run.of('fail').length).toBeGreaterThanOrEqual(BREAKER.failureThreshold);
  });

  it('lets no call leave while open', () => {
    expect(run.calls.filter((call) => call.circuit === 'open')).toEqual([]);
  });

  it('answers with the reduced response instead of an error', () => {
    expect(run.of('degraded').length).toBeGreaterThan(5);
    for (const burst of run.of('degraded')) {
      expect([burst.x, burst.y]).toEqual([...geometry.get('entry')!.from]);
    }
    expect(value(run.state, 'errors')).toBe('0%');
    expect(value(run.state, 'degraded')).toBe('100%');
    const frames = run.states.flatMap((state) => toFrame(diagram, state).packets);
    expect(frames.some((packet) => packet.tone === 'degraded')).toBe(true);
  });

  it('sends one probe at a time once half-open, and opens again if it fails', () => {
    const probes = run.calls.filter((call) => call.circuit === 'half-open');

    expect(probes.length).toBeGreaterThan(1);
    for (const state of run.states) {
      if (state.circuit!.status !== 'half-open') continue;
      expect(state.packets.filter((packet) => packet.probe).length).toBeLessThanOrEqual(1);
    }
    for (let index = 1; index < probes.length; index += 1) {
      expect(probes[index]!.at - probes[index - 1]!.at).toBeGreaterThan(BREAKER.openSeconds);
    }
  });

  it('closes after a successful probe, and traffic flows again', () => {
    const recovered = play(STEPS.recovering);
    const closed = recovered.states.findIndex((state) => state.circuit!.status === 'closed');
    const seen = recovered.states.map((state) => state.circuit!.status);

    expect([...new Set(seen)]).toEqual(['open', 'half-open', 'closed']);
    expect(seen.slice(closed).every((status) => status === 'closed')).toBe(true);
    const before = recovered.calls.filter((call) => call.circuit !== 'closed');
    expect(before).toHaveLength(1);
    expect(recovered.calls.length).toBeGreaterThan(20);
    expect(value(recovered.state, 'circuit')).toBe('Closed');
    expect(recovered.state.metrics.circuit!.level).toBe('good');
  });

  it('replies with an error when the step has no reduced response', () => {
    const plain = play(STEPS.unguarded);

    expect(plain.of('degraded')).toEqual([]);
    expect(value(plain.state, 'errors')).toBe('100%');
  });

  it('is drawn on the call link, which breaks while open', () => {
    const at = (status: string) =>
      toFrame(diagram, run.states.find((state) => state.circuit!.status === status)!);
    const link = (status: string) => at(status).links.find(({ id }) => id === 'call')!;

    expect(at('open').circuit).toMatchObject({ status: 'open', label: 'Circuit: Open' });
    expect(link('open')).toMatchObject({ broken: true, probing: false });
    expect(link('half-open')).toMatchObject({ broken: false, probing: true });
    expect(link('closed')).toMatchObject({ broken: false, probing: false });
    const [open] = [at('open').circuit!];
    expect(open.wait).toBeGreaterThan(0);
    expect(open.wait).toBeLessThanOrEqual(1);
    expect(toFrame(diagram, play(STEPS.healthy).state).circuit).toBeUndefined();
  });
});

describe('the timeline of calls', () => {
  const { state } = play(STEPS.hammering);
  const history = toFrame(diagram, state).history!;

  it('counts the calls of the last seconds, retries apart', () => {
    expect(history.bars).toHaveLength(16);
    const total = history.bars.reduce((sum, bar) => sum + bar.first + bar.retries, 0);
    const retries = history.bars.reduce((sum, bar) => sum + bar.retries, 0);
    const recent = state.arrivals.filter((call) => call.at > state.elapsed - 8);

    expect(total).toBeGreaterThanOrEqual(recent.length - 4);
    expect(retries).toBeGreaterThan(total / 2);
    expect([history.calls, history.retries]).toEqual([total, retries]);
  });

  it('forgets older calls', () => {
    for (const call of state.arrivals) expect(call.at).toBeGreaterThan(state.elapsed - 9);
  });

  it('is absent from diagrams without calls', () => {
    expect(createState(diagram).arrivals).toEqual([]);
  });
});

describe('readings over the last seconds', () => {
  it('says it is measuring until a request has finished', () => {
    const state = createState(diagram, { step: STEPS.chosen });

    for (const id of ['attempts', 'errors', 'degraded']) {
      expect(state.metrics[id]).toMatchObject({ value: 'Measuring', level: 'none' });
    }
    expect(value(state, 'together')).toBe('0');
  });

  it('forgets how requests ended before the window', () => {
    const recovered = play(STEPS.recovering).state;

    expect(value(recovered, 'degraded')).toBe('0%');
    expect(value(recovered, 'attempts')).toBe('1,0');
    for (const outcome of recovered.outcomes) {
      expect(outcome.at).toBeGreaterThan(recovered.elapsed - 8 - TICK);
    }
  });

  it('forgets the retries that arrived together before the window', () => {
    // The circuit opens within seconds, and no retry leaves after that.
    const run = play(STEPS.guarded, 'immediate');

    expect(run.states.some((state) => Number(value(state, 'together')) > 0)).toBe(true);
    expect(value(run.state, 'together')).toBe('0');
  });
});

describe('a step that hides the overload', () => {
  it('never marks the target as overloaded', () => {
    for (const state of play(STEPS.calm).states) expect(state.levels.overload.target).toBe(0);
  });
});

describe('the strategy in effect', () => {
  const load = (step: number) => {
    const engine = new DiagramEngine(diagram, { clock: createFakeClock() });
    engine.setStep(step);

    return engine;
  };

  it('is the one of the step where the step fixes it', () => {
    const engine = load(STEPS.hammering);

    expect(engine.getAlgorithm()).toBe('immediate');
    expect(engine.getSnapshot()).toMatchObject({ algorithm: 'immediate', fixed: true });
  });

  it('is the choice of the reader where the step follows it, and survives fixed steps', () => {
    const engine = load(STEPS.chosen);
    engine.setAlgorithm('backoff');
    engine.setStep(STEPS.hammering);
    engine.setStep(STEPS.chosen);

    expect(engine.getSnapshot()).toMatchObject({ algorithm: 'backoff', fixed: false });
  });

  it('keeps the still of a fixed step the same whatever was chosen', () => {
    expect(previewState(diagram, STEPS.hammering, 'backoff').packets).toEqual(
      previewState(diagram, STEPS.hammering, 'jitter').packets,
    );
  });
});

describe('restarting', () => {
  const busy = () => play(STEPS.guarded, 'jitter', 12).state;
  const fresh = (state: SimulationState) => ({
    packets: state.packets,
    arrivals: state.arrivals,
    circuit: state.circuit!.status,
    outcomes: state.outcomes,
  });
  const EMPTY = { packets: [] as Packet[], arrivals: [], circuit: 'closed', outcomes: [] };

  it('closes the circuit and forgets the counts on replay', () => {
    expect(busy().circuit!.status).toBe('open');
    expect(fresh(replayStep(diagram, busy()))).toEqual(EMPTY);
  });

  it('starts open when the step says so', () => {
    expect(selectStep(diagram, busy(), STEPS.recovering).circuit!.status).toBe('open');
  });

  it('compares strategies from a clean start where the step follows the choice', () => {
    expect(fresh(selectAlgorithm(diagram, busy(), 'backoff'))).toEqual(EMPTY);
  });

  it('keeps the traffic where the step fixes the strategy', () => {
    const state = play(STEPS.hammering, 'jitter', 12).state;

    expect(selectAlgorithm(diagram, state, 'backoff').packets).toBe(state.packets);
  });

  // The reader sees the run the texts describe, however they got to the step.
  it('repeats the same random waits wherever the step is entered from', () => {
    const arrivals = (state: SimulationState) => {
      let next = state;
      for (let tick = 0; tick < 400; tick += 1) next = advance(diagram, next, TICK, true);

      return next.arrivals.map((call) => call.at);
    };
    const direct = arrivals(createState(diagram, { step: STEPS.chosen }));
    const used = play(STEPS.chosen, 'jitter', 15).state;

    expect(arrivals(selectStep(diagram, used, STEPS.chosen))).toEqual(direct);
    expect(arrivals(replayStep(diagram, used))).toEqual(direct);
  });

  it('plays a still with a breaker from the beginning', () => {
    const engine = new DiagramEngine(diagram, { clock: createFakeClock() });
    engine.start({ reducedMotion: true });
    engine.setStep(STEPS.recovering);
    expect(engine.getState().elapsed).toBeGreaterThan(0);

    engine.play();

    expect(engine.getState().elapsed).toBe(0);
    expect(engine.getState().circuit!.status).toBe('open');
  });
});
