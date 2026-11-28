// Integrity of every registered diagram, plus the values of the approved design.
import { describe, expect, it } from 'vitest';
import { DIAGRAM_IDS, findDiagram, getDiagram } from './registry';

describe('diagram registry', () => {
  it('finds a diagram by its id', () => {
    expect(getDiagram('load-balancer').id).toBe('load-balancer');
    expect(findDiagram('nope')).toBeUndefined();
    expect(() => getDiagram('nope')).toThrow(/nope/);
  });

  it('registers the concept diagram and the one of the home page', () => {
    expect(DIAGRAM_IDS).toEqual(
      expect.arrayContaining(['load-balancer', 'load-balancer-overview']),
    );
  });
});

describe('the scene of the home page', () => {
  it('has no slow server and keeps no request waiting', () => {
    for (const entity of getDiagram('load-balancer-overview').entities) {
      expect(entity.processingSeconds).toBeUndefined();
      expect(entity.trait).toBeUndefined();
    }
  });
});

describe.each(DIAGRAM_IDS)('diagram %s', (id) => {
  const diagram = getDiagram(id);
  const entities = new Set(diagram.entities.map((entity) => entity.id));
  const links = new Set(diagram.links.map((link) => link.id));
  const algorithms = diagram.algorithms.map((algorithm) => algorithm.id);

  it('is registered under its own id', () => {
    expect(diagram.id).toBe(id);
  });

  it('connects only existing entities', () => {
    for (const link of diagram.links) {
      expect(entities).toContain(link.from);
      expect(entities).toContain(link.to);
    }
    expect(entities.size).toBe(diagram.entities.length);
    expect(links.size).toBe(diagram.links.length);
  });

  it('offers a default among its algorithms', () => {
    expect(algorithms).toContain(diagram.defaultAlgorithm);
    expect(new Set(algorithms).size).toBe(algorithms.length);
  });

  it('knows its clients when an algorithm hashes their addresses', () => {
    if (diagram.algorithms.some(({ strategy }) => strategy.kind === 'hash')) {
      expect(diagram.clients).toBeDefined();
    }
    if (!diagram.clients) return;
    const labels = diagram.clients.list.map((client) => client.label);

    expect(new Set(labels).size).toBe(labels.length);
    expect(new Set(diagram.clients.list.map((client) => client.ip)).size).toBe(labels.length);
    for (const label of labels) {
      expect(label).toHaveLength(1);
      expect(diagram.clients.sequence).toContain(label);
    }
    for (const label of diagram.clients.sequence) expect(labels).toContain(label);
  });

  it('lists only existing servers in its connection readout', () => {
    for (const id of diagram.load?.entities ?? []) expect(entities).toContain(id);
    if (diagram.load) expect(diagram.load.warnAt).toBeLessThan(diagram.load.capacity);
  });

  it('has at least one step', () => {
    expect(diagram.steps.length).toBeGreaterThan(0);
  });

  it.each(diagram.steps.map((step, index) => [index + 1, step] as const))(
    'step %i only refers to things that exist and are on screen',
    (_number, step) => {
      for (const entity of step.entities) expect(entities).toContain(entity);
      for (const link of step.links) expect(links).toContain(link);

      expect(step.routing.targets.length).toBeGreaterThan(0);
      for (const link of step.routing.via) expect(step.links).toContain(link);
      for (const target of step.routing.targets) {
        expect(step.entities).toContain(target.entity);
        expect(step.links).toContain(target.link);
      }
      for (const link of Object.keys(step.failureRates ?? {})) expect(step.links).toContain(link);
      for (const entity of step.overloaded ?? []) expect(step.entities).toContain(entity);
      for (const link of step.stillFailures ?? []) expect(step.links).toContain(link);

      const metricIds = diagram.metrics.map((metric) => metric.id);
      const written = diagram.metrics.flatMap((metric) => (metric.source ? [] : [metric.id]));
      expect(Object.keys(step.metrics).sort()).toEqual(written.sort());
      if (diagram.calls) {
        // A caller waits as the step says, and has one target to call.
        expect(['selected', ...algorithms]).toContain(step.retry);
        expect(step.routing.targets).toHaveLength(1);
        expect(step.routing.via.length).toBeGreaterThan(0);
      } else {
        expect([step.retry, step.breaker, step.fallback]).toEqual([undefined, undefined, undefined]);
        expect(diagram.metrics.some((metric) => metric.source)).toBe(false);
      }
      for (const [algorithm, readings] of Object.entries(step.metricsByAlgorithm ?? {})) {
        expect(algorithms).toContain(algorithm);
        for (const metric of Object.keys(readings)) expect(metricIds).toContain(metric);
      }
      if (step.outage) {
        expect(step.routing.targets.map((target) => target.entity)).toContain(step.outage.entity);
        expect(step.routing.targets.length).toBeGreaterThan(1);
        expect(step.previewSeconds).toBeGreaterThan(step.outage.detectAfter);
        for (const metric of Object.keys(step.outage.metricsAfter)) {
          expect(metricIds).toContain(metric);
        }
      }
      if (step.showsLoad) expect(diagram.load).toBeDefined();
      for (const [id, seconds] of Object.entries(step.processingSeconds ?? {})) {
        expect(step.entities).toContain(id);
        expect(seconds).toBeGreaterThan(0);
      }
    },
  );
});

describe('load balancer diagram', () => {
  const diagram = getDiagram('load-balancer');

  it('places the entities as in the design', () => {
    expect(
      Object.fromEntries(diagram.entities.map((entity) => [entity.id, entity.position])),
    ).toEqual({
      users: [100, 270],
      balancer: [290, 175],
      serverA: [500, 175],
      serverB: [500, 70],
      serverC: [500, 280],
    });
  });

  it('moves packets at the documented speed and pauses', () => {
    expect(diagram.traffic).toMatchObject({
      speed: 155,
      segmentDwell: 0.16,
      bounceDwell: 0.12,
      rate: 2.6,
    });
  });

  it('has the five documented steps and the three algorithms', () => {
    expect(diagram.steps).toHaveLength(5);
    expect(diagram.algorithms.map(({ id, name }) => [id, name])).toEqual([
      ['round-robin', 'Round robin'],
      ['least-connections', 'Menos conexiones'],
      ['ip-hash', 'Hash de IP'],
    ]);
    expect(diagram.metrics.map((metric) => metric.label)).toEqual([
      'Usuarios',
      'Peticiones / s',
      'Latencia p95',
      'Errores',
      'Servidores sanos',
    ]);
  });
});
