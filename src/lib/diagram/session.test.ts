// @vitest-environment happy-dom
// Islands of one page share the engine of their diagram.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDiagram } from './registry';
import { bindAlgorithmExamples, getDiagramEngine, onDiagramEngine, resetSessions } from './session';

const diagram = getDiagram('load-balancer');

afterEach(() => {
  resetSessions();
  vi.unstubAllGlobals();
});

describe('getDiagramEngine', () => {
  it('returns one engine per diagram, even for copies of its definition', () => {
    const engine = getDiagramEngine(diagram);

    expect(getDiagramEngine(structuredClone(diagram))).toBe(engine);
    expect(getDiagramEngine(getDiagram('load-balancer-overview'))).not.toBe(engine);
  });

  it('shares nothing while the pages are being built', () => {
    vi.stubGlobal('window', undefined);

    expect(getDiagramEngine(diagram)).not.toBe(getDiagramEngine(diagram));
  });
});

describe('onDiagramEngine', () => {
  it('hands over the engine whether it exists already or appears later', () => {
    const received: unknown[] = [];

    onDiagramEngine(diagram.id, (engine) => received.push(engine));
    expect(received).toEqual([]);

    const engine = getDiagramEngine(diagram);
    onDiagramEngine(diagram.id, (later) => received.push(later));

    expect(received).toEqual([engine, engine]);
  });
});

describe('bindAlgorithmExamples', () => {
  const setup = () => {
    document.body.innerHTML = `
      <div id="examples">
        <pre data-example="round-robin">a</pre>
        <pre data-example="ip-hash" hidden>b</pre>
      </div>`;
    const root = document.querySelector<HTMLElement>('#examples')!;
    const shown = () =>
      [...root.querySelectorAll<HTMLElement>('[data-example]:not([hidden])')].map(
        (node) => node.dataset.example,
      );

    return { root, shown };
  };

  it('shows the example of the chosen algorithm', () => {
    const { root, shown } = setup();
    bindAlgorithmExamples(root, diagram.id);
    const engine = getDiagramEngine(diagram);

    engine.setAlgorithm('ip-hash');
    expect(shown()).toEqual(['ip-hash']);

    engine.setAlgorithm('round-robin');
    expect(shown()).toEqual(['round-robin']);
  });

  it('catches up with a choice made before it started', () => {
    const { root, shown } = setup();
    getDiagramEngine(diagram).setAlgorithm('ip-hash');

    bindAlgorithmExamples(root, diagram.id);

    expect(shown()).toEqual(['ip-hash']);
  });

  it('shows no example of another algorithm when the chosen one has none', () => {
    const { root, shown } = setup();
    bindAlgorithmExamples(root, diagram.id);

    getDiagramEngine(diagram).setAlgorithm('least-connections');
    expect(shown()).toEqual([]);

    getDiagramEngine(diagram).setAlgorithm('ip-hash');
    expect(shown()).toEqual(['ip-hash']);
  });
});
