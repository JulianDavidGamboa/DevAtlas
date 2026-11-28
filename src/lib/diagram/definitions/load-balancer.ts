// "Balanceo de carga", from design/Concept.dc.html. Unlike the design, the three
// algorithms are simulated: they work from the open connections and the client
// addresses instead of sharing the traffic out by fixed weights.
import type {
  DiagramDefinition,
  EntityDefinition,
  HealthLevel,
  LinkDefinition,
  MetricReading,
  MetricReadings,
  RoutingDefinition,
  TargetDefinition,
} from '../types';

const SERVER_SIZE = [36, 18, 30] as const;

/** Back to front, so nearer blocks overlap farther ones. */
export const LOAD_BALANCER_ENTITIES: readonly EntityDefinition[] = [
  {
    id: 'serverB',
    kind: 'server',
    label: 'Servidor 2',
    position: [500, 70],
    size: SERVER_SIZE,
    processingSeconds: 0.3,
  },
  {
    id: 'serverA',
    kind: 'server',
    label: 'Servidor 1',
    position: [500, 175],
    size: SERVER_SIZE,
    processingSeconds: 0.3,
  },
  {
    id: 'balancer',
    kind: 'balancer',
    label: 'Balanceador',
    position: [290, 175],
    size: [34, 17, 24],
    compactLabelShift: 83,
  },
  { id: 'users', kind: 'clients', label: 'Usuarios', position: [100, 270], size: [72, 36, 10] },
  {
    id: 'serverC',
    kind: 'server',
    label: 'Servidor 3',
    position: [500, 280],
    size: SERVER_SIZE,
    // The slow one: it is what tells the algorithms apart.
    processingSeconds: 2.2,
    trait: 'lento',
  },
];

export const LOAD_BALANCER_LINKS: readonly LinkDefinition[] = [
  { id: 'direct', from: 'users', to: 'serverA', startGap: 40, endGap: 40 },
  { id: 'entry', from: 'users', to: 'balancer', startGap: 40, endGap: 22 },
  { id: 'toA', from: 'balancer', to: 'serverA', startGap: 40, endGap: 42 },
  { id: 'toB', from: 'balancer', to: 'serverB', startGap: 24, endGap: 26 },
  { id: 'toC', from: 'balancer', to: 'serverC', startGap: 24, endGap: 26 },
];

export const LOAD_BALANCER_PEOPLE = [
  { position: [70, 272], color: 'blue' },
  { position: [88, 262], color: 'yellow' },
  { position: [112, 262], color: 'green' },
  { position: [130, 272], color: 'violet' },
  { position: [100, 284], color: 'orange' },
  { position: [76, 284], color: 'violet' },
] as const;

const A: TargetDefinition = { entity: 'serverA', link: 'toA' };
const B: TargetDefinition = { entity: 'serverB', link: 'toB' };
const C: TargetDefinition = { entity: 'serverC', link: 'toC' };

export const throughBalancer = (
  targets: readonly TargetDefinition[],
  balance: RoutingDefinition['balance'],
): RoutingDefinition => ({ via: ['entry'], targets, balance });

const reading = (value: string, level: HealthLevel = 'none'): MetricReading => ({ value, level });

function readings(p95: MetricReading, err: MetricReading, srv: MetricReading): MetricReadings {
  return { users: reading('12,000'), rps: reading('480'), p95, err, srv };
}

const SINGLE_SERVER = readings(reading('2.4 s', 'bad'), reading('17%', 'bad'), reading('1'));

const ALL_ON = {
  entities: ['users', 'balancer', 'serverA', 'serverB', 'serverC'],
  links: ['entry', 'toA', 'toB', 'toC'],
};

export const loadBalancer: DiagramDefinition = {
  id: 'load-balancer',
  label: 'Diagrama animado: usuarios, balanceador y servidores intercambiando peticiones',
  size: { width: 640, height: 340 },
  compactCrop: { x: 24, width: 532 },
  entities: LOAD_BALANCER_ENTITIES,
  links: LOAD_BALANCER_LINKS,
  people: LOAD_BALANCER_PEOPLE,
  traffic: {
    rate: 2.6,
    speed: 155,
    segmentDwell: 0.16,
    bounceDwell: 0.12,
    // Only the steps that say so lose requests, so every other mark has a cause.
    failureRate: 0,
    seed: 20,
  },
  // The addresses are chosen so that their CRC-32 places A and D on server 1, B
  // and E on server 2 and C and F on server 3. Without server 2, B, D, E and F
  // change places.
  clients: {
    list: [
      { label: 'A', ip: '10.0.1.15' },
      { label: 'B', ip: '10.0.2.24' },
      { label: 'C', ip: '10.0.3.15' },
      { label: 'D', ip: '10.0.4.10' },
      { label: 'E', ip: '10.0.5.24' },
      { label: 'F', ip: '10.0.6.10' },
    ],
    // A is the busiest. B and E go first, so a step always starts with requests
    // for server 2 under IP hash.
    sequence: ['B', 'A', 'E', 'A', 'C', 'A', 'D', 'F'],
  },
  load: {
    label: 'Conexiones activas',
    entities: ['serverA', 'serverB', 'serverC'],
    // Only the lone saturated server of step 2 gets this loaded.
    capacity: 12,
    warnAt: 8,
  },
  algorithms: [
    { id: 'round-robin', name: 'Round robin', strategy: { kind: 'rotate' } },
    { id: 'least-connections', name: 'Menos conexiones', strategy: { kind: 'least-connections' } },
    { id: 'ip-hash', name: 'Hash de IP', strategy: { kind: 'hash' } },
  ],
  defaultAlgorithm: 'round-robin',
  metrics: [
    { id: 'users', label: 'Usuarios' },
    { id: 'rps', label: 'Peticiones / s' },
    { id: 'p95', label: 'Latencia p95' },
    { id: 'err', label: 'Errores' },
    { id: 'srv', label: 'Servidores sanos' },
  ],
  steps: [
    {
      entities: ['users', 'serverA'],
      links: ['direct'],
      routing: { via: [], targets: [{ entity: 'serverA', link: 'direct' }], balance: 'rotate' },
      failureRates: { direct: 0.35 },
      overloaded: ['serverA'],
      metrics: SINGLE_SERVER,
      previewSeconds: 2.8,
      stillFailures: ['direct'],
    },
    {
      entities: ['users', 'balancer', 'serverA'],
      links: ['entry', 'toA'],
      routing: throughBalancer([A], 'rotate'),
      failureRates: { toA: 0.35 },
      showsLoad: true,
      overloaded: ['serverA'],
      // Saturated, it answers much later and its connections pile up.
      processingSeconds: { serverA: 4.5 },
      metrics: SINGLE_SERVER,
      // A moment with the pile at its height.
      previewSeconds: 7.4,
      stillFailures: ['toA'],
    },
    {
      ...ALL_ON,
      routing: throughBalancer([A, B, C], 'rotate'),
      showsLoad: true,
      metrics: readings(reading('180 ms', 'good'), reading('0.2%', 'good'), reading('3 / 3', 'good')),
      previewSeconds: 10.1,
    },
    {
      ...ALL_ON,
      routing: throughBalancer([A, B, C], 'selected'),
      showsLoad: true,
      // Round robin routes as in step 3. The latencies rank as the simulated
      // answers do: the more requests the slow server gets, the later they come.
      metrics: readings(reading('180 ms', 'good'), reading('0.1%', 'good'), reading('3 / 3', 'good')),
      metricsByAlgorithm: {
        'least-connections': { p95: reading('140 ms', 'good') },
        'ip-hash': { p95: reading('160 ms', 'good') },
      },
      previewSeconds: 10.1,
    },
    {
      ...ALL_ON,
      routing: throughBalancer([A, B, C], 'selected'),
      showsLoad: true,
      outage: {
        entity: 'serverB',
        // Late enough for every algorithm to send server 2 a couple of requests
        // and for their failures to be seen.
        detectAfter: 5.6,
        metricsAfter: {
          p95: reading('190 ms', 'warn'),
          err: reading('0.1%', 'good'),
          srv: reading('2 / 3', 'warn'),
        },
      },
      metrics: readings(reading('1.9 s', 'bad'), reading('6%', 'bad'), reading('3 / 3')),
      previewSeconds: 9,
      stillFailures: ['toB'],
    },
  ],
};
