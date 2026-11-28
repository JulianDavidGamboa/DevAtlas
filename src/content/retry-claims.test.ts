// Everything the "Reintentos y degradación" guide says about its diagram, checked
// against the simulation. Each test pins the sentence and the behaviour that makes
// it true, so changing one without the other fails.
import { describe, expect, it } from 'vitest';
import { awsConceptSchema } from '../lib/content-schema';
import { toFrame } from '../lib/diagram/frame';
import { getLinkGeometry } from '../lib/diagram/geometry';
import { getDiagram } from '../lib/diagram/registry';
import {
  advance,
  createState,
  previewState,
  selectStep,
  settle,
  type Burst,
  type Packet,
  type SimulationState,
} from '../lib/diagram/simulation';

const modules = import.meta.glob<{ frontmatter: unknown }>('./aws/*.mdx', { eager: true });
const data = awsConceptSchema.parse(modules['./aws/reintentos-y-degradacion.mdx']!.frontmatter);
const diagram = getDiagram(data.diagram!);
const geometry = getLinkGeometry(diagram);
const ALGORITHMS = ['immediate', 'backoff', 'jitter'] as const;
type Algorithm = (typeof ALGORITHMS)[number];
const TICK = 1 / 30;
// Ten minutes: far longer than a reader watches one step.
const LONG = 600;
const WAVE = diagram.traffic.wave!.size;
const [FIRST_ENTRY, SERVICE_END] = [geometry.get('entry')!.from, geometry.get('call')!.to];

/** What the guide shows for a step while a strategy is selected. */
function guide(step: number, algorithm: Algorithm = 'jitter') {
  const { byAlgorithm, ...base } = data.steps![step]!;

  return { ...base, ...byAlgorithm?.[algorithm] };
}

interface Call {
  request: number;
  attempt: number;
  /** When it left the function. */
  left: number;
  circuit: string | undefined;
}

/** Plays a step, as chosen by a reader who was watching the one before it. */
function play(step: number, algorithm: Algorithm = 'jitter', seconds = LONG) {
  let state = settle(diagram, createState(diagram, { step: Math.max(0, step - 1), algorithm }));
  for (let tick = 0; tick < 150; tick += 1) state = advance(diagram, state, TICK, true);
  state = selectStep(diagram, state, step);

  const states: SimulationState[] = [];
  const bursts = new Map<number, Burst & { circuit: string | undefined }>();
  const calls = new Map<string, Call>();
  const packets = new Map<number, Packet>();
  /** Seconds each wait before a retry lasts, by the attempt that preceded it. */
  const waits = new Map<string, { attempt: number; seconds: number }>();

  for (let tick = 0; tick < Math.round(seconds / TICK); tick += 1) {
    state = advance(diagram, state, TICK, true);
    states.push(state);
    for (const burst of state.bursts) {
      if (!bursts.has(burst.id)) {
        bursts.set(burst.id, { ...burst, circuit: state.circuit?.status });
      }
    }
    for (const packet of state.packets) {
      packets.set(packet.id, packet);
      const key = `${packet.id}-${packet.attempt}`;
      if (packet.waiting !== undefined && !waits.has(key)) {
        waits.set(key, { attempt: packet.attempt!, seconds: packet.waiting });
      }
      if (packet.server === undefined || calls.has(key)) continue;
      calls.set(key, {
        request: packet.id,
        attempt: packet.attempt!,
        left: state.elapsed,
        circuit: state.circuit?.status,
      });
    }
  }

  const of = (kind: Burst['kind']) => [...bursts.values()].filter((burst) => burst.kind === kind);
  /** Attempts of each request whose reply is back at the users. */
  const finished = [...packets.keys()]
    .filter((id) => !state.packets.some((packet) => packet.id === id))
    .map((id) =>
      [...calls.values()].filter((call) => call.request === id).map((call) => call.attempt),
    );
  const statuses = states.map((each) => each.circuit?.status);

  return {
    state,
    states,
    packets,
    calls: [...calls.values()],
    waits: [...waits.values()],
    finished,
    statuses,
    of,
  };
}

const value = (state: SimulationState, id: string) => state.metrics[id]!.value;
const blanks = (states: SimulationState[]) =>
  states.flatMap((state) =>
    Object.entries(state.metrics).flatMap(([id, metric]) => (metric.value === '—' ? [id] : [])),
  );
const number = (state: SimulationState, id: string) => Number(value(state, id).replace(',', '.'));
const overloaded = (states: SimulationState[]) =>
  states.filter((state) => state.levels.overload.service! > 0.5);
// Too many values to spread into Math.max.
const largest = (numbers: number[]) => numbers.reduce((top, each) => Math.max(top, each), 0);
/** Tallest bar of retries ever drawn in the timeline. */
const tallest = (states: SimulationState[]) =>
  largest(
    states.flatMap((state) => toFrame(diagram, state).history!.bars.map((bar) => bar.retries)),
  );
const average = (numbers: number[]) => numbers.reduce((sum, each) => sum + each, 0) / numbers.length;

describe('the concept', () => {
  it('covers the retry and degradation skill with Lambda', () => {
    expect(data.skills).toEqual(['1.1.3']);
    expect(data.services).toEqual(['AWS Lambda']);
  });

  it('offers the three strategies the diagram simulates', () => {
    expect(data.algorithms).toEqual([...ALGORITHMS]);
    expect(diagram.algorithms.map(({ strategy }) => strategy)).toEqual([
      { kind: 'retry', wait: 'none' },
      { kind: 'retry', wait: 'exponential' },
      { kind: 'retry', wait: 'full-jitter' },
    ]);
    expect(diagram.defaultAlgorithm).toBe('jitter');
  });

  it('shows one configuration per strategy, and the SDK settings always', () => {
    const tied = data.examples!.flatMap((example) => example.algorithm ?? []);

    expect(tied).toEqual([...ALGORITHMS]);
    const untied = data.examples!.filter((example) => !example.algorithm);
    expect(untied).toHaveLength(1);
    expect(untied[0]!.code).toContain('retry_mode = standard');
    expect(untied[0]!.code).toContain('max_attempts = 3');
    expect(untied[0]!.code).toContain('AWS_MAX_ATTEMPTS');
  });

  // The column of the examples is narrow: longer lines would be cut off.
  it('writes examples that fit their column', () => {
    const long = data.examples!.flatMap((example) =>
      example.code.split('\n').filter((line) => line.length > 38),
    );

    expect(long).toEqual([]);
  });

  it('uses in both samples the limits that the diagram simulates', () => {
    for (const { code } of [data.code!.node, data.code!.python]) {
      expect(code).toContain(`MAX_ATTEMPTS = ${diagram.calls!.maxAttempts}`);
      expect(code).toContain(`FAILURE_THRESHOLD = ${diagram.steps[3]!.breaker!.failureThreshold}`);
      expect(code).toContain('Idempotency-Key');
      expect(code).toContain('degraded');
    }
  });

  it('adds up the worst case of the samples against the default function timeout', () => {
    const { code } = data.code!.node;
    const read = (name: string) => Number(code.match(new RegExp(`const ${name} = ([\\d_]+)`))![1]);
    const waits = Array.from({ length: read('MAX_ATTEMPTS') - 1 }, (_, retry) =>
      Math.min(read('CAP_MS'), read('BASE_MS') * 2 ** retry),
    );
    const worst =
      read('MAX_ATTEMPTS') * read('TIMEOUT_MS') + waits.reduce((sum, each) => sum + each, 0);

    const written = String(worst / 1000).replace('.', ',');
    expect(data.codeIntro).toContain(`En el peor caso suman ${written} segundos`);
    expect(data.codeIntro).toContain('3 segundos si no lo cambias');
    // The Python sample has to keep the same promise.
    const python = (name: string) =>
      Number(data.code!.python.code.match(new RegExp(`\n${name} = ([\\d.]+)`))![1]);
    expect(python('TIMEOUT_SECONDS') * 1000).toBe(read('TIMEOUT_MS'));
    expect(python('BASE_SECONDS') * 1000).toBe(read('BASE_MS'));
    expect(python('CAP_SECONDS') * 1000).toBe(read('CAP_MS'));
  });

  it('frames the samples as a read, so that a reduced reply is honest', () => {
    expect(data.codeIntro).toContain(
      'Las dos muestras leen recomendaciones: si el servicio no responde, una lista vacía es una respuesta reducida honesta. En una escritura habría que devolver un error.',
    );
  });

  const KEY_NOTE =
    'La clave de idempotencia permite al servicio reconocer una repetición; solo sirve si el servicio la respeta. Si la petición no trae la cabecera Idempotency-Key, la muestra usa el id de la invocación: sirve para los reintentos de esa invocación, pero si el cliente vuelve a enviar la petición, la clave cambia.';

  it('says what the fallback key covers', () => {
    expect(data.code!.node.note).toBe(KEY_NOTE);
    expect(data.code!.python.note.startsWith(`${KEY_NOTE} `)).toBe(true);
  });

  // The lifecycle page: unfinished background work resumes in a reused environment.
  it('says that the Python deadline stops waiting but cancels nothing', () => {
    expect(data.code!.python.note.slice(KEY_NOTE.length + 1)).toBe(
      'Al vencer el plazo, la muestra deja de esperar la llamada, pero no la cancela: si Lambda reutiliza el entorno, ese trabajo pendiente continúa. AWS recomienda terminarlo antes de salir de la función.',
    );
    expect(data.sources.map((source) => source.url)).toContain(
      'https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html',
    );
  });

  it('says that the SDKs already retry, with their current defaults', () => {
    expect(data.examplesIntro).toBe(
      'Si llamas a un servicio de AWS con un AWS SDK (la librería oficial de AWS para tu lenguaje) o con la AWS CLI (la herramienta de AWS para la línea de comandos), no añadas otro bucle: ya reintentan solos. Desde el 10 de noviembre de 2026, las versiones nuevas de casi todos usan por defecto el modo standard, con hasta 3 intentos en total (4 en DynamoDB). Depende de tu versión: en Python llega con botocore 1.44.0; en JavaScript, con @smithy/core 3.40.0. Comprueba cuál usa tu función, porque las anteriores se comportan distinto (boto3 usaba el modo legacy). Un max_attempts que tú pongas manda sobre ese valor, también en DynamoDB: con 3, pierde su cuarto intento. Puedes ponerlo en ~/.aws/config, el archivo de configuración compartido.',
    );
    const urls = data.sources.map((source) => source.url);
    for (const post of ['announcing-updated', 'updated-default']) {
      expect(urls).toContain(
        `https://aws.amazon.com/blogs/developer/${post}-retry-behavior-for-aws-sdks-and-tools/`,
      );
    }
  });

  it('explains each term where it first appears', () => {
    expect(data.summary).toContain('backoff (esperas cada vez más largas)');
    expect(guide(1).text).toContain('429 (demasiadas peticiones)');
    expect(guide(1).text).toContain('5xx (error del servidor)');
    expect(guide(2).text).toContain('Backoff es esperar antes de reintentar');
    expect(guide(3).text).toContain(
      'entorno de ejecución (el espacio aislado donde Lambda ejecuta tu función)',
    );
  });

  it('cites only dated official pages', () => {
    expect(data.sources.length).toBeGreaterThanOrEqual(8);
    for (const source of data.sources) {
      expect(source.checked).toEqual(new Date('2026-11-28'));
    }
    expect(new Set(data.sources.map((source) => source.url)).size).toBe(data.sources.length);
  });

  it('asks four questions', () => {
    expect(data.quiz).toHaveLength(4);
  });
});

describe('step 1, everything works', () => {
  const run = play(0);

  it('sends the requests in groups of five through the function to the service', () => {
    expect(guide(0).text).toBe(
      'Los usuarios llaman a una función Lambda: código tuyo que AWS ejecuta cuando llega una petición. Para responder, la función llama a otro servicio. Aquí las peticiones llegan en grupos de cinco.',
    );
    expect(WAVE).toBe(5);
    expect(run.states[0]!.packets).toHaveLength(WAVE);
    for (const packet of run.packets.values()) expect(packet.route[0]).toBe('entry');
  });

  it('makes a single call for each request and answers all of them', () => {
    expect(guide(0).watch).toBe(
      'Cada petición hace una sola llamada al servicio y vuelve con su respuesta.',
    );
    expect(guide(0).delta).toBe('estado inicial · 1 llamada por petición');
    expect(run.finished.length).toBeGreaterThan(50);
    for (const attempts of run.finished) expect(attempts).toEqual([1]);
    expect(run.of('fail')).toEqual([]);
    expect(run.of('degraded')).toEqual([]);
    expect(value(run.state, 'attempts')).toBe('1,0');
    expect(value(run.state, 'errors')).toBe('0%');
    expect(blanks(run.states)).toEqual([]);
    expect(overloaded(run.states)).toEqual([]);
  });
});

describe.each(ALGORITHMS)('step 2, the service fails (%s selected)', (algorithm) => {
  const run = play(1, algorithm);

  it('retries at once, up to three attempts, whatever is selected', () => {
    expect(guide(1, algorithm).text).toBe(
      'El servicio empieza a fallar. La función reintenta al instante: repite la llamada sin esperar, hasta 3 intentos en total. El servicio recibe el triple de llamadas justo cuando peor está. Reintentar solo sirve con errores temporales: un corte de red, un 429 (demasiadas peticiones) o, en general, un 5xx (error del servidor). La mayoría de los 4xx (errores en la propia petición) volverían a fallar. Y solo es seguro repetir operaciones idempotentes: hacerlas dos veces deja el mismo resultado que hacerlas una.',
    );
    expect(diagram.steps[1]!.retry).toBe('immediate');
    expect(run.waits).toEqual([]);
    for (const attempts of run.finished) expect(attempts).toEqual([1, 2, 3]);
    expect(value(run.state, 'attempts')).toBe('3,0');
    expect(blanks(run.states)).toEqual([]);
    const healthy = play(0, algorithm);
    expect(run.calls.length).toBeGreaterThan(2.7 * healthy.calls.length);
  });

  it('shows crosses at the service, numbered retries and a red glow', () => {
    expect(guide(1, algorithm).watch).toBe(
      'Las ✕ en el servicio, el número de intento en los paquetes que vuelven a salir y el brillo rojo del servicio cuando se acumulan las llamadas.',
    );
    const places = run.of('fail').map((burst) => `${burst.x},${burst.y}`);
    expect(places).toContain(SERVICE_END.join());
    const marks = run.states.flatMap((state) =>
      toFrame(diagram, state).packets.flatMap((packet) => packet.mark ?? []),
    );
    expect(new Set(marks)).toEqual(new Set(['2', '3']));
    expect(overloaded(run.states).length).toBeGreaterThan(0.25 * run.states.length);
  });

  it('ends every request in an error', () => {
    expect(guide(1, algorithm).delta).toBe(
      'reintentos inmediatos · 3 llamadas por petición · errores 100%',
    );
    expect(value(run.state, 'errors')).toBe('100%');
    expect(run.of('ok')).toEqual([]);
    expect(run.of('fail').map((burst) => `${burst.x},${burst.y}`)).toContain(FIRST_ENTRY.join());
  });
});

describe('step 3, choosing how to wait', () => {
  const runs = Object.fromEntries(
    ALGORITHMS.map((algorithm) => [algorithm, play(2, algorithm)]),
  ) as Record<Algorithm, ReturnType<typeof play>>;
  /** Seconds between the first and the last of the first retries of the first group. */
  const departureSpread = (algorithm: Algorithm) => {
    const left = runs[algorithm].calls
      .filter((call) => call.attempt === 2)
      .slice(0, WAVE)
      .map((call) => call.left);

    return Math.max(...left) - Math.min(...left);
  };
  const together = (algorithm: Algorithm) =>
    runs[algorithm].states.map((state) => Number(value(state, 'together')));

  it.each(['immediate', 'backoff'] as const)(
    'keeps reading the whole group once it has retried, with %s',
    (algorithm) => {
      const after = together(algorithm).slice(Math.ceil(20 / TICK));

      expect(after.length).toBeGreaterThan(1000);
      expect([...new Set(after)]).toEqual([WAVE]);
    },
  );

  it('retries at once without any wait', () => {
    expect(guide(2, 'immediate').text).toBe(
      'Inmediato: sin espera. Cada fallo vuelve a salir al momento, así que el grupo que falló junto reintenta junto.',
    );
    expect(guide(2, 'immediate').watch).toBe(
      'Ningún paquete espera en la función. «Reintentos a la vez» (el mayor número de reintentos que llegan en medio segundo, en los últimos 8 s) alcanza al grupo entero: 5.',
    );
    expect(runs.immediate.waits).toEqual([]);
    expect(value(runs.immediate.state, 'together')).toBe(String(WAVE));
    expect(diagram.calls!.togetherSeconds).toBe(0.5);
  });

  it('doubles the wait with exponential backoff and keeps the group together', () => {
    expect(guide(2, 'backoff').text).toBe(
      'Backoff exponencial. Backoff es esperar antes de reintentar; aquí la espera se duplica en cada intento. Pero el grupo que falló junto vuelve a llegar junto, solo que más tarde. Mientras el servicio siga caído, el total no baja: siguen siendo 3 llamadas por petición.',
    );
    expect(guide(2, 'backoff').watch).toBe(
      'Los paquetes esperan bajo la función y salen en bloque. «Reintentos a la vez» (el mayor número de reintentos que llegan en medio segundo, en los últimos 8 s) también llega a 5.',
    );
    const lasting = (attempt: number) =>
      average(
        runs.backoff.waits.filter((wait) => wait.attempt === attempt).map((wait) => wait.seconds),
      );

    expect(lasting(2) / lasting(1)).toBeCloseTo(2, 1);
    expect(departureSpread('backoff')).toBeLessThanOrEqual(0.5);
    expect(value(runs.backoff.state, 'together')).toBe(String(WAVE));
  });

  it('spreads the retries with jitter', () => {
    expect(guide(2).text).toBe(
      'Backoff con jitter. Backoff es esperar antes de reintentar, cada vez más. Jitter es azar en esa espera: cada reintento aguarda entre cero y un máximo que se duplica en cada intento. Así se separan las peticiones que fallaron juntas. Mientras el servicio siga caído, el total no baja: siguen siendo 3 llamadas por petición.',
    );
    expect(guide(2).watch).toBe(
      'Los paquetes esperan bajo la función y suelen salir escalonados. «Reintentos a la vez» (el mayor número de reintentos que llegan en medio segundo, en los últimos 8 s) suele quedar por debajo de 5: con azar es menos probable que lleguen todos juntos, aunque puede pasar.',
    );
    expect(departureSpread('jitter')).toBeGreaterThan(1);
    expect(tallest(runs.jitter.states)).toBeLessThanOrEqual(tallest(runs.backoff.states));
    // The longest wait before the first retry is the backoff one.
    const longest = Math.max(
      ...runs.jitter.waits.filter((wait) => wait.attempt === 1).map((wait) => wait.seconds),
    );
    expect(longest).toBeLessThanOrEqual(diagram.calls!.baseSeconds);
  });

  // Whatever the random numbers: the claim must not rest on the seed on show.
  it('makes a whole group arriving together less likely with jitter, for any seed', () => {
    const wholeGroups = (algorithm: Algorithm) => {
      let full = 0;
      let seen = 0;
      for (let seed = 1; seed <= 60; seed += 1) {
        const seeded = { ...diagram, traffic: { ...diagram.traffic, seed } };
        let state = createState(seeded, { step: 2, algorithm });
        for (let tick = 0; tick < 40 / TICK; tick += 1) {
          state = advance(seeded, state, TICK, true);
          if (state.elapsed < 20) continue;
          seen += 1;
          if (Number(value(state, 'together')) >= WAVE) full += 1;
        }
      }

      return full / seen;
    };

    expect(wholeGroups('immediate')).toBe(1);
    expect(wholeGroups('backoff')).toBe(1);
    expect(wholeGroups('jitter')).toBeLessThan(0.1);
  }, 60_000);

  // A glow made jitter look as bad as the others: the step compares arrivals.
  it.each(ALGORITHMS)('does not paint the service as overloaded with %s', (algorithm) => {
    // The glow of the previous step needs a moment to fade.
    const after = runs[algorithm].states.slice(90);

    expect(largest(after.map((state) => state.levels.overload.service!))).toBe(0);
    expect(previewState(diagram, 2, algorithm).levels.overload.service).toBe(0);
  });

  it.each(ALGORITHMS)('makes the same calls per request with %s', (algorithm) => {
    expect(guide(2, algorithm).delta).toBe(
      'con el servicio caído, 3 llamadas por petición con las tres estrategias · cambia cuándo llegan',
    );
    const run = runs[algorithm];

    expect(run.finished.length).toBeGreaterThan(30);
    for (const attempts of run.finished) expect(attempts).toEqual([1, 2, 3]);
    expect(value(run.state, 'attempts')).toBe('3,0');
    expect(value(run.state, 'errors')).toBe('100%');
    expect(blanks(run.states)).toEqual([]);
  });
});

describe.each(ALGORITHMS)('step 4, the circuit opens (%s)', (algorithm) => {
  const run = play(3, algorithm);
  const shown = guide(3, algorithm);
  const open = run.statuses.indexOf('open');

  it('opens after five consecutive failures and stops calling', () => {
    expect(shown.text).toBe(
      'Si el servicio sigue caído, repartir los reintentos no basta. Un circuit breaker (cortacircuitos) deja de llamar a un servicio que falla. En el diseño de este ejemplo, cuenta los fallos seguidos y con 5 se abre; la función responde entonces con una respuesta reducida, útil pero incompleta. Tras una espera deja pasar una sola llamada de prueba (estado semiabierto). Aquí falla, y vuelve a abrirse. Es un patrón que programas tú: no es una opción que actives en Lambda. El dibujo simplifica y muestra un circuito compartido. En Lambda, cada entorno de ejecución (el espacio aislado donde Lambda ejecuta tu función) guarda el suyo. Para compartirlo necesitas un almacén externo: la guía de AWS sobre este patrón usa una tabla de DynamoDB.',
    );
    expect(diagram.steps[3]!.breaker!.failureThreshold).toBe(5);
    expect(run.statuses[0]).toBe('closed');
    const lost = (state: SimulationState) =>
      state.packets.filter((packet) => packet.result === 'error').length;
    expect(open).toBeGreaterThan(0);
    // Failed replies that reached the function: one is on its way while its
    // packet holds the connection, and has arrived once it lets go.
    const onTheWay = (state: SimulationState) =>
      state.packets
        .filter((packet) => packet.result === 'error' && packet.server !== undefined)
        .map((packet) => `${packet.id}-${packet.attempt}`);
    const replied = new Set(run.states.slice(0, open).flatMap(onTheWay));
    const pending = new Set(onTheWay(run.states[open]!));
    expect([...replied].filter((key) => !pending.has(key))).toHaveLength(5);
    expect(run.states.slice(0, open).some((state) => lost(state) > 0)).toBe(true);
    expect(run.calls.filter((call) => call.circuit === 'open')).toEqual([]);
  });

  it('probes one call at a time and opens again', () => {
    const probes = run.calls.filter((call) => call.circuit === 'half-open');

    expect(probes.length).toBeGreaterThanOrEqual(3);
    for (let index = 1; index < probes.length; index += 1) {
      expect(probes[index]!.left - probes[index - 1]!.left).toBeGreaterThan(
        diagram.steps[3]!.breaker!.openSeconds,
      );
    }
    expect(run.statuses.slice(open)).not.toContain('closed');
    const reopened = run.statuses.filter(
      (status, index) => status === 'open' && run.statuses[index - 1] === 'half-open',
    );
    expect(reopened.length).toBeGreaterThanOrEqual(3);
  });

  it('shows the state, the cut link and the reduced replies', () => {
    expect(shown.watch).toBe(
      'El estado pasa de Cerrado a Abierto y el enlace se corta: a los usuarios vuelven rombos, las respuestas reducidas. De vez en cuando sale una sola prueba (Semiabierto). Recuerda: en Lambda habría un circuito por entorno de ejecución, no uno solo.',
    );
    const frameAt = (status: string) =>
      toFrame(diagram, run.states[run.statuses.indexOf(status as 'open')]!);

    expect(frameAt('closed').circuit!.label).toBe('Circuito: Cerrado');
    expect(frameAt('open').circuit!.label).toBe('Circuito: Abierto');
    expect(frameAt('half-open').circuit!.label).toBe('Circuito: Semiabierto');
    expect(frameAt('open').links.find(({ id }) => id === 'call')!.broken).toBe(true);
    for (const burst of run.of('degraded')) {
      expect([burst.x, burst.y]).toEqual([...FIRST_ENTRY]);
    }
    expect(run.of('degraded').length).toBeGreaterThan(30);
  });

  it('turns errors into reduced replies and relieves the service', () => {
    expect(shown.delta).toBe('+ circuit breaker · errores 0% · respuestas reducidas 100%');
    expect(value(run.state, 'errors')).toBe('0%');
    expect(value(run.state, 'degraded')).toBe('100%');
    expect(number(run.state, 'attempts')).toBeLessThan(0.5);
    expect(blanks(run.states)).toEqual([]);
    expect(run.calls.length).toBeLessThan(0.15 * play(2, algorithm).calls.length);
    expect(overloaded(run.states.slice(open + 150))).toEqual([]);
  });
});

describe.each(ALGORITHMS)('step 5, the service recovers (%s)', (algorithm) => {
  const run = play(4, algorithm);
  const shown = guide(4, algorithm);
  const closed = run.statuses.indexOf('closed');
  const probes = run.calls.filter((call) => call.circuit !== 'closed');

  it('starts open and closes after a single successful probe', () => {
    expect(shown.text).toBe(
      'El servicio vuelve a funcionar, pero la función aún no lo sabe: el circuito sigue abierto. Tras la espera, este ejemplo deja pasar una llamada de prueba. Mientras está en camino, las demás peticiones reciben la respuesta reducida. La prueba sale bien y el circuito se cierra.',
    );
    expect(run.statuses[0]).toBe('open');
    expect(probes).toHaveLength(1);
    expect(probes[0]!.circuit).toBe('half-open');
    expect(run.statuses.slice(closed).every((status) => status === 'closed')).toBe(true);
    expect(run.of('fail')).toEqual([]);
    const during = run
      .of('degraded')
      .filter((burst) => burst.circuit === 'half-open');
    expect(during.length).toBeGreaterThan(0);
  });

  it('goes through the three states and then calls the service for everyone', () => {
    expect(shown.watch).toBe(
      'El estado pasa de Abierto a Semiabierto y a Cerrado. Después, todas las peticiones vuelven a llegar al servicio. Las métricas miran los últimos 8 s: tardan un poco en reflejar la recuperación.',
    );
    expect(shown.delta).toBe('circuito cerrado · errores 0% · respuestas reducidas 0%');
    expect([
      value(run.state, 'attempts'),
      value(run.state, 'errors'),
      value(run.state, 'degraded'),
    ]).toEqual(['1,0', '0%', '0%']);
    expect(blanks(run.states)).toEqual([]);
    expect([...new Set(run.statuses)]).toEqual(['open', 'half-open', 'closed']);
    const before = new Set(
      run.states.slice(0, closed + 1).flatMap((state) => state.packets.map((packet) => packet.id)),
    );
    const later = [...run.packets.keys()].filter((id) => !before.has(id));
    const called = new Set(run.calls.map((call) => call.request));
    const settled = later.filter((id) => !run.state.packets.some((packet) => packet.id === id));

    expect(settled.length).toBeGreaterThan(30);
    for (const id of settled) expect(called.has(id)).toBe(true);
    expect(value(run.state, 'circuit')).toBe('Cerrado');
  });
});

describe('stills, for reduced motion and cards', () => {
  const still = (step: number, algorithm: Algorithm = 'jitter') =>
    previewState(diagram, step, algorithm);
  const frame = (step: number, algorithm?: Algorithm) =>
    toFrame(diagram, still(step, algorithm));

  it('shows calls on their way while everything works', () => {
    expect(frame(0).packets.filter((packet) => !packet.hidden).length).toBeGreaterThan(0);
  });

  it('shows crosses and retries while the service fails', () => {
    expect(frame(1).bursts.some((burst) => burst.kind === 'fail')).toBe(true);
    expect(frame(1).packets.some((packet) => !packet.hidden && packet.mark)).toBe(true);
    expect(frame(1).entities.find((entity) => entity.id === 'service')!.overload).toBeGreaterThan(0);
  });

  it.each(['backoff', 'jitter'] as const)('shows %s retries waiting', (algorithm) => {
    const state = still(2, algorithm);

    expect(state.packets.some((packet) => packet.waiting !== undefined)).toBe(true);
  });

  // With reduced motion the still is all a reader sees until pressing play.
  it.each([
    [0, '1,0', '0%'],
    [1, '3,0', '100%'],
    [2, '3,0', '100%'],
  ] as const)('reads in the still of step %i what its "Cambia" line says', (step, attempts, errors) => {
    for (const algorithm of ALGORITHMS) {
      const state = still(step, algorithm);

      expect([value(state, 'attempts'), value(state, 'errors')]).toEqual([attempts, errors]);
      expect(state.packets.length).toBeGreaterThan(0);
    }
  });

  it('already reads what the third step says about each strategy', () => {
    const together = (algorithm: Algorithm) => Number(value(still(2, algorithm), 'together'));

    expect(together('immediate')).toBe(WAVE);
    expect(together('backoff')).toBe(WAVE);
    expect(together('jitter')).toBeLessThan(WAVE);
  });

  it.each(ALGORITHMS)('shows the open circuit with a reduced reply (%s)', (algorithm) => {
    expect(still(3, algorithm).circuit!.status).toBe('open');
    expect(frame(3, algorithm).packets.some((packet) => packet.tone === 'degraded')).toBe(true);
  });

  it.each(ALGORITHMS)('shows calls that stopped in the open circuit (%s)', (algorithm) => {
    const state = still(3, algorithm);

    expect(number(state, 'attempts')).toBeLessThan(0.5);
    expect([value(state, 'errors'), value(state, 'degraded')]).toEqual(['0%', '100%']);
  });

  it.each(ALGORITHMS)('shows the recovery that the last step ends in (%s)', (algorithm) => {
    const state = still(4, algorithm);

    expect(state.circuit!.status).toBe('closed');
    expect([
      value(state, 'circuit'),
      value(state, 'attempts'),
      value(state, 'errors'),
      value(state, 'degraded'),
    ]).toEqual(['Cerrado', '1,0', '0%', '0%']);
    expect(state.packets.length).toBeGreaterThan(0);
    expect(state.packets.some((packet) => packet.result === 'degraded')).toBe(false);
  });

  it('explains the wait bar of the circuit badge', () => {
    expect(diagram.legend).toContainEqual({
      mark: 'cooldown',
      label: 'barra roja = espera del circuito',
    });
  });
});

describe('quiz', () => {
  const right = (index: number) => data.quiz![index]!.options[data.quiz![index]!.answer]!;

  it('says that an error in the request itself is not retried', () => {
    expect(data.quiz![0]!.q).toContain('400');
    expect(right(0)).toBe('Devolver el error sin reintentar: la misma petición volvería a fallar.');
    // The samples do the same.
    expect(data.code!.node.code).toContain('response.status === 429 || response.status >= 500');
  });

  it('says what jitter changes, and what it does not', () => {
    expect(right(1)).toBe('Reparte en el tiempo los reintentos de quienes fallaron juntos.');
    // Under contention jitter does save calls, so no option may deny or size that.
    expect(data.quiz![1]!.options).toEqual([
      'Alarga cada espera por encima del máximo del backoff.',
      'Reparte en el tiempo los reintentos de quienes fallaron juntos.',
      'Garantiza que el siguiente intento salga bien.',
    ]);
    expect(data.quiz![1]!.explain).toBe(
      'El azar separa las llegadas. Mientras el servicio sigue caído, cada petición agota igualmente sus intentos: para llamar menos hace falta un límite o un circuit breaker. Si el servicio solo está saturado, separar las llamadas también puede ahorrar intentos.',
    );
  });

  it('says what an open circuit does', () => {
    expect(right(2)).toBe('No llama al servicio y devuelve la respuesta reducida.');
  });

  it('multiplies the attempts of two layers that retry', () => {
    expect(right(3)).toBe(String(diagram.calls!.maxAttempts ** 2));
  });
});
