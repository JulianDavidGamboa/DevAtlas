// What to paint for a simulation state. Effects are computed from ages and
// levels here, so the painter needs no CSS animations.
import { getLinkGeometry } from './geometry';
import { hashTarget } from './routing';
import {
  activeConnections,
  BURST_SECONDS,
  FLASH_SECONDS,
  isOutageDetected,
  type Burst,
  type BurstKind,
  type MetricState,
  type Packet,
  type SimulationState,
} from './simulation';
import type { CircuitStatus, DiagramDefinition, HealthLevel } from './types';

export interface EntityFrame {
  id: string;
  opacity: number;
  /** Vertical offset while it drops into place. */
  offsetY: number;
  /** Opacity of the pulsing halo and of the warm tint of an overloaded entity. */
  glow: number;
  overload: number;
  /** How far it has gone out of service, from 0 to 1. */
  outage: number;
}

export interface LinkFrame {
  id: string;
  opacity: number;
  broken: boolean;
  /** Only the probe of a half-open circuit may cross it. */
  probing?: boolean;
}

export interface PacketFrame {
  id: number;
  x: number;
  y: number;
  reply: boolean;
  hidden: boolean;
  /**
   * Letter of its client, while the hash decides and it is where the hash says,
   * or the number of the call a retried request is on.
   */
  mark?: string | undefined;
  /** What a reply carries when it is not a normal one. */
  tone?: 'error' | 'degraded' | undefined;
}

export interface BurstFrame {
  id: number;
  kind: BurstKind;
  x: number;
  y: number;
  scale: number;
  opacity: number;
}

export interface ChipFrame {
  id: string;
  label: string;
  value: string;
  level: HealthLevel;
  /** Ring that flashes around a chip whose value changed. */
  ring: number;
  ringOpacity: number;
  lift: number;
  /** The new value fades and slides in. */
  valueOpacity: number;
  valueShift: number;
}

export interface LoadRow {
  id: string;
  label: string;
  trait: string | undefined;
  /** `off` is not in the step; `cut` was taken out of service. */
  status: 'on' | 'off' | 'cut';
  /** Open connections, and requests chosen for it since the step started. */
  active: number;
  received: number;
  /** How full its bar is, from 0 to 1, and whether that is a lot. */
  share: number;
  high: boolean;
  /** Clients the hash places on it, when the hash decides. */
  clients: string[] | undefined;
}

export interface LoadFrame {
  label: string;
  /** Hidden steps keep the room, so the drawing does not jump. */
  visible: boolean;
  rows: LoadRow[];
}

/** The circuit breaker, drawn beside the link it guards. */
export interface CircuitFrame {
  status: CircuitStatus;
  label: string;
  x: number;
  y: number;
  /** Share left of the wait of an open circuit, from 1 to 0. */
  wait: number;
}

/** Calls that reached the target in each slice of the last seconds. */
export interface HistoryFrame {
  label: string;
  seconds: number;
  /** Calls that fill the height of a bar. */
  scale: number;
  bars: { first: number; retries: number }[];
  calls: number;
  retries: number;
}

export interface DiagramFrame {
  entities: EntityFrame[];
  links: LinkFrame[];
  packets: PacketFrame[];
  bursts: BurstFrame[];
  chips: ChipFrame[];
  /** Only in diagrams that count connections. */
  loads: LoadFrame | undefined;
  /** Only in steps with a circuit breaker. */
  circuit?: CircuitFrame | undefined;
  /** Only in diagrams with calls. */
  history?: HistoryFrame | undefined;
}

const DROP_HEIGHT = 18;
/** Places for waiting requests on the front of a server, from its position. */
const WAITING_SLOTS = [
  [-21, 22],
  [0, 33],
  [21, 22],
] as const;
/** Waiting requests sit in rows below the caller: places per row and spacing. */
const QUEUE = { columns: 5, places: 10, gap: 21, top: 64 };
/** From the middle of a link to the badge of its circuit, clear of the caller. */
const BADGE = { right: 32, rise: 48 };
const PULSE_SECONDS = 1.3;
const VALUE_FADE_SECONDS = 0.42;

// Rounding keeps the markup short and identical between server and browser.
const tenth = (value: number) => Math.round(value * 10) / 10 || 0;
const hundredth = (value: number) => Math.round(value * 100) / 100 || 0;

function packetFrame(diagram: DiagramDefinition, packet: Packet): PacketFrame {
  const { from, to, length } = getLinkGeometry(diagram).get(packet.route[packet.segment]!)!;
  const [start, end] = packet.returning ? [to, from] : [from, to];
  const share = Math.min(1, packet.distance / length);

  return {
    id: packet.id,
    x: tenth(start[0] + (end[0] - start[0]) * share),
    y: tenth(start[1] + (end[1] - start[1]) * share),
    reply: packet.returning,
    hidden: packet.hidden,
    ...(packet.result && { tone: packet.result }),
    // Retries on their way carry the number of the call.
    ...(!packet.returning && (packet.attempt ?? 0) > 1 && { mark: String(packet.attempt) }),
  };
}

/** Whether the address of the client decides where each request goes. */
function isHashing(diagram: DiagramDefinition, { step, algorithm }: SimulationState): boolean {
  const { kind } = diagram.algorithms.find(({ id }) => id === algorithm)!.strategy;

  return kind === 'hash' && diagram.steps[step]!.routing.balance === 'selected';
}

/** Targets of the step that the health check has not taken out of service. */
function healthyTargets(diagram: DiagramDefinition, state: SimulationState) {
  const step = diagram.steps[state.step]!;
  const cut = isOutageDetected(diagram, state) ? step.outage!.entity : undefined;

  return step.routing.targets.filter((target) => target.entity !== cut);
}

/**
 * The letter of a request, left out when it has a route to another server than
 * the one listed for its client: it was placed before the list changed.
 */
function letterOf(
  diagram: DiagramDefinition,
  state: SimulationState,
  packet: Packet,
): string | undefined {
  const client = packet.client === undefined ? undefined : diagram.clients?.list[packet.client];
  if (!client) return undefined;

  const { via } = diagram.steps[state.step]!.routing;
  const placed = packet.route.length > via.length;
  const listed = hashTarget(client.ip, healthyTargets(diagram, state)).link;

  return placed && packet.route.at(-1) !== listed ? undefined : client.label;
}

function packetFrames(diagram: DiagramDefinition, state: SimulationState): PacketFrame[] {
  const hashing = isHashing(diagram, state);
  /** Requests already placed at each server. */
  const waiting = new Map<string, number>();
  let queued = 0;

  return state.packets.map((packet) => {
    const base = packetFrame(diagram, packet);
    const frame = hashing ? { ...base, mark: letterOf(diagram, state, packet) } : base;
    if (packet.waiting !== undefined) {
      const place = queued;
      queued += 1;
      const caller = diagram.links.find(({ id }) => id === packet.route.at(-1))!.to;
      const [x, y] = diagram.entities.find(({ id }) => id === caller)!.position;
      const column = place % QUEUE.columns;
      const row = Math.floor(place / QUEUE.columns);

      return {
        ...frame,
        x: tenth(x + (column - (QUEUE.columns - 1) / 2) * QUEUE.gap),
        y: y + QUEUE.top + row * QUEUE.gap,
        hidden: place >= QUEUE.places,
        mark: String(packet.attempt! + 1),
      };
    }
    if (packet.processing === undefined) return frame;

    const place = waiting.get(packet.server!) ?? 0;
    waiting.set(packet.server!, place + 1);
    const [x, y] = diagram.entities.find(({ id }) => id === packet.server)!.position;
    const [dx, dy] = WAITING_SLOTS[Math.min(place, WAITING_SLOTS.length - 1)]!;

    return { ...frame, x: x + dx, y: y + dy, hidden: place >= WAITING_SLOTS.length };
  });
}

function loadFrame(diagram: DiagramDefinition, state: SimulationState): LoadFrame | undefined {
  const { load, clients } = diagram;
  if (!load) return undefined;

  const step = diagram.steps[state.step]!;
  const cut = isOutageDetected(diagram, state) ? step.outage!.entity : undefined;
  const healthy = healthyTargets(diagram, state);
  const active = activeConnections(diagram, state);
  const hashed = isHashing(diagram, state)
    ? clients?.list.map(({ label, ip }) => [label, hashTarget(ip, healthy).entity] as const)
    : undefined;

  return {
    label: load.label,
    visible: step.showsLoad === true,
    rows: load.entities.map((id) => {
      const { label, trait } = diagram.entities.find((entity) => entity.id === id)!;
      const open = active[id]!;

      return {
        id,
        label,
        trait,
        status: !step.entities.includes(id) ? 'off' : id === cut ? 'cut' : 'on',
        active: open,
        received: state.received[id] ?? 0,
        share: hundredth(Math.min(1, open / load.capacity)),
        high: open >= load.warnAt,
        clients: hashed?.flatMap(([client, server]) => (server === id ? [client] : [])),
      };
    }),
  };
}

function burstFrame({ id, kind, x, y, age }: Burst): BurstFrame {
  const progress = Math.min(1, age / BURST_SECONDS[kind]);
  // A reduced reply behaves as a success: it did reach the client.
  let scale: number;
  let opacity: number;

  if (kind !== 'fail') {
    scale = 0.8 + 1.2 * progress;
    opacity = 0.9 * (1 - progress);
  } else {
    // A failure pops, holds, and then grows while it fades.
    const fading = progress < 0.45 ? 0 : (progress - 0.45) / 0.55;
    scale = progress < 0.45 ? 0.7 + 0.55 * (progress / 0.45) : 1.25 + 1.05 * fading;
    opacity = 1 - fading;
  }

  return {
    id,
    kind,
    x: tenth(x),
    y: tenth(y),
    scale: hundredth(scale),
    opacity: hundredth(opacity),
  };
}

function chipFrame(
  { id, label }: { id: string; label: string },
  { value, level, changedAt }: MetricState,
  time: number,
): ChipFrame {
  const age = changedAt === null ? Number.POSITIVE_INFINITY : time - changedAt;
  let ring = 0;
  let ringOpacity = 0;
  let lift = 0;

  if (age < FLASH_SECONDS) {
    const progress = age / FLASH_SECONDS;
    if (progress < 0.15) {
      const rise = progress / 0.15;
      ring = 4 * rise;
      ringOpacity = 0.55 * rise;
      lift = -2 * rise;
    } else {
      const fall = (progress - 0.15) / 0.85;
      ring = 4 + 6 * fall;
      ringOpacity = 0.55 * (1 - fall);
      lift = -2 * (1 - fall);
    }
  }
  const shown = age < VALUE_FADE_SECONDS ? age / VALUE_FADE_SECONDS : 1;

  return {
    id,
    label,
    value,
    level,
    ring: tenth(ring),
    ringOpacity: hundredth(ringOpacity),
    lift: tenth(lift),
    valueOpacity: hundredth(shown),
    valueShift: tenth((1 - shown) * 4),
  };
}

function circuitFrame(
  diagram: DiagramDefinition,
  { step, circuit, elapsed }: SimulationState,
): CircuitFrame | undefined {
  const { breaker, routing } = diagram.steps[step]!;
  if (!circuit || !breaker) return undefined;

  const { status, openedAt } = circuit;
  const { from, to } = getLinkGeometry(diagram).get(routing.targets[0]!.link)!;
  const names = diagram.calls!.circuit;

  return {
    status,
    label: `${names.badge}: ${names[status]}`,
    x: tenth((from[0] + to[0]) / 2 + BADGE.right),
    y: tenth((from[1] + to[1]) / 2 - BADGE.rise),
    wait:
      status === 'open'
        ? hundredth(Math.max(0, 1 - (elapsed - openedAt) / breaker.openSeconds))
        : 0,
  };
}

function historyFrame(
  diagram: DiagramDefinition,
  { arrivals, elapsed }: SimulationState,
): HistoryFrame | undefined {
  if (!diagram.calls) return undefined;

  const { label, seconds, bucketSeconds, scale } = diagram.calls.history;
  const bars = Array.from({ length: Math.round(seconds / bucketSeconds) }, () => ({
    first: 0,
    retries: 0,
  }));
  // Slices are fixed in time, so the bars move along instead of flickering.
  const slice = (at: number) => Math.floor(at / bucketSeconds);
  let calls = 0;
  let retries = 0;
  for (const call of arrivals) {
    const bar = bars[bars.length - 1 - (slice(elapsed) - slice(call.at))];
    if (!bar) continue;
    calls += 1;
    if (call.retry) retries += 1;
    bar[call.retry ? 'retries' : 'first'] += 1;
  }

  return { label, seconds, scale, bars, calls, retries };
}

export function toFrame(diagram: DiagramDefinition, state: SimulationState): DiagramFrame {
  const { levels, time } = state;
  const outageEntity = diagram.steps[state.step]!.outage?.entity;
  const detected = isOutageDetected(diagram, state);
  const pulse = 0.4 + 0.6 * (0.5 - 0.5 * Math.cos((time * 2 * Math.PI) / PULSE_SECONDS));
  const brokenLinks = new Set(
    detected
      ? diagram.steps[state.step]!.routing.targets.filter(
          (target) => target.entity === outageEntity,
        ).map((target) => target.link)
      : [],
  );

  const circuit = circuitFrame(diagram, state);
  const guarded = circuit && diagram.steps[state.step]!.routing.targets[0]!.link;
  if (guarded && circuit.status === 'open') brokenLinks.add(guarded);

  return {
    entities: diagram.entities.map(({ id }) => ({
      id,
      opacity: hundredth(levels.entities[id]!),
      offsetY: tenth(-(1 - levels.entities[id]!) * DROP_HEIGHT),
      glow: hundredth(levels.overload[id]! * 0.7 * pulse),
      overload: hundredth(levels.overload[id]! * 0.3),
      outage: hundredth(levels.outage[id]!),
    })),
    links: diagram.links.map(({ id }) => ({
      id,
      opacity: hundredth(levels.links[id]!),
      broken: brokenLinks.has(id),
      ...(diagram.calls && { probing: id === guarded && circuit!.status === 'half-open' }),
    })),
    packets: packetFrames(diagram, state),
    bursts: state.bursts.map(burstFrame),
    chips: diagram.metrics.map((metric) => chipFrame(metric, state.metrics[metric.id]!, time)),
    loads: loadFrame(diagram, state),
    ...(circuit && { circuit }),
    ...(diagram.calls && { history: historyFrame(diagram, state) }),
  };
}
