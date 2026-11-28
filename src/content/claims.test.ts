// Everything the load balancer guide says about its diagram, checked against the
// simulation. Each test pins the sentence and the behaviour that makes it true, so
// changing one without the other fails.
import { describe, expect, it } from 'vitest';
import { conceptSchema } from '../lib/content-schema';
import { toFrame } from '../lib/diagram/frame';
import { getLinkGeometry } from '../lib/diagram/geometry';
import { getDiagram } from '../lib/diagram/registry';
import { pickTarget } from '../lib/diagram/routing';
import {
  activeConnections,
  advance,
  createState,
  isOutageDetected,
  previewState,
  selectStep,
  settle,
  type Burst,
  type Packet,
  type SimulationState,
} from '../lib/diagram/simulation';
import { FEATURED_CONCEPT_SLUG } from '../lib/featured';

const modules = import.meta.glob<{ frontmatter: unknown }>('./concepts/*.mdx', { eager: true });
const data = conceptSchema.parse(modules[`./concepts/${FEATURED_CONCEPT_SLUG}.mdx`]!.frontmatter);
const diagram = getDiagram('load-balancer');
const geometry = getLinkGeometry(diagram);
const SERVERS = ['serverA', 'serverB', 'serverC'] as const;
const ALGORITHMS = ['round-robin', 'least-connections', 'ip-hash'] as const;
type Algorithm = (typeof ALGORITHMS)[number];
const TICK = 1 / 30;
const LONG = 90;
/** Ticks until the traffic of a step has built up. */
const RAMP = Math.round(9 / TICK);

const rowsOf = (state: SimulationState) => toFrame(diagram, state).loads!.rows;
/** Servers flagged as loaded, once for each state that flags them. */
const flagged = (states: SimulationState[]) =>
  states.flatMap((state) => rowsOf(state).flatMap((row) => (row.high ? [row.id] : [])));
const meanActive = (states: SimulationState[], server: string) =>
  states.reduce((total, state) => total + activeConnections(diagram, state)[server]!, 0) /
  states.length;
/** A latency reading, such as "140 ms" or "2.4 s", in milliseconds. */
const millis = (value: string) => Number.parseFloat(value) * (value.endsWith(' ms') ? 1 : 1000);

/** What the guide shows for a step while an algorithm is selected. */
function guide(step: number, algorithm: Algorithm = 'round-robin') {
  const { byAlgorithm, ...base } = data.steps![step]!;

  return { ...base, ...byAlgorithm?.[algorithm] };
}

/** Plays a step, as chosen by a reader who was watching the one before it. */
function play(step: number, algorithm: Algorithm = 'round-robin', seconds = LONG) {
  let state = settle(
    diagram,
    createState(diagram, { step: Math.max(0, step - 1), algorithm }),
  );
  for (let tick = 0; tick < 150; tick += 1) state = advance(diagram, state, TICK, true);
  state = selectStep(diagram, state, step);

  const packets = new Map<number, Packet>();
  const bursts = new Map<number, Burst & { afterCut: boolean }>();
  const choices: { server: string; client: string; afterCut: boolean }[] = [];
  const chosen = new Set<number>();
  const states: SimulationState[] = [];
  const stops = new Set<number>();
  const chosenAt = new Map<number, number>();
  /** Seconds from the choice of a server until its reply is back. */
  const answers: number[] = [];

  for (let tick = 0; tick < Math.round(seconds / TICK); tick += 1) {
    state = advance(diagram, state, TICK, true);
    const afterCut = isOutageDetected(diagram, state);
    for (const packet of state.packets) {
      packets.set(packet.id, packet);
      if (packet.hidden && !packet.returning && packet.segment === 0) stops.add(packet.id);
      const since = chosenAt.get(packet.id);
      if (!packet.server && since !== undefined) {
        answers.push(state.time - since);
        chosenAt.delete(packet.id);
      }
      if (!packet.server || chosen.has(packet.id)) continue;
      chosen.add(packet.id);
      chosenAt.set(packet.id, state.time);
      const client = diagram.clients!.list[packet.client!]!.label;
      choices.push({ server: packet.server, client, afterCut });
    }
    for (const burst of state.bursts) {
      if (!bursts.has(burst.id)) bursts.set(burst.id, { ...burst, afterCut });
    }
    states.push(state);
  }

  const average = (server: string) =>
    states.reduce((total, each) => total + activeConnections(diagram, each)[server]!, 0) /
    states.length;
  const received = (server: string) => choices.filter((each) => each.server === server).length;
  const routes = new Set([...packets.values()].flatMap((packet) => packet.route));
  const of = (kind: Burst['kind']) => [...bursts.values()].filter((burst) => burst.kind === kind);
  const serversOf = (client: string, afterCut: boolean) => [
    ...new Set(
      choices
        .filter((each) => each.client === client && each.afterCut === afterCut)
        .map((each) => each.server),
    ),
  ];

  const answerSeconds = answers.reduce((total, each) => total + each, 0) / answers.length;

  return {
    state,
    states,
    packets,
    choices,
    stops,
    answerSeconds,
    average,
    received,
    routes,
    of,
    serversOf,
  };
}

const serversIn = (step: number) =>
  diagram.steps[step]!.entities.filter((id) => id.startsWith('server'));
const mostFrequent = () => {
  const { sequence } = diagram.clients!;
  const times = (label: string) => sequence.filter((each) => each === label).length;

  return [...new Set(sequence)].sort((a, b) => times(b) - times(a));
};

describe('step 1, a single server', () => {
  const run = play(0);

  it('sends everything to one machine and loses a request for every cross', () => {
    expect(guide(0).text).toBe(
      'Todo el tráfico llega a una única máquina. Cuando se satura, empieza a rechazar peticiones: cada ✕ es una petición perdida.',
    );
    expect(serversIn(0)).toEqual(['serverA']);
    expect([...run.routes]).toEqual(['direct']);
    const lost = run.of('fail').length;
    const answered = run.of('ok').length;

    expect(lost).toBeGreaterThan(5);
    // Every request sent is on its way, answered or marked with a cross.
    expect(lost + answered + run.state.packets.length).toBe(run.state.spawned);
  });

  it('glows red and shows the crosses at the end of the link', () => {
    expect(guide(0).watch).toBe('El brillo rojo del servidor y las ✕ rojas al final del enlace.');
    const index = diagram.entities.findIndex(({ id }) => id === 'serverA');

    expect(run.states.some((state) => toFrame(diagram, state).entities[index]!.overload > 0)).toBe(
      true,
    );
    for (const burst of run.of('fail')) {
      expect([burst.x, burst.y]).toEqual([...geometry.get('direct')!.to]);
    }
    expect(guide(0).delta).toBe('1 servidor · errores 17%');
    expect(diagram.steps[0]!.metrics.err!.value).toBe('17%');
  });
});

describe('step 2, the balancer appears', () => {
  const run = play(1);

  it('puts the balancer in front of the only server', () => {
    expect(guide(1).text).toBe(
      'Los clientes ya no hablan con el servidor: hablan con el balanceador, que es la nueva puerta de entrada.',
    );
    expect(guide(1).delta).toBe('+ balanceador · sigue 1 servidor');
    expect(serversIn(1)).toEqual(['serverA']);
    expect(run.routes.has('direct')).toBe(false);
    for (const packet of run.packets.values()) expect(packet.route[0]).toBe('entry');
  });

  it('stops every request briefly at the balancer', () => {
    expect(guide(1).watch).toBe(
      'Los paquetes hacen una parada breve en el balanceador antes de seguir.',
    );
    const moved = [...run.packets.values()].filter((packet) => packet.route.length > 1);

    expect(moved.length).toBeGreaterThan(20);
    for (const packet of moved) expect(run.stops.has(packet.id)).toBe(true);
    expect(diagram.traffic.segmentDwell).toBeLessThan(0.5);
  });
});

describe.each(ALGORITHMS)('step 3, more servers (%s selected)', (algorithm) => {
  const run = play(2, algorithm);
  const before = play(1, algorithm);

  it('leaves every machine with far less load than the lone server had', () => {
    expect(guide(2, algorithm).text).toBe(
      'Se añaden dos servidores. El balanceador reparte las peticiones y la carga por máquina baja.',
    );
    expect(serversIn(2)).toHaveLength(serversIn(1).length + 2);
    const alone = before.states.slice(RAMP);
    const lone = meanActive(alone, 'serverA');
    for (const server of SERVERS) {
      expect(meanActive(run.states.slice(RAMP), server)).toBeLessThan(0.5 * lone);
    }
    // No machine is ever flagged as loaded, while the lone one nearly always is.
    expect(flagged(run.states)).toEqual([]);
    expect(flagged(alone).length).toBeGreaterThan(0.9 * alone.length);
  });

  it('shows the same in the stills, with a failure only before', () => {
    const still = previewState(diagram, 1, algorithm);
    const [lone] = rowsOf(still);

    expect(lone!.high).toBe(true);
    expect(still.bursts.map(({ kind }) => kind)).toContain('fail');
    for (const row of rowsOf(previewState(diagram, 2, algorithm))) {
      expect(row.high).toBe(false);
      expect(row.active).toBeLessThanOrEqual(0.5 * lone!.active);
      expect(row.share).toBeLessThan(lone!.share);
    }
  });

  it('has no crosses and uses three routes', () => {
    expect(guide(2, algorithm).watch).toBe(
      'Las ✕ desaparecen y los paquetes se reparten entre tres rutas.',
    );
    expect(before.of('fail').length).toBeGreaterThan(0);
    expect(run.of('fail')).toEqual([]);
    expect(previewState(diagram, 2, algorithm).bursts.map(({ kind }) => kind)).not.toContain(
      'fail',
    );
    expect([...run.routes].sort()).toEqual(['entry', 'toA', 'toB', 'toC']);
    expect(guide(2, algorithm).delta).toBe('+ 2 servidores · errores 17% → 0.2%');
    expect([1, 2].map((step) => diagram.steps[step]!.metrics.err!.value)).toEqual(['17%', '0.2%']);
  });
});

describe('step 4, choosing the algorithm', () => {
  const runs = Object.fromEntries(
    ALGORITHMS.map((algorithm) => [algorithm, play(3, algorithm)]),
  ) as Record<Algorithm, ReturnType<typeof play>>;

  it('visits the servers in turn with round robin, whatever they have open', () => {
    expect(guide(3).text).toBe(
      'Round robin: cada petición va al siguiente servidor de la rotación, sin mirar su carga.',
    );
    expect(guide(3).watch).toBe(
      'Los paquetes visitan a los servidores en orden, uno tras otro. El servidor 3, más lento, acumula conexiones activas.',
    );
    const run = runs['round-robin'];

    // The rotation goes on from wherever the step before left it.
    const first = SERVERS.indexOf(run.choices[0]!.server as (typeof SERVERS)[number]);
    run.choices.forEach(({ server }, index) => expect(server).toBe(SERVERS[(first + index) % 3]));
    expect(run.average('serverC')).toBeGreaterThan(1.5 * run.average('serverA'));
    expect(run.average('serverC')).toBeGreaterThan(1.3 * run.average('serverB'));
  });

  it('prefers the fewest connections, which spares the slow server', () => {
    expect(guide(3, 'least-connections').text).toBe(
      'Menos conexiones: el balanceador prefiere al servidor con menos conexiones activas en ese momento. Si empatan, elige el primero de la lista.',
    );
    expect(guide(3, 'least-connections').watch).toBe(
      'El servidor 3, más lento, recibe menos peticiones y sus conexiones activas no se acumulan.',
    );
    const run = runs['least-connections'];

    // A tie goes to the server listed first under the drawing.
    expect(diagram.load!.entities[0]).toBe('serverA');
    const tie = pickTarget(
      diagram.steps[3]!.routing,
      { kind: 'least-connections' },
      { rotation: 7, active: () => 2 },
    );
    expect(tie.target.entity).toBe('serverA');
    expect(run.received('serverC')).toBeLessThan(0.7 * run.received('serverA'));
    expect(run.received('serverC')).toBeLessThan(0.8 * run.received('serverB'));
    expect(run.average('serverC')).toBeLessThan(0.75 * runs['round-robin'].average('serverC'));
    expect(diagram.entities.find(({ id }) => id === 'serverC')!.trait).toBe('lento');
  });

  it('keeps each client on one server with the hash, unevenly', () => {
    expect(guide(3, 'ip-hash').text).toBe(
      'Hash de IP: cada cliente cae en el mismo servidor mientras no cambie el conjunto de servidores sanos. Es útil para sesiones, pero reparte peor si unos clientes son muy activos.',
    );
    expect(guide(3, 'ip-hash').watch).toBe(
      'Cada letra es un cliente: sus peticiones van al mismo servidor. A es el más activo, así que el servidor 1 recibe más tráfico.',
    );
    const run = runs['ip-hash'];

    for (const { label } of diagram.clients!.list) {
      expect(run.serversOf(label, false)).toHaveLength(1);
    }
    for (const packet of toFrame(diagram, run.state).packets) expect(packet.mark).toBeDefined();
    expect(mostFrequent()[0]).toBe('A');
    expect(run.serversOf('A', false)).toEqual(['serverA']);
    expect(run.received('serverA')).toBeGreaterThan(1.5 * run.received('serverB'));
    expect(run.received('serverA')).toBeGreaterThan(1.5 * run.received('serverC'));
  });

  it('gives a different latency for each algorithm', () => {
    expect(guide(3).delta).toBe('latencia p95 según el algoritmo elegido');
    const readings = ALGORITHMS.map(
      (algorithm) => runs[algorithm].state.metrics.p95!.value,
    );

    expect(new Set(readings).size).toBe(3);
  });

  it('ranks the latency readings as the simulated answers rank', () => {
    const seconds = (algorithm: Algorithm) => runs[algorithm].answerSeconds;
    const shown = (algorithm: Algorithm) => millis(runs[algorithm].state.metrics.p95!.value);
    const [fastest, middle, slowest] = [...ALGORITHMS].sort((a, b) => seconds(a) - seconds(b));

    // Clearly apart, so the order is not noise.
    expect(seconds(middle!)).toBeGreaterThan(1.03 * seconds(fastest!));
    expect(seconds(slowest!)).toBeGreaterThan(1.03 * seconds(middle!));
    expect(shown(middle!)).toBeGreaterThan(shown(fastest!));
    expect(shown(slowest!)).toBeGreaterThan(shown(middle!));
    for (const algorithm of ALGORITHMS) {
      expect(runs[algorithm].state.metrics.p95!.level).toBe('good');
    }
  });

  it('reads in step 3 as round robin does here, since both route the same way', () => {
    const third = play(2).state.metrics.p95!;
    const { value, level } = runs['round-robin'].state.metrics.p95!;

    expect([third.value, third.level]).toEqual([value, level]);
  });
});

describe.each(ALGORITHMS)('step 5, a server falls (%s)', (algorithm) => {
  const run = play(4, algorithm, 30);
  const shown = guide(4, algorithm);

  it('loses some requests until the health check, then sends it nothing', () => {
    expect(shown.text).toMatch(
      /^El servidor 2 deja de responder\. Hasta que el health check lo detecta, algunas peticiones fallan; después el balanceador deja de enviarle tráfico\./,
    );
    const failures = run.of('fail');

    expect(failures.length).toBeGreaterThanOrEqual(2);
    expect(failures.filter((burst) => burst.afterCut)).toEqual([]);
    expect(run.choices.filter((each) => each.afterCut && each.server === 'serverB')).toEqual([]);
  });

  it('marks the failures on the way to server 2 and then breaks the link', () => {
    expect(shown.watch).toMatch(
      /^Las ✕ hacia el servidor 2 aparecen un instante y luego el enlace se corta\./,
    );
    for (const burst of run.of('fail')) {
      expect([burst.x, burst.y]).toEqual([...geometry.get('toB')!.to]);
    }
    const link = toFrame(diagram, run.state).links.find(({ id }) => id === 'toB')!;

    expect(link.broken).toBe(true);
    expect(shown.delta).toBe('servidor 2 caído · 2 de 3 sanos');
    expect(run.state.metrics.srv!.value).toBe('2 / 3');
  });
});

describe.each(ALGORITHMS)('step 5, the readings after the cut (%s)', (algorithm) => {
  const after = play(4, algorithm).states.filter(
    (state) => isOutageDetected(diagram, state),
  );
  const [lonely, loneStill] = [play(1, algorithm), previewState(diagram, 1, algorithm)];

  it('reads recovered only with every server far less loaded than the lone one', () => {
    const lone = meanActive(lonely.states.slice(RAMP), 'serverA');

    expect(after.length).toBeGreaterThan(1000);
    for (const server of SERVERS) {
      expect(meanActive(after, server)).toBeLessThan(0.65 * lone);
    }
    expect(flagged(after)).toEqual([]);
  });

  it('shows the same in the still', () => {
    const [lone] = rowsOf(loneStill);

    for (const row of rowsOf(previewState(diagram, 4, algorithm))) {
      expect(row.high).toBe(false);
      expect(row.active).toBeLessThanOrEqual(0.65 * lone!.active);
    }
  });

  it('gives a latency worse than with three servers and far better than with one', () => {
    const { value, level } = after.at(-1)!.metrics.p95!;
    const { metrics, metricsByAlgorithm } = diagram.steps[3]!;
    const withThree = metricsByAlgorithm?.[algorithm]?.p95 ?? metrics.p95!;

    expect(level).toBe('warn');
    expect(millis(value)).toBeGreaterThan(millis(withThree.value));
    expect(millis(value)).toBeLessThan(millis(diagram.steps[1]!.metrics.p95!.value));
  });
});

describe('step 5, what only IP hash does', () => {
  const run = play(4, 'ip-hash', 30);
  const labels = diagram.clients!.list.map(({ label }) => label);
  const moved = labels.filter(
    (label) => run.serversOf(label, false)[0] !== run.serversOf(label, true)[0],
  );

  it('says that clients move, also some that were not on the fallen server', () => {
    expect(guide(4, 'ip-hash').text).toBe(
      `${guide(4).text} Con este hash (el resto entre los servidores sanos), varios clientes cambian de servidor, también algunos que no estaban en el que cayó.`,
    );
    expect(moved.length).toBeGreaterThan(2);
    expect(moved.some((label) => run.serversOf(label, false)[0] !== 'serverB')).toBe(true);
  });

  it('names the letters that change server', () => {
    expect(guide(4, 'ip-hash').watch).toBe(
      `${guide(4).watch} Después del corte, las letras B, D, E y F cambian de servidor.`,
    );
    expect(moved).toEqual(['B', 'D', 'E', 'F']);
  });

  it.each(['round-robin', 'least-connections'] as const)('adds nothing for %s', (algorithm) => {
    expect(guide(4, algorithm)).toEqual(guide(4));
  });
});

describe('quiz', () => {
  it('describes what each algorithm looks at', () => {
    const { q, options, answer, explain } = data.quiz![1]!;

    expect(q).toContain('peticiones en curso');
    expect(options[answer]).toBe('Menos conexiones');
    expect(explain).toContain('elige el que tiene menos');
    expect(explain).toContain('Round robin y hash no miran ese dato.');
    const { routing } = diagram.steps[3]!;
    const busyFirst = (entity: string) => (entity === 'serverC' ? 0 : 9);
    const pick = (kind: 'rotate' | 'least-connections' | 'hash', active: typeof busyFirst) =>
      pickTarget(routing, { kind }, { rotation: 1, active, clientIp: '10.0.1.15' }).target.entity;

    expect(pick('least-connections', busyFirst)).toBe('serverC');
    for (const kind of ['rotate', 'hash'] as const) {
      expect(pick(kind, busyFirst)).toBe(pick(kind, () => 0));
    }
  });
});
