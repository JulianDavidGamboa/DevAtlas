// "Reintentos y degradación": a function calls a service that fails and recovers.
// Retries, backoff, jitter and the circuit breaker are all simulated; the times
// are stretched example values so that they can be followed on screen.
import type { DiagramDefinition, StepDefinition } from '../types';
import { LOAD_BALANCER_PEOPLE } from './load-balancer';

const CALLER = {
  entities: ['users', 'lambda', 'service'],
  links: ['entry', 'call'],
  routing: { via: ['entry'], targets: [{ entity: 'service', link: 'call' }], balance: 'rotate' },
  metrics: {},
} satisfies Partial<StepDefinition>;

/** The service rejects every call. */
const DOWN = { failureRates: { call: 1 } };

const BREAKER = { failureThreshold: 5, openSeconds: 6 };

export const retryAndDegradation: DiagramDefinition = {
  id: 'retry-and-degradation',
  label:
    'Diagrama animado: usuarios, una función Lambda y el servicio al que llama, con reintentos y un circuit breaker',
  size: { width: 640, height: 340 },
  compactCrop: { x: 26, width: 568 },
  entities: [
    {
      id: 'lambda',
      kind: 'function',
      label: 'Función Lambda',
      position: [320, 145],
      size: [36, 18, 30],
    },
    { id: 'users', kind: 'clients', label: 'Usuarios', position: [110, 250], size: [72, 36, 10] },
    { id: 'service', kind: 'server', label: 'Servicio', position: [530, 250], size: [36, 18, 30] },
  ],
  links: [
    { id: 'entry', from: 'users', to: 'lambda', startGap: 40, endGap: 30 },
    { id: 'call', from: 'lambda', to: 'service', startGap: 30, endGap: 30 },
  ],
  // The crowd of the load balancer, moved to where the users stand here.
  people: LOAD_BALANCER_PEOPLE.map(({ position: [x, y], color }) => ({
    position: [x + 10, y - 20] as const,
    color,
  })),
  traffic: {
    // A group of five every seven seconds: requests that arrive together fail
    // together, which is what jitter is for.
    rate: 5 / 7,
    speed: 220,
    segmentDwell: 0.12,
    bounceDwell: 0.1,
    failureRate: 0,
    // With it, jittered retries stay well apart for as long as anyone watches.
    seed: 40,
    wave: { size: 5, spacing: 0.1 },
  },
  calls: {
    maxAttempts: 3,
    baseSeconds: 2,
    capSeconds: 4,
    togetherSeconds: 0.5,
    // A healthy group fits; with its retries it does not.
    capacity: { calls: 6, seconds: 3 },
    pending: 'Midiendo',
    history: {
      label: 'Llamadas que llegan al servicio',
      seconds: 8,
      bucketSeconds: 0.25,
      scale: 5,
    },
    circuit: {
      badge: 'Circuito',
      none: 'No hay',
      closed: 'Cerrado',
      open: 'Abierto',
      'half-open': 'Semiabierto',
    },
  },
  algorithms: [
    { id: 'immediate', name: 'Inmediato', strategy: { kind: 'retry', wait: 'none' } },
    { id: 'backoff', name: 'Backoff exponencial', strategy: { kind: 'retry', wait: 'exponential' } },
    { id: 'jitter', name: 'Backoff con jitter', strategy: { kind: 'retry', wait: 'full-jitter' } },
  ],
  defaultAlgorithm: 'jitter',
  choiceLabel: 'Estrategia de reintento',
  legend: [
    { mark: 'request', label: 'petición' },
    { mark: 'reply', label: 'respuesta' },
    { mark: 'failure', label: 'fallo' },
    { mark: 'degraded', label: 'respuesta reducida' },
    { mark: 'waiting', label: 'número = intento' },
    { mark: 'cooldown', label: 'barra roja = espera del circuito' },
  ],
  metrics: [
    { id: 'circuit', label: 'Circuito', source: 'circuit' },
    { id: 'attempts', label: 'Llamadas / petición', source: 'attempts', warnAt: 1.5, badAt: 2.5 },
    { id: 'together', label: 'Reintentos a la vez', source: 'together', warnAt: 2, badAt: 5 },
    { id: 'errors', label: 'Errores', source: 'errors', warnAt: 1, badAt: 20 },
    // A reduced reply is a warning at worst: the user was served.
    { id: 'degraded', label: 'Reducidas', source: 'degraded', warnAt: 1 },
  ],
  steps: [
    // Stills come late enough for their metrics to have a value.
    { ...CALLER, retry: 'immediate', previewSeconds: 8.2 },
    { ...CALLER, ...DOWN, retry: 'immediate', previewSeconds: 11.6, stillFailures: ['call'] },
    {
      ...CALLER,
      ...DOWN,
      retry: 'selected',
      // The strategies differ in when calls arrive, not in how many.
      hidesOverload: true,
      previewSeconds: 14.2,
      stillFailures: ['call'],
    },
    {
      ...CALLER,
      ...DOWN,
      retry: 'selected',
      breaker: BREAKER,
      fallback: true,
      // Late enough for the readings to show that the calls stopped.
      previewSeconds: 22.4,
    },
    {
      ...CALLER,
      retry: 'selected',
      breaker: { ...BREAKER, startsOpen: true },
      fallback: true,
      // Late enough for the readings to hold only requests served again.
      previewSeconds: 22.8,
    },
  ],
};
