// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { getDiagram } from '../../lib/diagram/registry';
import { resetSessions } from '../../lib/diagram/session';
import { createBrowser } from '../../tests/island';
import HeroDiagram from './HeroDiagram';

const definition = getDiagram('load-balancer-overview');

let browser: ReturnType<typeof createBrowser>;

async function load(options?: Parameters<typeof createBrowser>[0]) {
  browser = createBrowser(options);
  await browser.hydrate(<HeroDiagram definition={definition} />);
}

afterEach(() => {
  browser.cleanup();
  resetSessions();
});

const packets = () => browser.findAll('[data-packet]').map((node) => node.getAttribute('transform'));

describe('HeroDiagram', () => {
  it('animates and can be paused', async () => {
    await load();
    const before = packets();
    await browser.run(10);
    expect(packets()).not.toEqual(before);

    await browser.click('Pausar la animación');

    expect(browser.clock.pending()).toBe(0);
    expect(browser.button('Reanudar la animación')).toBeTruthy();
  });

  it('shows a still frame and a play button under reduced motion', async () => {
    await load({ reducedMotion: true });

    expect(browser.clock.pending()).toBe(0);
    expect(packets().length).toBeGreaterThan(0);

    await browser.click('Reproducir la animación');

    expect(browser.clock.pending()).toBe(1);
  });

  it('offers no metrics or steps, and hides its button without scripts', async () => {
    await load();

    expect(browser.findAll('button')).toHaveLength(1);
    expect(browser.findAll('[data-chip], dl')).toHaveLength(0);
    expect(browser.find('button').closest('[data-requires-js]')).toBeTruthy();
  });
});
