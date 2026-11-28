// Validates the real content files, whatever their number.
import { describe, expect, it } from 'vitest';
import { buildCatalog } from '../lib/catalog';
import { areaSchema, conceptSchema, glossarySchema } from '../lib/content-schema';
import { FEATURED_CONCEPT_SLUG } from '../lib/featured';
import { isSlug } from '../lib/slug';
import areas from './areas.json';
import glossary from './glossary.json';
import levelTest from './level-test.json';
import routes from './routes.json';

const modules = import.meta.glob<{ frontmatter: Record<string, unknown> }>('./concepts/**/*.mdx', {
  eager: true,
});

const entries = Object.entries(modules).map(([path, module]) => ({
  id: path.replace('./concepts/', '').replace(/\.mdx$/, ''),
  frontmatter: module.frontmatter,
}));

describe('content files', () => {
  it('has concept files', () => {
    expect(entries.length).toBeGreaterThan(0);
  });

  it.each(entries)('$id matches the concept schema', ({ frontmatter }) => {
    expect(conceptSchema.safeParse(frontmatter).error).toBeUndefined();
  });

  it('forms a consistent catalog with areas and glossary', () => {
    const catalog = buildCatalog({
      areas: areas.map(({ id, ...data }) => ({ id, data: areaSchema.parse(data) })),
      glossary: glossary.map((entry) => ({ id: entry.id, data: glossarySchema.parse(entry) })),
      concepts: entries.map(({ id, frontmatter }) => ({
        id,
        data: conceptSchema.parse(frontmatter),
      })),
    });

    expect(catalog.concepts).toHaveLength(entries.length);
    expect(catalog.concepts.map((concept) => concept.slug)).toContain(FEATURED_CONCEPT_SLUG);
  });

  it.each([
    ['area', areas],
    ['glossary', glossary],
    ['route', routes],
    ['level test', levelTest],
  ])('keeps %s ids unique slugs', (_name, items) => {
    const ids = items.map((item) => item.id);

    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
    expect(ids.filter((id) => !isSlug(id))).toEqual([]);
  });
});

describe('featured concept', () => {
  const data = conceptSchema.parse(
    entries.find((entry) => entry.id === FEATURED_CONCEPT_SLUG)!.frontmatter,
  );

  it('uses the load balancer diagram with its three algorithms', () => {
    expect(data.diagram).toBe('load-balancer');
    expect(data.algorithms).toEqual(['round-robin', 'least-connections', 'ip-hash']);
    expect(data.steps?.map((step) => step.title)).toEqual([
      'Un solo servidor',
      'Aparece el balanceador',
      'Más servidores',
      'Elegir el algoritmo',
      'Un servidor cae',
    ]);
  });

  it('explains the algorithm step for every algorithm', () => {
    const step = data.steps![3]!;

    expect(step.text).toMatch(/^Round robin/);
    expect(step.byAlgorithm?.['least-connections']?.text).toMatch(/^Menos conexiones/);
    expect(step.byAlgorithm?.['ip-hash']?.watch).toMatch(/servidor 1/i);
  });

  it('has an example per algorithm, expectations and a learning path', () => {
    expect(data.examples?.map((example) => example.algorithm)).toEqual(data.algorithms);
    expect(data.examples?.map((example) => example.code.split('\n')[1])).toEqual([
      '  # round robin (por defecto)',
      '  least_conn;',
      '  ip_hash;',
    ]);
    expect(data.senior).toHaveLength(3);
    expect(data.path).toEqual([
      'http-peticion-y-respuesta',
      'cache',
      'balanceo-de-carga',
      'circuit-breaker',
      'multi-region-y-failover',
    ]);
  });

  it('introduces its code samples as the design does', () => {
    expect(data.codeIntro).toBe(
      'El mismo balanceador en cinco lenguajes: los tres algoritmos del diagrama, health check y un uso mínimo.',
    );
  });

  it('asks four questions whose answers are spread over the options', () => {
    expect(data.quiz?.map((question) => question.answer)).toEqual([1, 2, 3, 0]);
    expect(data.quizResult?.perfect).toContain('balanceo de carga');
  });

  it.each([
    ['java', 'LoadBalancer.java', ['roundRobin', 'leastConnections', 'ipHash', 'checkHealth']],
    ['node', 'load-balancer.js', ['roundRobin', 'leastConnections', 'ipHash', 'checkHealth']],
    ['python', 'load_balancer.py', ['round_robin', 'least_connections', 'ip_hash', 'check_health']],
    ['go', 'main.go', ['RoundRobin', 'LeastConnections', 'IPHash', 'CheckHealth']],
    ['php', 'LoadBalancer.php', ['roundRobin', 'leastConnections', 'ipHash', 'checkHealth']],
  ] as const)('shows %s code with the three algorithms and a health check', (language, file, names) => {
    const sample = data.code![language];

    expect(sample.file).toBe(file);
    for (const name of names) expect(sample.code).toContain(name);
  });

  it('says what least connections counts, without claiming it measures load', () => {
    const texts = JSON.stringify([data.steps, data.quiz, data.code]);
    const step = data.steps![3]!.byAlgorithm!['least-connections']!;

    expect(texts).not.toMatch(/mira la carga|menos carga|menos trabajo|más cargado/);
    expect(step.text).toContain('menos conexiones activas');
    expect(data.quiz![1]!.q).toContain('peticiones en curso');
    expect(data.quiz![1]!.explain).toMatch(/peticiones en curso.*no mide su carga/);
  });

  it('says that IP hash keeps a client in place only while the healthy servers stay', () => {
    const step = data.steps![3]!.byAlgorithm!['ip-hash']!;

    expect(JSON.stringify([data.steps, data.quiz, data.code])).not.toMatch(
      /siempre en el mismo/,
    );
    expect(step.text).toContain('mientras no cambie el conjunto de servidores sanos');
    for (const sample of Object.values(data.code!)) {
      expect(sample.code).toMatch(/mientras no cambie la lista de servidores sanos/);
    }
  });

  it('chooses and counts in one step for least connections in Java and Go', () => {
    expect(data.code!.java.code).toContain('public synchronized Server leastConnections()');
    expect(data.code!.java.code).toContain('best.active().incrementAndGet();');
    expect(data.code!.go.code).toContain('lb.mu.Lock()\n\tdefer lb.mu.Unlock()');
    expect(data.code!.go.code).toContain('best.Active.Add(1)');
    // Counted once, by the method that chooses.
    expect(data.code!.java.code.match(/incrementAndGet/g)).toHaveLength(1);
    expect(data.code!.go.code.match(/Active\.Add\(1\)/g)).toHaveLength(1);
  });

  it('chooses and counts under a lock for least connections in PHP', () => {
    const { code, note } = data.code!.php;
    const start = code.indexOf('public function leastConnections()');
    const method = code.slice(start, code.indexOf('public function ipHash'));
    const order = [
      '$token = $this->lock();',
      'try {',
      '$alive = $this->alive();',
      'usort($alive,',
      'apcu_inc("lb:active:{$alive[0]}");',
      '} finally {',
      "if (apcu_fetch('lb:lock') === $token) {",
      "apcu_delete('lb:lock');",
    ];
    const found = order.map((line) => method.indexOf(line));

    expect(found).not.toContain(-1);
    expect(found).toEqual([...found].sort((a, b) => a - b));
    // Counted once, by the method that chooses.
    expect(code.match(/apcu_inc\("lb:active/g)).toHaveLength(1);
    expect(note).toContain('APCu 5.1.19+');
    expect(note).toContain('elegir y sumar vayan juntos');
  });

  it('gives up on the PHP lock after a bounded wait, with an explicit error', () => {
    const { code } = data.code!.php;
    const start = code.indexOf('private function lock(): int');
    const method = code.slice(start, code.indexOf('\n    }\n', start));

    expect(start).toBeGreaterThan(-1);
    // Longer than the life of a lock, which APCu counts in whole seconds.
    expect(method).toContain('$deadline = microtime(true) + 3;');
    expect(method).toContain("while (!apcu_add('lb:lock', $token, 1))");
    expect(method).toContain('if (microtime(true) >= $deadline) {');
    expect(method).toContain('throw new RuntimeException(');
    expect(code.match(/apcu_add\('lb:lock'/g)).toHaveLength(1);
  });

  it('states that releasing the PHP lock is not atomic', () => {
    expect(data.code!.php.note).toContain('comprobar el dueño y soltar el candado no es atómico');
  });

  it('takes any failure of the Python health check as a server down', () => {
    expect(data.code!.python.code).toContain('except Exception:');
    expect(data.code!.python.code).not.toContain('except OSError');
  });

  it('keeps the corrections made to the design samples', () => {
    expect(data.code!.python.code).toContain('with self._lock:\n                s.active -= 1');
    expect(data.code!.go.code).toContain('log.Fatal(http.ListenAndServe(":8080", nil))');
    expect(data.code!.php.code).not.toContain('curl_close');
    expect(data.code!.php.code).not.toContain('desde cron');
  });
});
