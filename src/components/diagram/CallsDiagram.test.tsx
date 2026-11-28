// @vitest-environment happy-dom
// What the concept diagram adds for diagrams with calls: its own selector and
// legend, the circuit badge, the timeline of calls and the new packet shapes.
import { act } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { getDiagram } from '../../lib/diagram/registry';
import {
  bindAlgorithmExamples,
  getDiagramEngine,
  resetSessions,
} from '../../lib/diagram/session';
import { createBrowser } from '../../tests/island';
import ConceptDiagram from './ConceptDiagram';

const definition = getDiagram('retry-and-degradation');
const element = (
  <ConceptDiagram
    definition={definition}
    algorithms={['immediate', 'backoff', 'jitter']}
    stepTitles={[]}
  />
);
const balancer = getDiagram('load-balancer');

let browser: ReturnType<typeof createBrowser>;

async function load(step = 0) {
  // Stills, so that each assertion looks at a known moment.
  browser = createBrowser({ reducedMotion: true });
  await browser.hydrate(element);
  await act(async () => {
    getDiagramEngine(definition).setStep(step);
  });
}

afterEach(() => {
  browser?.cleanup();
  browser = undefined as never;
  resetSessions();
});

const markup = (node = element) => {
  const holder = document.createElement('div');
  holder.innerHTML = renderToString(node);

  return holder;
};
const legend = (holder: Element) =>
  [...holder.querySelectorAll('[data-legend] span')].map((node) => node.textContent);

describe('selector and legend', () => {
  it('names the choice as the diagram does', () => {
    const page = markup();

    expect(page.querySelector('h2')!.textContent).toBe('Estrategia de reintento');
    expect(page.querySelector('[data-algorithms]')!.getAttribute('aria-label')).toBe(
      'Estrategia de reintento',
    );
    expect(
      [...page.querySelectorAll('[data-algorithms] button')].map((node) => [
        node.textContent,
        node.getAttribute('aria-pressed'),
      ]),
    ).toEqual([
      // The first step always retries at once.
      ['Inmediato', 'true'],
      ['Backoff exponencial', 'false'],
      ['Backoff con jitter', 'false'],
    ]);
  });

  it('explains its own marks', () => {
    expect(legend(markup())).toEqual([
      'petición',
      'respuesta',
      'fallo',
      'respuesta reducida',
      'número = intento',
      'barra roja = espera del circuito',
      'métricas de los últimos 8 s',
      'simulación con valores de ejemplo',
    ]);
  });

  it('leaves other diagrams as they were', () => {
    const page = markup(
      <ConceptDiagram definition={balancer} algorithms={['round-robin']} stepTitles={[]} />,
    );

    expect(page.querySelector('h2')!.textContent).toBe('Algoritmo de reparto');
    expect(legend(page)).toEqual([
      'petición',
      'respuesta',
      'fallo',
      'simulación con valores de ejemplo',
    ]);
    expect(page.querySelector('[data-circuit], [data-history]')).toBeNull();
  });
});

describe('drawing', () => {
  it('draws the function with its own definitions, each id once', () => {
    const page = markup();
    const ids = [...page.querySelectorAll('[id]')].map((node) => node.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect([...page.querySelectorAll('svg text')].map((node) => node.textContent)).toContain(
      'Función Lambda',
    );
  });

  it('shows the circuit only in the steps that have one', async () => {
    await load(0);
    expect(browser.findAll('[data-circuit]')).toEqual([]);

    await act(async () => getDiagramEngine(definition).setStep(3));
    const badge = browser.find('[data-circuit]');

    expect(badge.getAttribute('data-circuit')).toBe('open');
    expect(badge.textContent).toBe('CircuitoAbierto');

    await act(async () => getDiagramEngine(definition).setStep(4));
    expect(browser.find('[data-circuit]').getAttribute('data-circuit')).toBe('closed');
  });

  it('keeps the bar of the wait below the name of the state', async () => {
    await load(3);
    const [, state] = browser.findAll('[data-circuit] text');
    const bar = browser.find('[data-circuit] path').getAttribute('d')!;
    const barY = Number(bar.match(/^M-?[\d.]+ ([\d.]+)h/)![1]);

    // Half of the largest text size, plus half of the stroke.
    expect(barY).toBeGreaterThan(Number(state!.getAttribute('y')) + 8);
  });

  it('draws error replies and reduced replies apart from normal ones', async () => {
    await load(3);

    expect(browser.findAll('[data-packet] [data-tone="degraded"]').length).toBeGreaterThan(0);

    // A moment of step 2 with an error on its way back.
    const engine = getDiagramEngine(definition);
    await act(async () => engine.setStep(1));
    await act(async () => engine.play());
    let seen = 0;
    for (let round = 0; round < 40 && seen === 0; round += 1) {
      await browser.run(5);
      seen = browser.findAll('[data-packet] [data-tone="error"]').length;
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe('a step with a fixed strategy', () => {
  const buttons = () =>
    browser.findAll('[data-algorithms] button').map((node) => [
      node.textContent,
      node.getAttribute('aria-pressed'),
      (node as HTMLButtonElement).disabled,
    ]);

  it('shows the strategy it uses and does not let it change', async () => {
    await load(1);

    expect(buttons()).toEqual([
      ['Inmediato', 'true', true],
      ['Backoff exponencial', 'false', true],
      ['Backoff con jitter', 'false', true],
    ]);
    const group = browser.find('[data-algorithms]');
    const note = browser.container.querySelector(`#${group.getAttribute('aria-describedby')}`)!;
    expect(note.textContent).toBe('Este paso usa siempre la misma opción.');
  });

  it('gives the choice back in the steps that follow it', async () => {
    await load(1);
    await act(async () => getDiagramEngine(definition).setStep(2));

    expect(buttons()).toEqual([
      ['Inmediato', 'false', false],
      ['Backoff exponencial', 'false', false],
      ['Backoff con jitter', 'true', false],
    ]);
    expect(browser.find('[data-algorithms]').hasAttribute('aria-describedby')).toBe(false);
  });

  it('shows the configuration of the strategy in effect', async () => {
    await load(0);
    const examples = document.createElement('div');
    examples.innerHTML = ['immediate', 'backoff', 'jitter']
      .map((id) => `<div data-example="${id}"></div>`)
      .join('');
    bindAlgorithmExamples(examples, definition.id);
    const shown = () =>
      [...examples.querySelectorAll<HTMLElement>('[data-example]')]
        .filter((node) => !node.hidden)
        .map((node) => node.dataset.example);

    expect(shown()).toEqual(['immediate']);
    await act(async () => getDiagramEngine(definition).setStep(2));
    expect(shown()).toEqual(['jitter']);
  });
});

describe('timeline of calls', () => {
  it('sums the last seconds up in words, without announcing changes', async () => {
    await load(1);
    const history = browser.find('[data-history]');
    const chart = history.querySelector('[role="img"]')!;

    expect(history.querySelector('p')!.textContent).toBe(
      'Llamadas que llegan al servicio · últimos 8 s',
    );
    expect(chart.getAttribute('aria-label')).toMatch(
      /^Llamadas que llegan al servicio en los últimos 8 s: \d+, de las cuales \d+ son reintentos$/,
    );
    expect(history.closest('[aria-live], [role="status"]')).toBeNull();
    expect(chart.querySelectorAll('[data-bar]')).toHaveLength(32);
    expect(history.textContent).toContain('primer intento');
    expect(history.textContent).toContain('reintento');
  });

  it('draws the bars to scale', async () => {
    await load(1);
    const heights = browser
      .findAll('[data-bar] span')
      .map((node) => Number.parseFloat((node as HTMLElement).style.height));

    expect(Math.max(...heights)).toBeGreaterThan(0);
    expect(Math.max(...heights)).toBeLessThanOrEqual(100);
  });
});
