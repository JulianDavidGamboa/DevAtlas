// Runs the code samples of "Reintentos y degradación" against a fake service, so
// that what the page teaches is what its code does.
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { awsConceptSchema } from '../lib/content-schema';

const modules = import.meta.glob<{ frontmatter: unknown }>('./aws/*.mdx', { eager: true });
const data = awsConceptSchema.parse(modules['./aws/reintentos-y-degradacion.mdx']!.frontmatter);
const NODE = data.code!.node.code;
const PYTHON = data.code!.python.code;
const URL_SETTING = 'https://service.test/recommendations';

/** What the fake service does with one call: a status, or no reply at all. */
type Outcome = number | 'network';

interface Sent {
  headers: Record<string, string>;
  body: string | undefined;
}

type Handler = (
  event: { body?: string; headers?: Record<string, string> },
  context: { awsRequestId: string },
) => Promise<{ statusCode: number; body: string }>;

/** The Node sample in a sandbox: fake service, clock, random numbers and logs. */
function loadNode({
  outcomes = [] as Outcome[],
  random = 0.5,
  env = { SERVICE_URL: URL_SETTING } as Record<string, string>,
  brokenBody = false,
} = {}) {
  const sent: Sent[] = [];
  const waits: number[] = [];
  const logs: string[] = [];
  const cancelled: number[] = [];
  const clock = { now: 1_000_000 };
  const queue = [...outcomes];
  const fetch = async (_url: string, options: { headers: Sent['headers']; body?: string }) => {
    sent.push({ headers: options.headers, body: options.body });
    const outcome = queue.shift() ?? 200;
    if (outcome === 'network') throw new TypeError('fetch failed');

    return {
      status: outcome,
      ok: outcome < 300,
      text: async () => {
        if (brokenBody) throw new TypeError('terminated');

        return `reply ${outcome}`;
      },
      body: { cancel: async () => void cancelled.push(outcome) },
    };
  };
  const log = (...parts: unknown[]) => void logs.push(parts.join(' '));
  const source = `${NODE.replace('export const handler', 'const handler')}\nreturn handler;`;
  const build = new Function(
    'process',
    'fetch',
    'console',
    'Math',
    'Date',
    'setTimeout',
    source,
  ) as (...globals: unknown[]) => Handler;
  const handler = build(
    { env },
    fetch,
    { log, warn: log, error: log },
    { random: () => random, min: Math.min },
    { now: () => clock.now },
    (done: () => void, milliseconds: number) => {
      waits.push(milliseconds);
      done();
    },
  );
  let requests = 0;
  const invoke = (headers: Record<string, string> = {}) =>
    handler({ body: '{"user":1}', headers }, { awsRequestId: `request-${(requests += 1)}` });

  return { invoke, sent, waits, logs, cancelled, clock };
}

const DEGRADED = { statusCode: 200, body: '{"degraded":true,"recommendations":[]}' };
const down = (calls: number): Outcome[] => Array<Outcome>(calls).fill(503);

describe('the Node.js sample', () => {
  it.each([
    [0.5, [50, 100]],
    [0.25, [25, 50]],
  ])('waits a random share (%f) of the doubling backoff', async (random, expected) => {
    const sample = loadNode({ outcomes: down(3), random });

    expect(await sample.invoke()).toEqual(DEGRADED);
    expect(sample.sent).toHaveLength(3);
    expect(sample.waits).toEqual(expected);
  });

  it('stops calling after five failed calls in a row', async () => {
    const sample = loadNode({ outcomes: down(10) });
    await sample.invoke();
    await sample.invoke();

    expect(sample.sent).toHaveLength(5);
    expect(await sample.invoke()).toEqual(DEGRADED);
    expect(sample.sent).toHaveLength(5);
  });

  it('probes once after the wait: a failure reopens, a success closes', async () => {
    const sample = loadNode({ outcomes: down(6) });
    await sample.invoke();
    await sample.invoke();
    sample.clock.now += 10_000;

    expect(await sample.invoke()).toEqual(DEGRADED);
    expect(sample.sent).toHaveLength(6);

    sample.clock.now += 10_000;
    expect(await sample.invoke()).toEqual({ statusCode: 200, body: 'reply 200' });
    expect(await sample.invoke()).toEqual({ statusCode: 200, body: 'reply 200' });
    expect(sample.sent).toHaveLength(8);
  });

  it.each([429, 500, 503, 'network' as const])('retries a failure of kind %s', async (outcome) => {
    const sample = loadNode({ outcomes: [outcome] });

    expect((await sample.invoke()).body).toBe('reply 200');
    expect(sample.sent).toHaveLength(2);
  });

  it('does not retry a request the service rejects', async () => {
    const sample = loadNode({ outcomes: [400] });

    expect(await sample.invoke()).toEqual({ statusCode: 400, body: 'reply 400' });
    expect(sample.sent).toHaveLength(1);
  });

  it('keeps the status of a rejection whose body cannot be read', async () => {
    const sample = loadNode({ outcomes: [404], brokenBody: true });

    expect(await sample.invoke()).toEqual({ statusCode: 404, body: '' });
    expect(sample.sent).toHaveLength(1);
  });

  it('retries a success whose body cannot be read', async () => {
    const sample = loadNode({ brokenBody: true });

    expect(await sample.invoke()).toEqual(DEGRADED);
    expect(sample.sent).toHaveLength(3);
  });

  it('cancels the bodies it will not read', async () => {
    const sample = loadNode({ outcomes: [429, 503] });
    await sample.invoke();

    expect(sample.cancelled).toEqual([429, 503]);
  });

  it('logs each failed call', async () => {
    const sample = loadNode({ outcomes: [503, 'network', 400] });
    await sample.invoke();

    expect(sample.logs).toEqual([
      'Service replied 503',
      'Call failed: TypeError',
      'Service replied 400',
    ]);
  });

  it.each(['idempotency-key', 'Idempotency-Key', 'IDEMPOTENCY-KEY'])(
    'sends the key received as %s on every attempt',
    async (name) => {
      const sample = loadNode({ outcomes: down(3) });
      await sample.invoke({ [name]: 'order-7' });

      expect(sample.sent.map((call) => call.headers['Idempotency-Key'])).toEqual([
        'order-7',
        'order-7',
        'order-7',
      ]);
    },
  );

  it('falls back to the id of the invocation, new on each one', async () => {
    const sample = loadNode({ outcomes: [503] });
    await sample.invoke();
    await sample.invoke();

    expect(sample.sent.map((call) => call.headers['Idempotency-Key'])).toEqual([
      'request-1',
      'request-1',
      'request-2',
    ]);
  });

  it('forwards the type of the body', async () => {
    const sample = loadNode();
    await sample.invoke({ 'Content-Type': 'application/json' });
    await sample.invoke();

    expect(sample.sent[0]).toMatchObject({
      headers: { 'Content-Type': 'application/json' },
      body: '{"user":1}',
    });
    expect(sample.sent[1]!.headers).not.toHaveProperty('Content-Type');
  });

  it('fails at start without the address of the service', () => {
    expect(() => loadNode({ env: {} })).toThrow('SERVICE_URL is not set');
  });
});

// Drives the Python sample with a fake urlopen and prints what happened.
const HARNESS = String.raw`
import io, json, os, sys, time, types, urllib.error, urllib.request

source = sys.stdin.read()
printed, waits, sent, result = [], [], [], {}
script, queue = {}, []

class Reply:
    def __init__(self, status, body): self.status, self.body = status, body
    def __enter__(self): return self
    def __exit__(self, *args): return False
    def read(self):
        if isinstance(self.body, Exception): raise self.body
        return self.body

class Broken(io.BytesIO):
    def read(self, *args): raise TimeoutError("slow error body")

def urlopen(request, timeout=None):
    sent.append({name.lower(): value for name, value in request.header_items()})
    outcome = queue.pop(0) if queue else 200
    if outcome == "slow":
        time.sleep(3)
        outcome = 200
    if outcome == "network": raise urllib.error.URLError("unreachable")
    if outcome == "broken-404":
        raise urllib.error.HTTPError(request.full_url, 404, "no", {}, Broken())
    if outcome == "bytes-400":
        raise urllib.error.HTTPError(request.full_url, 400, "no", {}, io.BytesIO(b"\xff"))
    if outcome >= 300:
        raise urllib.error.HTTPError(request.full_url, outcome, "no", {}, io.BytesIO(b"no"))
    return Reply(outcome, b"\xff" if script.get("bytes") else b"ok")

urllib.request.urlopen = urlopen

def load(url="https://service.test/recommendations"):
    os.environ.pop("SERVICE_URL", None)
    if url is not None: os.environ["SERVICE_URL"] = url
    module = {"__name__": "handler", "print": lambda *parts: printed.append(" ".join(map(str, parts)))}
    exec(compile(source, "handler.py", "exec"), module)
    module["random"] = types.SimpleNamespace(uniform=lambda low, high: waits.append([low, high]) or 0)
    return module

def run(name, outcomes, headers=None, invocations=1):
    printed.clear(); waits.clear(); sent.clear()
    module = load()
    queue[:] = outcomes
    started = time.monotonic()
    replies = [
        module["handler"]({"body": "q", "headers": headers}, types.SimpleNamespace(aws_request_id=f"request-{n}"))
        for n in range(1, invocations + 1)
    ]
    result[name] = {
        "replies": replies, "sent": list(sent), "waits": list(waits), "printed": list(printed),
        "seconds": time.monotonic() - started,
    }

run("down", [503] * 10, invocations=3)
run("limited", [429, "network"])
run("rejected", [400])
run("broken", ["broken-404"])
run("bytes", ["bytes-400"])
script["bytes"] = True
run("binary", [200])
script["bytes"] = False
run("headers", [503], {"IDEMPOTENCY-KEY": "order-7", "content-TYPE": "application/json"})
run("fallback", [503], None, invocations=2)
run("slow", ["slow", "slow", "slow"])
for name, url in (("unset", None), ("empty", ""), ("relative", "service/path")):
    try:
        load(url)
        result[name] = "loaded"
    except Exception as error:
        result[name] = str(error)
sys.__stdout__.write(json.dumps(result))
sys.__stdout__.flush()
os._exit(0)
`;

interface Run {
  replies: { statusCode: number; body: string }[];
  sent: Record<string, string>[];
  waits: [number, number][];
  printed: string[];
  seconds: number;
}

const python = ['python3', 'python'].find(
  (command) => spawnSync(command, ['--version']).status === 0,
);

describe.skipIf(!python)('the Python sample', () => {
  let results: Record<string, Run>;
  const load = () =>
    (results ??= JSON.parse(
      execFileSync(python!, ['-I', '-c', HARNESS], {
        input: PYTHON,
        encoding: 'utf8',
        timeout: 60_000,
      }),
    ));
  const degraded = { statusCode: 200, body: '{"degraded": true, "recommendations": []}' };

  it('waits between zero and the doubling backoff, and opens after five failures', () => {
    const { replies, sent, waits } = load().down!;

    expect(replies).toEqual([degraded, degraded, degraded]);
    expect(sent).toHaveLength(5);
    expect(waits).toEqual([
      [0, 0.1],
      [0, 0.2],
      [0, 0.1],
    ]);
  }, 60_000);

  it('retries what is temporary and logs each failed call', () => {
    const { limited, rejected } = load();

    expect(limited!.sent).toHaveLength(3);
    expect(limited!.printed).toEqual(['Service replied 429', 'Call failed: URLError']);
    expect(rejected!.sent).toHaveLength(1);
    expect(rejected!.replies).toEqual([{ statusCode: 400, body: 'no' }]);
    expect(rejected!.printed).toEqual(['Service replied 400']);
  });

  it('survives bodies that cannot be read or are not UTF-8', () => {
    const { broken, bytes, binary } = load();

    expect(broken!.replies).toEqual([{ statusCode: 404, body: '' }]);
    expect(bytes!.replies).toEqual([{ statusCode: 400, body: '�' }]);
    expect(binary!.replies).toEqual([{ statusCode: 200, body: '�' }]);
  });

  it('reads headers ignoring case and forwards the type of the body', () => {
    const { headers, fallback } = load();

    // urllib capitalizes header names; the harness lowers them again.
    expect(headers!.sent.map((call) => call['idempotency-key'])).toEqual(['order-7', 'order-7']);
    expect(headers!.sent[0]!['content-type']).toBe('application/json');
    expect(fallback!.sent.map((call) => call['idempotency-key'])).toEqual([
      'request-1',
      'request-1',
      'request-2',
    ]);
  });

  it('gives each call one overall deadline, however slow the service is', () => {
    const { slow } = load();

    expect(slow!.replies).toEqual([degraded]);
    expect(slow!.printed).toEqual(Array(3).fill('Call failed: deadline exceeded'));
    // Three deadlines of 0.8 s, far from the 9 s the fake service takes.
    expect(slow!.seconds).toBeGreaterThan(2.3);
    expect(slow!.seconds).toBeLessThan(4);
  });

  it('fails at start without a usable address', () => {
    const all = load() as unknown as Record<string, string>;

    for (const name of ['unset', 'empty', 'relative']) {
      expect(all[name]).toContain('SERVICE_URL');
    }
  });
});
