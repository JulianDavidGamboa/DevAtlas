// Which configuration examples a page shows before any script runs.
import { describe, expect, it } from 'vitest';
import ExampleConfig from '../components/concept/ExampleConfig.astro';
import { createPageRenderer } from './render';

const example = (algorithm?: string) => ({
  algorithm,
  lang: 'nginx',
  code: `# ${algorithm ?? 'general'}`,
});

async function shown(algorithm: string | undefined, diagramId: string | undefined) {
  const render = await createPageRenderer();
  const examples = [example('round-robin'), example('ip-hash'), example()];
  const page = await render(ExampleConfig, '/', { props: { examples, algorithm, diagramId } });

  return [...page.document.querySelectorAll('[data-examples] > div:not([hidden])')].map(
    (node) => node.getAttribute('data-example') ?? 'general',
  );
}

describe('ExampleConfig', () => {
  it('shows the example of the starting algorithm and the general one', async () => {
    expect(await shown('ip-hash', 'load-balancer')).toEqual(['ip-hash', 'general']);
  });

  it('shows only the general one when the starting algorithm has none', async () => {
    expect(await shown('least-connections', 'load-balancer')).toEqual(['general']);
  });

  it('shows every example on a page without a diagram', async () => {
    expect(await shown(undefined, undefined)).toEqual(['round-robin', 'ip-hash', 'general']);
  });
});
