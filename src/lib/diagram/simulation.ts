// Pure simulation of a diagram, ported from design/Concept.dc.html. Every
// function returns a new state: nothing here touches the DOM, the clock or
// Math.random, so the same inputs always give the same result.
import {
  admit,
  closedCircuit,
  openCircuit,
  report,
  retryDelay,
  tickCircuit,
  type Circuit,
} from './calls';
import { getLinkGeometry } from './geometry';
import { nextRandom } from './random';
import { pickTarget } from './routing';
import type {
  CallsDefinition,
  DiagramDefinition,
  HealthLevel,
  MetricDefinition,
  MetricReading,
  StepDefinition,
} from './types';

export interface Packet {
  id: number;
  /** Links from the sender to the target, whose own link is added once chosen. */
  route: readonly string[];
  segment: number;
  /** Distance covered on the current link, in the direction of travel. */
  distance: number;
  returning: boolean;
  /** Seconds left waiting at an entity. */
  dwell: number;
  hidden: boolean;
  /** Index of the client that sent it, in diagrams with clients. */
  client?: number | undefined;
  /** Entity it holds a connection to, from the choice until the reply is back. */
  server?: string | undefined;
  /** Seconds left of work on it at the server. */
  processing?: number | undefined;
  /** Calls made for it so far, in diagrams with calls. */
  attempt?: number | undefined;
  /** Seconds left at the caller before its next call. */
  waiting?: number | undefined;
  /** What its reply carries when it is not a normal one. */
  result?: 'error' | 'degraded' | undefined;
  /** Whether its call is the single one of a half-open circuit. */
  probe?: boolean | undefined;
}

export type BurstKind = 'ok' | 'fail' | 'degraded';

/** A call that reached its target, in seconds of traffic. */
export interface Arrival {
  at: number;
  retry: boolean;
}

/** A request whose reply reached the client, in seconds of traffic. */
export interface Outcome {
  at: number;
  /** Calls it needed. */
  calls: number;
  result: Packet['result'];
}

export interface Burst {
  id: number;
  kind: BurstKind;
  x: number;
  y: number;
  /** Seconds since it appeared. */
  age: number;
}

/** Visibility or intensity of each thing, from 0 to 1, eased between steps. */
export interface Levels {
  entities: Record<string, number>;
  links: Record<string, number>;
  overload: Record<string, number>;
  outage: Record<string, number>;
}

export interface MetricState {
  value: string;
  level: HealthLevel;
  /** Simulation time of the last change of value, while it is worth showing. */
  changedAt: number | null;
}

export interface SimulationState {
  /** Picks made by rotation so far. */
  rotation: number;
  /** Seed of the next random failure. */
  seed: number;
  step: number;
  algorithm: string;
  /** Seconds simulated, with or without traffic. */
  time: number;
  /** Seconds of traffic since the step started. */
  elapsed: number;
  /** Packets owed by the spawn rate. */
  backlog: number;
  /** Packets sent since the step started. */
  spawned: number;
  /** Requests chosen for each entity since the step or the algorithm changed. */
  received: Record<string, number>;
  nextId: number;
  packets: Packet[];
  bursts: Burst[];
  /** Only in steps with a circuit breaker. */
  circuit?: Circuit | undefined;
  arrivals: Arrival[];
  /** The ones of the window of the computed readings. */
  outcomes: Outcome[];
  levels: Levels;
  metrics: Record<string, MetricState>;
}

export const BURST_SECONDS: Record<BurstKind, number> = { ok: 0.45, fail: 0.65, degraded: 0.65 };
export const FLASH_SECONDS = 1.5;
/** A failure mark is largest and still opaque at this age. */
const STILL_FAILURE_AGE = BURST_SECONDS.fail * 0.45;
/** Fraction of the remaining distance that levels cover per second. */
const EASING = 5;
const SNAP = 0.005;
const PREVIEW_TICK = 1 / 30;
const LEVEL_GROUPS = ['entities', 'links', 'overload', 'outage'] as const;

export function clampStep(diagram: DiagramDefinition, step: number): number {
  return Math.max(0, Math.min(diagram.steps.length - 1, Math.trunc(step) || 0));
}

const stepOf = (diagram: DiagramDefinition, step: number): StepDefinition => diagram.steps[step]!;

/** The strategy a step fixes, or nothing where the choice of the reader applies. */
export function fixedAlgorithm(diagram: DiagramDefinition, step: number): string | undefined {
  const { retry } = stepOf(diagram, step);

  return retry === 'selected' ? undefined : retry;
}

/** Open connections of each server that the diagram lists. */
export function activeConnections(
  diagram: DiagramDefinition,
  { packets }: Pick<SimulationState, 'packets'>,
): Record<string, number> {
  const counts = Object.fromEntries((diagram.load?.entities ?? []).map((id) => [id, 0]));
  for (const { server } of packets) {
    if (server !== undefined && server in counts) counts[server]! += 1;
  }

  return counts;
}

export function isOutageDetected(diagram: DiagramDefinition, state: SimulationState): boolean {
  const { outage } = stepOf(diagram, state.step);

  return outage !== undefined && state.elapsed > outage.detectAfter;
}

/** Targets that got more calls than they can handle in the last window. */
function swamped(diagram: DiagramDefinition, { step, elapsed, arrivals }: Traffic): string[] {
  const capacity = diagram.calls?.capacity;
  if (!capacity || stepOf(diagram, step).hidesOverload) return [];
  const recent = arrivals.filter((call) => call.at > elapsed - capacity.seconds).length;

  return recent > capacity.calls
    ? stepOf(diagram, step).routing.targets.map((target) => target.entity)
    : [];
}

type Traffic = Pick<SimulationState, 'step' | 'elapsed' | 'arrivals'>;

function targetLevels(diagram: DiagramDefinition, state: Traffic): Levels {
  const step = stepOf(diagram, state.step);
  const on = (ids: readonly { id: string }[], active: readonly string[] = []) =>
    Object.fromEntries(ids.map(({ id }) => [id, active.includes(id) ? 1 : 0]));

  return {
    entities: on(diagram.entities, step.entities),
    links: on(diagram.links, step.links),
    overload: on(diagram.entities, [...(step.overloaded ?? []), ...swamped(diagram, state)]),
    outage: on(diagram.entities, step.outage ? [step.outage.entity] : []),
  };
}

function easeLevels(current: Levels, target: Levels, dt: number): Levels {
  const share = Math.min(1, dt * EASING);
  const ease = (from: Record<string, number>, to: Record<string, number>) =>
    Object.fromEntries(
      Object.entries(from).map(([id, value]) => {
        const goal = to[id]!;
        const next = value + (goal - value) * share;

        return [id, Math.abs(goal - next) < SNAP ? goal : next];
      }),
    );

  return Object.fromEntries(
    LEVEL_GROUPS.map((group) => [group, ease(current[group], target[group])]),
  ) as unknown as Levels;
}

/** Most retries that reached the target at once, among those of the window. */
function peakTogether(
  { togetherSeconds, history }: CallsDefinition,
  { arrivals, elapsed }: SimulationState,
): number {
  const retries = arrivals.filter((call) => call.retry);

  return retries
    .filter(({ at }) => at > elapsed - history.seconds)
    .reduce((peak, { at }) => {
      const together = retries.filter(
        (other) => other.at > at - togetherSeconds && other.at <= at,
      ).length;

      return Math.max(peak, together);
    }, 0);
}

/** A reading worked out from the calls of the last seconds. */
function computed(
  diagram: DiagramDefinition,
  state: SimulationState,
  { source, warnAt = Infinity, badAt = Infinity }: MetricDefinition,
): MetricReading {
  const { circuit, outcomes, elapsed } = state;
  const calls = diagram.calls!;
  if (source === 'circuit') {
    const names = calls.circuit;
    if (!circuit) return { value: names.none, level: 'none' };
    const levels = { closed: 'good', open: 'bad', 'half-open': 'warn' } as const;

    return { value: names[circuit.status], level: levels[circuit.status] };
  }

  const graded = (amount: number, value: string): MetricReading => ({
    value,
    level: amount >= badAt ? 'bad' : amount >= warnAt ? 'warn' : 'good',
  });
  if (source === 'together') {
    const peak = peakTogether(calls, state);

    return graded(peak, String(peak));
  }
  const recent = outcomes.filter(({ at }) => at > elapsed - calls.history.seconds);
  if (recent.length === 0) return { value: calls.pending, level: 'none' };
  if (source === 'attempts') {
    const mean = recent.reduce((sum, outcome) => sum + outcome.calls, 0) / recent.length;

    // The diagrams are written in Spanish.
    return graded(mean, mean.toFixed(1).replace('.', ','));
  }
  const ending = source === 'errors' ? 'error' : 'degraded';
  const matching = recent.filter(({ result }) => result === ending).length;
  const share = Math.round((100 * matching) / recent.length);

  return graded(share, `${share}%`);
}

function readMetrics(
  diagram: DiagramDefinition,
  state: SimulationState,
): Record<string, MetricState> {
  const step = stepOf(diagram, state.step);
  const readings = {
    ...step.metrics,
    ...step.metricsByAlgorithm?.[state.algorithm],
    ...(isOutageDetected(diagram, state) ? step.outage?.metricsAfter : undefined),
  };

  return Object.fromEntries(
    diagram.metrics.map((metric) => {
      const { id } = metric;
      const { value, level } = metric.source ? computed(diagram, state, metric) : readings[id]!;
      const previous = state.metrics[id];
      const changed = previous !== undefined && previous.value !== value;

      return [
        id,
        { value, level, changedAt: changed ? state.time : (previous?.changedAt ?? null) },
      ];
    }),
  );
}

const withMetrics = (diagram: DiagramDefinition, state: SimulationState): SimulationState => ({
  ...state,
  metrics: readMetrics(diagram, state),
});

/** Jumps every transition to its end. */
export function settle(diagram: DiagramDefinition, state: SimulationState): SimulationState {
  const metrics = Object.fromEntries(
    Object.entries(state.metrics).map(([id, metric]) => [id, { ...metric, changedAt: null }]),
  );

  return { ...state, levels: targetLevels(diagram, state), metrics };
}

/** Whether nothing would change on screen if only time passed, traffic aside. */
export function isSettled(diagram: DiagramDefinition, state: SimulationState): boolean {
  const target = targetLevels(diagram, state);

  return (
    LEVEL_GROUPS.every((group) =>
      Object.entries(state.levels[group]).every(([id, value]) => value === target[group][id]),
    ) &&
    Object.values(state.metrics).every(
      ({ changedAt }) => changedAt === null || state.time - changedAt >= FLASH_SECONDS,
    )
  );
}

export function createState(
  diagram: DiagramDefinition,
  { step = 0, algorithm = diagram.defaultAlgorithm } = {},
): SimulationState {
  const index = clampStep(diagram, step);
  const traffic = noTraffic(diagram, index);

  return withMetrics(diagram, {
    step: index,
    algorithm,
    time: 0,
    rotation: 0,
    seed: diagram.traffic.seed,
    nextId: 1,
    ...traffic,
    levels: targetLevels(diagram, { step: index, ...traffic }),
    metrics: {},
  });
}

/** A step before its first request. */
function noTraffic(diagram: DiagramDefinition, step: number) {
  const { breaker } = stepOf(diagram, step);

  return {
    elapsed: 0,
    // The first wave leaves as the step starts.
    backlog: diagram.traffic.wave?.size ?? 0,
    spawned: 0,
    received: {},
    packets: [] as Packet[],
    bursts: [] as Burst[],
    circuit: breaker && (breaker.startsOpen ? openCircuit(0) : closedCircuit()),
    arrivals: [] as Arrival[],
    outcomes: [] as Outcome[],
    // Every run of a step with calls waits the same random times, so it is the
    // one its texts describe.
    ...(diagram.calls && { seed: diagram.traffic.seed }),
  };
}

export function selectStep(
  diagram: DiagramDefinition,
  state: SimulationState,
  step: number,
): SimulationState {
  const index = clampStep(diagram, step);

  return withMetrics(diagram, { ...state, ...noTraffic(diagram, index), step: index });
}

export function selectAlgorithm(
  diagram: DiagramDefinition,
  state: SimulationState,
  algorithm: string,
): SimulationState {
  if (algorithm === state.algorithm) return state;
  // Retry strategies are compared from a clean start, not over leftover calls.
  const restart = stepOf(diagram, state.step).retry === 'selected';

  return withMetrics(diagram, {
    ...state,
    ...(restart ? noTraffic(diagram, state.step) : { received: {} }),
    algorithm,
  });
}

/** Restarts the step, bringing in again whatever it added to the previous one. */
export function replayStep(diagram: DiagramDefinition, state: SimulationState): SimulationState {
  const step = stepOf(diagram, state.step);
  const previous = diagram.steps[state.step - 1];
  const rewind = (levels: Record<string, number>, now: readonly string[], before?: readonly string[]) =>
    Object.fromEntries(
      Object.entries(levels).map(([id, value]) => [
        id,
        before && now.includes(id) && !before.includes(id) ? 0 : value,
      ]),
    );

  return withMetrics(diagram, {
    ...state,
    ...noTraffic(diagram, state.step),
    levels: {
      ...state.levels,
      entities: rewind(state.levels.entities, step.entities, previous?.entities),
      links: rewind(state.levels.links, step.links, previous?.links),
    },
  });
}

/** Spawns, moves and retires packets for `dt` seconds. */
function moveTraffic(
  diagram: DiagramDefinition,
  state: SimulationState,
  dt: number,
): SimulationState {
  const { traffic, clients, calls } = diagram;
  const step = stepOf(diagram, state.step);
  const breaker = step.breaker;
  const retrying = step.retry === 'selected' ? state.algorithm : step.retry;
  const retryStrategy = diagram.algorithms.find(({ id }) => id === retrying)?.strategy;
  const wait = retryStrategy?.kind === 'retry' ? retryStrategy.wait : 'none';
  let circuit = breaker && tickCircuit(state.circuit!, breaker, state.elapsed);
  let outcomes = calls
    ? state.outcomes.filter(({ at }) => at > state.elapsed - calls.history.seconds)
    : state.outcomes;
  let arrivals = calls
    ? state.arrivals.filter((call) => call.at > state.elapsed - calls.history.seconds - 1)
    : state.arrivals;
  const { via, targets } = step.routing;
  const geometry = getLinkGeometry(diagram);
  const strategy = diagram.algorithms.find(({ id }) => id === state.algorithm)!.strategy;
  const failing = targets.find((target) => target.entity === step.outage?.entity);
  const detected = isOutageDetected(diagram, state);
  const excluded = detected ? failing?.entity : undefined;
  // Once the failed server is cut off, the requests on their way to it are lost.
  const current = detected
    ? state.packets.filter((packet) => packet.server !== failing?.entity)
    : state.packets;

  let { nextId, backlog, spawned, rotation, seed } = state;
  const received = { ...state.received };
  const bursts: Burst[] = [...state.bursts];
  /** Open connections, kept up to date so each choice sees the ones before it. */
  const open = new Map<string, number>();
  const count = (entity: string, change: number) =>
    open.set(entity, (open.get(entity) ?? 0) + change);
  for (const { server } of current) if (server !== undefined) count(server, 1);

  /** Chooses the server of a request about to leave and opens its connection. */
  const assign = (packet: Packet): Packet => {
    const client = packet.client === undefined ? undefined : clients?.list[packet.client];
    const pick = pickTarget(
      step.routing,
      strategy,
      { rotation, active: (entity) => open.get(entity) ?? 0, clientIp: client?.ip },
      excluded,
    );
    const server = pick.target.entity;
    rotation = pick.rotation;
    count(server, 1);
    received[server] = (received[server] ?? 0) + 1;

    return { ...packet, route: [...via, pick.target.link], server };
  };

  /** Index of the client that sends the request with this position in the step. */
  const sender = (position: number) => {
    if (!clients) return undefined;
    const label = clients.sequence[position % clients.sequence.length];

    return clients.list.findIndex((client) => client.label === label);
  };

  /** Requests sent during these seconds. */
  const sent: Packet[] = [];
  const group = traffic.wave?.size ?? 1;
  backlog += dt * traffic.rate;
  while (backlog >= group) {
    backlog -= group;
    for (let place = 0; place < group; place += 1) {
      // The requests of a wave leave one right after another.
      const delay = place * (traffic.wave?.spacing ?? 0);
      const packet: Packet = {
        id: nextId++,
        route: [...via],
        segment: 0,
        distance: 0,
        returning: false,
        dwell: delay,
        hidden: delay > 0,
        client: sender(spawned),
      };
      spawned += 1;
      // Without shared links there is no stop on the way: chosen as it is sent.
      sent.push(via.length === 0 ? assign(packet) : packet);
    }
  }

  const failureRate = (link: string) =>
    link === failing?.link ? 1 : (step.failureRates?.[link] ?? traffic.failureRate);

  const processingSeconds = (id: string) =>
    step.processingSeconds?.[id] ??
    diagram.entities.find((entity) => entity.id === id)?.processingSeconds ??
    0;

  const burst = (kind: BurstKind, [x, y]: readonly [number, number]) => {
    bursts.push({ id: nextId++, kind, x, y, age: 0 });
  };

  const reply = (packet: Packet): Packet => ({
    ...packet,
    processing: undefined,
    returning: true,
    distance: 0,
    dwell: traffic.bounceDwell,
  });

  /** The reply to a request that makes no further call. */
  const giveUp = (packet: Packet): Packet => ({
    ...packet,
    route: [...via],
    segment: via.length - 1,
    distance: 0,
    returning: true,
    hidden: false,
    waiting: undefined,
    probe: undefined,
    result: step.fallback ? 'degraded' : 'error',
  });

  /** Makes the next call of a request, unless the circuit stops it. */
  const call = (packet: Packet): Packet => {
    const gate = circuit && admit(circuit);
    if (gate && !gate.allowed) return giveUp(packet);
    circuit = gate?.circuit;
    const placed = assign({ ...packet, route: [...via] });

    return {
      ...placed,
      segment: via.length,
      distance: 0,
      hidden: false,
      waiting: undefined,
      result: undefined,
      probe: gate?.probe || undefined,
      ...(calls && { attempt: (packet.attempt ?? 0) + 1 }),
    };
  };

  /** What the caller does with the reply to one of its calls. */
  const receive = (packet: Packet): Packet => {
    const ok = packet.result === undefined;
    if (circuit && breaker) {
      circuit = report(circuit, breaker, { ok, probe: packet.probe === true }, state.elapsed);
    }
    const reply = { ...packet, probe: undefined };
    if (ok) return reply;
    const blocked = circuit !== undefined && circuit.status !== 'closed';
    if (blocked || packet.attempt! >= calls!.maxAttempts) return giveUp(reply);
    const [random, nextSeed] = nextRandom(seed);
    seed = nextSeed;

    const waiting = retryDelay(wait, calls!, packet.attempt!, random);
    const again: Packet = {
      ...reply,
      route: [...via],
      segment: via.length - 1,
      distance: 0,
      returning: false,
      hidden: false,
      result: undefined,
      waiting,
    };

    // Without a wait the next call leaves at once.
    return waiting > 0 ? again : call(again);
  };

  /** The packet after `dt` seconds, or nothing once its journey is over. */
  const move = (packet: Packet): Packet | undefined => {
    let next = { ...packet };
    if (next.waiting !== undefined) {
      next.waiting -= dt;

      return next.waiting > 0 ? next : call(next);
    }
    if (next.processing !== undefined) {
      next.processing -= dt;

      return next.processing > 0 ? next : reply(next);
    }
    if (next.dwell > 0) {
      next.dwell -= dt;
      if (next.dwell > 0) return next;
      next.hidden = false;
    }
    // Stopped at the end of the shared links: the server is chosen on leaving.
    const leaving =
      packet.hidden &&
      !next.returning &&
      next.route.length === via.length &&
      next.segment === via.length - 1 &&
      next.distance > 0;
    if (leaving) next = call(next);

    const linkId = next.route[next.segment]!;
    const link = geometry.get(linkId)!;
    next.distance += traffic.speed * dt;
    if (next.distance < link.length) return next;

    const hop = (segment: number) => ({
      ...next,
      segment,
      distance: 0,
      dwell: traffic.segmentDwell,
      hidden: true,
    });

    if (next.returning) {
      // Back where the choice was made: the connection is over.
      if (next.server !== undefined && next.segment === via.length) {
        count(next.server, -1);
        next.server = undefined;
        if (calls) {
          next = receive(next);
          // It waits, calls again, or already set off with another reply.
          if (!next.returning || next.segment !== via.length) return next;
        }
      }
      if (next.segment > 0) return hop(next.segment - 1);
      burst(next.result === 'error' ? 'fail' : (next.result ?? 'ok'), link.from);
      if (calls) {
        const outcome = { at: state.elapsed, calls: next.attempt ?? 0, result: next.result };
        outcomes = [...outcomes, outcome];
      }

      return undefined;
    }

    if (next.segment < next.route.length - 1) return hop(next.segment + 1);
    if (next.route.length === via.length) {
      return { ...next, distance: link.length, dwell: traffic.segmentDwell, hidden: true };
    }

    if (calls) arrivals = [...arrivals, { at: state.elapsed, retry: next.attempt! > 1 }];
    const [value, nextSeed] = nextRandom(seed);
    seed = nextSeed;
    if (value < failureRate(linkId)) {
      burst('fail', link.to);
      // A caller learns of it from the reply; otherwise the request is lost.
      if (calls) return { ...reply(next), result: 'error' };
      if (next.server !== undefined) count(next.server, -1);

      return undefined;
    }
    const seconds = processingSeconds(next.server!);

    return seconds > 0 ? { ...next, distance: link.length, processing: seconds } : reply(next);
  };

  const moved = [...current, ...sent].flatMap((packet) => move(packet) ?? []);

  return {
    ...state,
    circuit,
    arrivals,
    outcomes,
    rotation,
    seed,
    nextId,
    backlog,
    spawned,
    received,
    packets: moved,
    bursts: bursts
      .map((item) => ({ ...item, age: item.age + dt }))
      .filter((item) => item.age < BURST_SECONDS[item.kind]),
  };
}

/**
 * Advances `dt` seconds. Without traffic only the transitions between steps
 * progress: packets and bursts stay frozen where they are.
 */
export function advance(
  diagram: DiagramDefinition,
  state: SimulationState,
  dt: number,
  traffic: boolean,
): SimulationState {
  const seconds = Math.max(0, dt);
  let next: SimulationState = {
    ...state,
    time: state.time + seconds,
    elapsed: traffic ? state.elapsed + seconds : state.elapsed,
    levels: easeLevels(state.levels, targetLevels(diagram, state), seconds),
  };
  if (traffic) next = moveTraffic(diagram, next, seconds);

  return withMetrics(diagram, next);
}

/** Shows one failure at the end of each link the step points the reader to. */
function markFailures(diagram: DiagramDefinition, state: SimulationState): SimulationState {
  const geometry = getLinkGeometry(diagram);
  const marks = (stepOf(diagram, state.step).stillFailures ?? []).map((link, index): Burst => {
    const [x, y] = geometry.get(link)!.to;

    return { id: state.nextId + index, kind: 'fail', x, y, age: STILL_FAILURE_AGE };
  });
  const covered = ({ x, y }: Burst) => marks.some((mark) => mark.x === x && mark.y === y);

  return {
    ...state,
    nextId: state.nextId + marks.length,
    bursts: [...state.bursts.filter((burst) => !covered(burst)), ...marks],
  };
}

/** A still moment of a step, with traffic on screen and nothing in transition. */
export function previewState(
  diagram: DiagramDefinition,
  step: number,
  algorithm: string,
): SimulationState {
  let state = createState(diagram, { step, algorithm });
  const ticks = Math.round(stepOf(diagram, state.step).previewSeconds / PREVIEW_TICK);
  for (let tick = 0; tick < ticks; tick += 1) {
    state = advance(diagram, state, PREVIEW_TICK, true);
  }

  return settle(diagram, markFailures(diagram, state));
}
