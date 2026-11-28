// @vitest-environment happy-dom
import { act } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDiagram } from '../../lib/diagram/registry';
import { getDiagramEngine, resetSessions } from '../../lib/diagram/session';
import { activeConnections } from '../../lib/diagram/simulation';
import { createBrowser } from '../../tests/island';
import ConceptDiagram from './ConceptDiagram';

const definition = getDiagram('load-balancer');
const stepTitles = [
  'Un solo servidor',
  'Aparece el balanceador',
  'Más servidores',
  'Elegir el algoritmo',
  'Un servidor cae',
];
const element = (
  <ConceptDiagram
    definition={definition}
    algorithms={['round-robin', 'least-connections', 'ip-hash']}
    stepTitles={stepTitles}
  />
);

let browser: ReturnType<typeof createBrowser>;

async function load(options?: Parameters<typeof createBrowser>[0]) {
  browser = createBrowser(options);
  await browser.hydrate(element);

  return browser;
}

afterEach(() => {
  browser?.cleanup();
  browser = undefined as never;
  resetSessions();
});

const chips = () =>
  browser
    .findAll('[data-chip]')
    .map(
      (chip) => `${chip.querySelector('dt')?.textContent}=${chip.querySelector('dd')?.textContent}`,
    );
const currentSegment = () =>
  browser.find('[data-segments] [aria-current="step"]').getAttribute('aria-label');
const announcement = () => browser.find('[role="status"]').textContent;
const algorithms = () =>
  browser
    .findAll('[data-algorithms] button')
    .map((node) => [node.textContent, node.getAttribute('aria-pressed')]);
const packets = () => browser.findAll('[data-packet]').map((node) => node.getAttribute('transform'));

describe('server markup', () => {
  const markup = () => {
    const holder = document.createElement('div');
    holder.innerHTML = renderToString(element);

    return holder;
  };

  it('already draws a still frame of the first step', () => {
    const page = markup();
    const drawing = page.querySelector('svg[role="img"]');

    expect(drawing?.getAttribute('aria-label')).toBe(definition.label);
    expect(drawing?.getAttribute('viewBox')).toBe('0 0 640 340');
    expect([...page.querySelectorAll('svg text')].map((node) => node.textContent)).toEqual([
      'Servidor 2',
      'Servidor 1',
      'Balanceador',
      'Usuarios',
      'Servidor 3',
    ]);
    expect(page.querySelectorAll('[data-packet]').length).toBeGreaterThan(0);
  });

  it('marks every control as needing scripts', () => {
    const page = markup();

    for (const node of page.querySelectorAll('button')) {
      expect(node.closest('[data-requires-js]')).toBeTruthy();
    }
    expect(page.querySelectorAll('button').length).toBe(2 + 2 + 5 + 3);
  });

  it('gives its drawing definitions ids that belong to this diagram', () => {
    const ids = [...markup().querySelectorAll('[id]')].map((node) => node.id);

    expect(ids.length).toBeGreaterThan(5);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => !id.startsWith('load-balancer-'))).toEqual([]);
  });
});

describe('motion', () => {
  it('animates once on screen, with a single frame request', async () => {
    await load();
    expect(browser.button('Pausar')).toBeTruthy();
    const before = packets();

    await browser.run(10);

    expect(packets()).not.toEqual(before);
    expect(browser.clock.maxPending()).toBe(1);
  });

  it('pauses and resumes', async () => {
    await load();
    await browser.run(5);

    await browser.click('Pausar');
    const frozen = packets();
    await browser.run(5);
    expect(packets()).toEqual(frozen);
    expect(browser.clock.pending()).toBe(0);

    await browser.click('Reanudar');
    await browser.run(5);
    expect(packets()).not.toEqual(frozen);
  });

  it('stays still under reduced motion until asked to play', async () => {
    await load({ reducedMotion: true });

    expect(browser.clock.pending()).toBe(0);
    expect(packets().length).toBeGreaterThan(0);

    await browser.click('Reproducir');

    expect(browser.button('Pausar')).toBeTruthy();
    expect(browser.clock.pending()).toBe(1);
  });

  it('follows a change of the motion preference', async () => {
    await load();

    await browser.prefer(true);

    expect(browser.button('Reproducir')).toBeTruthy();
    expect(browser.clock.pending()).toBe(0);
  });

  it('releases the page on unmount', async () => {
    await load();

    browser.unmount();

    expect(browser.clock.pending()).toBe(0);
    expect(browser.observers.every((observer) => observer.disconnected)).toBe(true);
    expect(browser.motionListeners.size).toBe(0);
  });
});

describe('metrics', () => {
  it('lists them without announcing every change', async () => {
    await load();

    expect(chips()).toEqual([
      'Usuarios=12,000',
      'Peticiones / s=480',
      'Latencia p95=2.4 s',
      'Errores=17%',
      'Servidores sanos=1',
    ]);
    expect(browser.find('[data-chip]').closest('[aria-live], [role="status"]')).toBeNull();
    expect(browser.findAll('[aria-live], [role="status"]')).toHaveLength(1);
  });
});

describe('step controls', () => {
  it('moves between steps and announces each one', async () => {
    await load();
    expect(currentSegment()).toBe('Paso 1: Un solo servidor');
    expect(announcement()).toBe('');

    await browser.click('Paso siguiente');

    expect(currentSegment()).toBe('Paso 2: Aparece el balanceador');
    expect(announcement()).toBe('Paso 2 de 5: Aparece el balanceador');

    await browser.click('Paso anterior');
    expect(currentSegment()).toBe('Paso 1: Un solo servidor');
  });

  it('jumps to any step', async () => {
    await load();

    await browser.click('Paso 5: Un servidor cae');

    expect(currentSegment()).toBe('Paso 5: Un servidor cae');
  });

  it('disables the ends without taking the focus away', async () => {
    await load();
    const previous = browser.button('Paso anterior');

    expect(previous.getAttribute('aria-disabled')).toBe('true');
    expect(previous.disabled).toBe(false);
    await browser.click('Paso 5: Un servidor cae');
    expect(browser.button('Paso siguiente').getAttribute('aria-disabled')).toBe('true');
    expect(previous.getAttribute('aria-disabled')).toBe('false');
    await browser.click('Paso siguiente');
    expect(currentSegment()).toBe('Paso 5: Un servidor cae');
  });

  it.each([
    ['Paso anterior', 'Paso 1: Un solo servidor'],
    ['Paso siguiente', 'Paso 5: Un servidor cae'],
  ])('leaves the diagram alone when "%s" has nowhere to go', async (name, end) => {
    await load();
    await browser.click(end);
    await browser.run(40);
    const engine = getDiagramEngine(definition);
    const state = engine.getState();
    const drawn = packets();
    const listener = vi.fn();
    const unsubscribe = engine.subscribe(listener);

    await browser.click(name);
    unsubscribe();

    expect(drawn.length).toBeGreaterThan(0);
    expect(listener).not.toHaveBeenCalled();
    expect(engine.getState()).toBe(state);
    expect(packets()).toEqual(drawn);
    expect(currentSegment()).toBe(end);
  });

  it('follows a step chosen elsewhere in the page', async () => {
    await load();

    await act(async () => getDiagramEngine(definition).setStep(2));

    expect(currentSegment()).toBe('Paso 3: Más servidores');
    expect(announcement()).toBe('Paso 3 de 5: Más servidores');
  });

  it('replays the current step', async () => {
    await load();
    await browser.click('Pausar');

    await browser.click('Repetir');

    expect(browser.button('Pausar')).toBeTruthy();
    expect(packets()).toEqual([]);
  });
});

describe('algorithm selector', () => {
  it('names its group and presses the chosen one', async () => {
    await load();
    const group = browser.find('[data-algorithms]');

    expect(group.getAttribute('role')).toBe('group');
    expect(group.getAttribute('aria-label')).toBe('Algoritmo de reparto');
    expect(algorithms()).toEqual([
      ['Round robin', 'true'],
      ['Menos conexiones', 'false'],
      ['Hash de IP', 'false'],
    ]);
  });

  it('changes the algorithm of the simulation', async () => {
    await load();
    await browser.click('Paso 4: Elegir el algoritmo');

    await browser.click('Hash de IP');

    expect(algorithms()[2]).toEqual(['Hash de IP', 'true']);
    expect(getDiagramEngine(definition).getAlgorithm()).toBe('ip-hash');
    expect(chips()).toContain('Latencia p95=160 ms');
  });

  it('is left out when there is nothing to choose', async () => {
    browser = createBrowser();
    await browser.hydrate(
      <ConceptDiagram definition={definition} algorithms={[]} stepTitles={stepTitles} />,
    );

    expect(browser.findAll('[data-algorithms]')).toHaveLength(0);
  });
});

describe('connections of each server', () => {
  const readout = () => browser.find('[data-loads]');
  const rows = () =>
    browser
      .findAll('[data-load]')
      .map((row) => [
        row.querySelector('dt')!.textContent,
        row.querySelector('dd')!.textContent!.replaceAll(' ', ''),
      ]);
  const engine = () => getDiagramEngine(definition);

  it('keeps its room but stays out of sight while there is no balancer', async () => {
    await load();

    expect(readout().hasAttribute('data-idle')).toBe(true);
    await browser.click('Paso 2: Aparece el balanceador');
    expect(readout().hasAttribute('data-idle')).toBe(false);
  });

  it('reads out the connections and requests of every server under its title', async () => {
    await load({ reducedMotion: true });
    await browser.click('Paso 4: Elegir el algoritmo');
    const { active, received } = {
      active: activeConnections(definition, engine().getState()),
      received: engine().getState().received,
    };

    expect(readout().textContent).toContain('Conexiones activas');
    expect(rows()).toEqual(
      [
        ['Servidor 1', 'serverA'],
        ['Servidor 2', 'serverB'],
        ['Servidor 3 lento', 'serverC'],
      ].map(([name, id]) => [
        name,
        `${active[id!]} activas, ${received[id!]} recibidas`,
      ]),
    );
  });

  it('says which server is missing and which one was cut off', async () => {
    await load({ reducedMotion: true });
    await browser.click('Paso 2: Aparece el balanceador');
    expect(rows()[1]![1]).toBe('—no está en este paso');

    await browser.click('Paso 5: Un servidor cae');
    expect(rows()[1]![1]).toBe('Fuera de servicio');
  });

  it('shows the clients of each server and their letters under IP hash', async () => {
    await load({ reducedMotion: true });
    await browser.click('Paso 4: Elegir el algoritmo');
    await browser.click('Hash de IP');

    expect(rows().map(([, value]) => value!.match(/Clientes: .*$/)?.[0])).toEqual([
      'Clientes: A, D',
      'Clientes: B, E',
      'Clientes: C, F',
    ]);
    const letters = browser.findAll('[data-packet] text').map((node) => node.textContent);
    expect(letters.length).toBe(packets().length);
    for (const letter of letters) expect('ABCDEF').toContain(letter);
    expect(browser.find('[data-legend]').textContent).toContain(
      'letra = cliente (una IP fija)',
    );

    await browser.click('Paso 5: Un servidor cae');
    expect(rows().map(([, value]) => value)).toEqual([
      expect.stringContaining('Clientes: A, E, F'),
      'Fuera de servicioClientes: ninguno',
      expect.stringContaining('Clientes: B, C, D'),
    ]);
  });

  it('shows no letters or clients with the other algorithms', async () => {
    await load({ reducedMotion: true });
    await browser.click('Paso 4: Elegir el algoritmo');

    expect(browser.findAll('[data-packet] text')).toHaveLength(0);
    expect(readout().textContent).not.toContain('Clientes');
    expect(browser.find('[data-legend]').textContent).not.toContain('letra');
  });

  it('writes one activity and one request in the singular', async () => {
    await load();
    await browser.click('Paso 3: Más servidores');
    for (let frame = 0; frame < 200 && engine().getState().received.serverA !== 1; frame += 1) {
      await browser.run(1);
    }

    expect(rows()[0]![1]).toBe('1 activa, 1 recibida');
  });
});
