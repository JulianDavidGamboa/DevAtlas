// A diagram is pure data: entities, links, steps and routing policies. The engine
// interprets it, so a new diagram needs a definition and no new simulation code.
import type { Point } from '../isometric';

export type EntityKind = 'server' | 'balancer' | 'clients' | 'function';

export type HealthLevel = 'good' | 'warn' | 'bad' | 'none';

export type PersonColor = 'blue' | 'yellow' | 'green' | 'violet' | 'orange';

export interface EntityDefinition {
  id: string;
  kind: EntityKind;
  label: string;
  /** Center of the top face. */
  position: Point;
  /** Half width, half height and depth of the block. */
  size: readonly [width: number, height: number, depth: number];
  /** Moves the label down on narrow screens, where it would hit a link. */
  compactLabelShift?: number;
  /** Seconds it takes to answer a request. Immediate when absent. */
  processingSeconds?: number;
  /** Short note shown next to its connections, such as that it is slow. */
  trait?: string;
}

export interface LinkDefinition {
  id: string;
  from: string;
  to: string;
  /** Distance left free around each center. */
  startGap: number;
  endGap: number;
}

export interface TargetDefinition {
  /** Entity that receives the packet. */
  entity: string;
  /** Last link of the route to it. */
  link: string;
}

export interface RoutingDefinition {
  /** Links every packet crosses before reaching its target. */
  via: readonly string[];
  targets: readonly TargetDefinition[];
  /** `selected` follows the algorithm chosen by the reader. */
  balance: 'rotate' | 'selected';
}

export interface MetricReading {
  value: string;
  level: HealthLevel;
}

export type MetricReadings = Readonly<Record<string, MetricReading>>;

export type RetryWait = 'none' | 'exponential' | 'full-jitter';

export type CircuitStatus = 'closed' | 'open' | 'half-open';

export interface CallLimits {
  /** Longest wait before the first retry; it doubles on each one, up to the cap. */
  baseSeconds: number;
  capSeconds: number;
}

/**
 * How the entity at the end of the shared links calls its target: failed calls
 * travel back, may be retried and are counted.
 */
export interface CallsDefinition extends CallLimits {
  /** Calls per request, the first one included. */
  maxAttempts: number;
  /** Retries that reach the target within these seconds count as together. */
  togetherSeconds: number;
  /** The target shows as overloaded past this many calls in the window. */
  capacity: { calls: number; seconds: number };
  /** Reading shown until a request has finished within the window. */
  pending: string;
  /**
   * Timeline of the calls that reach the target; `scale` fills a bar. Its
   * seconds are also the window of the computed readings.
   */
  history: { label: string; seconds: number; bucketSeconds: number; scale: number };
  /** Names of the circuit breaker; `none` where a step has no breaker. */
  circuit: Record<CircuitStatus | 'badge' | 'none', string>;
}

export interface BreakerDefinition {
  /** Consecutive failed calls that open it. */
  failureThreshold: number;
  /** Seconds it stays open before letting a probe through. */
  openSeconds: number;
  startsOpen?: boolean;
}

/** A reading computed from the calls of the last seconds. */
export type MetricSource = 'circuit' | 'attempts' | 'together' | 'errors' | 'degraded';

export interface MetricDefinition {
  id: string;
  label: string;
  /** Computed readings; without it each step writes its own. */
  source?: MetricSource;
  /** Computed values from which the reading warns, and from which it is bad. */
  warnAt?: number;
  badAt?: number;
}

export type LegendMark =
  | 'request'
  | 'reply'
  | 'failure'
  | 'degraded'
  | 'waiting'
  | 'cooldown';

export interface OutageDefinition {
  entity: string;
  /**
   * Seconds of traffic until the health check cuts the entity off: it is not
   * chosen any more, and the requests on their way to it are lost.
   */
  detectAfter: number;
  /** Readings that replace the ones of the step once detected. */
  metricsAfter: MetricReadings;
}

export interface StepDefinition {
  /** Entities and links shown by the step. */
  entities: readonly string[];
  links: readonly string[];
  routing: RoutingDefinition;
  /** Probability of losing a packet at the end of a link. */
  failureRates?: Readonly<Record<string, number>>;
  overloaded?: readonly string[];
  /** Answer times that replace the ones of the entities, as when one is saturated. */
  processingSeconds?: Readonly<Record<string, number>>;
  /** Whether the open connections of each server are on show. */
  showsLoad?: boolean;
  outage?: OutageDefinition;
  /** Retry strategy of the failed calls: the reader's choice, or a fixed one. */
  retry?: string;
  breaker?: BreakerDefinition;
  /** Never paints the targets past their capacity, as where only timing differs. */
  hidesOverload?: boolean;
  /** A request that cannot be served gets a reduced reply instead of an error. */
  fallback?: boolean;
  /** Written readings, for the metrics that are not computed. */
  metrics: MetricReadings;
  metricsByAlgorithm?: Readonly<Record<string, MetricReadings>>;
  /** Seconds of traffic captured by the still frame. */
  previewSeconds: number;
  /** Links that end in a failure mark in the still frame, for the reader to see. */
  stillFailures?: readonly string[];
}

export type Strategy =
  /** One target after another. */
  | { kind: 'rotate' }
  /** The target with the fewest open connections, the first listed on a tie. */
  | { kind: 'least-connections' }
  /** Hash of the client address modulo the targets in service. */
  | { kind: 'hash' }
  /** Not a choice of target: how long to wait before retrying a failed call. */
  | { kind: 'retry'; wait: RetryWait };

export interface ClientDefinition {
  /** Single letter that identifies it in the drawing. */
  label: string;
  ip: string;
}

export interface ClientsDefinition {
  list: readonly ClientDefinition[];
  /** Labels in the order the requests are sent, repeated from the start of a step. */
  sequence: readonly string[];
}

export interface LoadDefinition {
  label: string;
  /** Servers listed, in order. */
  entities: readonly string[];
  /** Open connections that fill the bar, and from which it warns. */
  capacity: number;
  warnAt: number;
}

export interface AlgorithmDefinition {
  id: string;
  name: string;
  strategy: Strategy;
}

export interface TrafficDefinition {
  /** Packets per second. */
  rate: number;
  /** Units of the drawing per second. */
  speed: number;
  /** Seconds a packet waits between two links, and before replying. */
  segmentDwell: number;
  bounceDwell: number;
  /** Failure probability of the links a step says nothing about. */
  failureRate: number;
  /** Makes the random choices repeatable. */
  seed: number;
  /** Requests sent in groups, so many arrive together; `rate` stays the average. */
  wave?: { size: number; spacing: number };
}

export interface DiagramDefinition {
  id: string;
  /** Accessible description of the drawing. */
  label: string;
  size: { width: number; height: number };
  /** Horizontal crop used on narrow screens, so labels stay legible. */
  compactCrop?: { x: number; width: number };
  entities: readonly EntityDefinition[];
  links: readonly LinkDefinition[];
  people?: readonly { position: Point; color: PersonColor }[];
  traffic: TrafficDefinition;
  /** Who sends the requests, when their identity matters. */
  clients?: ClientsDefinition;
  load?: LoadDefinition;
  calls?: CallsDefinition;
  algorithms: readonly AlgorithmDefinition[];
  defaultAlgorithm: string;
  /** Heading of the selector. "Algoritmo de reparto" without it. */
  choiceLabel?: string;
  /** Meaning of the packet marks, when more than the usual three. */
  legend?: readonly { mark: LegendMark; label: string }[];
  metrics: readonly MetricDefinition[];
  steps: readonly StepDefinition[];
}
