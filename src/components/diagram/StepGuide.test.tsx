// @vitest-environment happy-dom
import { act } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { getDiagram } from '../../lib/diagram/registry';
import { getDiagramEngine, resetSessions } from '../../lib/diagram/session';
import { createBrowser } from '../../tests/island';
import StepGuide from './StepGuide';

const definition = getDiagram('load-balancer');
const step = (title: string) => ({
  title,
  text: `${title}: text`,
  watch: `${title}: watch`,
  delta: `${title}: delta`,
});
const steps = [
  step('One'),
  step('Two'),
  step('Three'),
  { ...step('Four'), byAlgorithm: { 'ip-hash': { watch: 'Hash watch' } } },
  step('Five'),
];
const element = <StepGuide definition={definition} steps={steps} />;

let browser: ReturnType<typeof createBrowser>;

async function load() {
  browser = createBrowser();
  await browser.hydrate(element);
}

afterEach(() => {
  browser?.cleanup();
  browser = undefined as never;
  resetSessions();
});

const headers = () => browser.findAll<HTMLButtonElement>('li > button');
const openPanels = () =>
  browser.findAll('[data-guide-panel]:not([hidden])').map((panel) => panel.textContent);

describe('server markup', () => {
  it('contains the whole guide, with the first step open', () => {
    const holder = document.createElement('div');
    holder.innerHTML = renderToString(element);
    const panels = [...holder.querySelectorAll<HTMLElement>('[data-guide-panel]')];

    expect(panels.map((panel) => panel.hidden)).toEqual([false, true, true, true, true]);
    for (const { text, watch, delta } of steps) {
      expect(holder.textContent).toContain(text);
      expect(holder.textContent).toContain(watch);
      expect(holder.textContent).toContain(delta);
    }
  });
});

describe('StepGuide', () => {
  it('links every header to its panel', async () => {
    await load();

    headers().forEach((header, index) => {
      const panel = browser.find(`#${header.getAttribute('aria-controls')}`);

      expect(panel.textContent).toContain(`${steps[index]!.title}: text`);
      expect(header.getAttribute('aria-expanded')).toBe(String(index === 0));
      expect(header.getAttribute('aria-current')).toBe(index === 0 ? 'step' : null);
    });
  });

  it('labels what to watch and what changes', async () => {
    await load();

    expect(openPanels()).toEqual(['One: textObserva One: watchCambia One: delta']);
  });

  it('moves the diagram to the chosen step', async () => {
    await load();

    await act(async () => headers()[2]!.click());

    expect(getDiagramEngine(definition).getStep()).toBe(2);
    expect(openPanels()).toHaveLength(1);
    expect(openPanels()[0]).toContain('Three: text');
  });

  it('follows the diagram and ticks the steps left behind', async () => {
    await load();

    await act(async () => getDiagramEngine(definition).setStep(3));

    expect(headers().map((header) => header.querySelector('[data-done]') !== null)).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(openPanels()[0]).toContain('Four: text');
  });

  it('swaps the texts that depend on the algorithm', async () => {
    await load();
    await act(async () => getDiagramEngine(definition).setStep(3));

    await act(async () => getDiagramEngine(definition).setAlgorithm('ip-hash'));

    expect(openPanels()[0]).toContain('Hash watch');
    // Whatever the variant does not replace stays.
    expect(openPanels()[0]).toContain('Four: text');
  });

  it('announces nothing itself: the diagram controls do', async () => {
    await load();

    expect(browser.findAll('[aria-live], [role="status"]')).toHaveLength(0);
  });
});
