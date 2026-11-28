// What the built page shows before any script runs must be what the diagram
// starts with, even when its default is not the first algorithm.
import { describe, expect, it, vi } from 'vitest';
import ConceptPage, * as conceptRoute from '../pages/conceptos/[slug].astro';
import { createPageRenderer } from './render';

vi.mock('astro:content', () => import('./content-collections.fakes'));
vi.mock('../lib/diagram/registry', async (importOriginal) => {
  const registry = await importOriginal<typeof import('../lib/diagram/registry')>();
  const changed = { ...registry.getDiagram('load-balancer'), defaultAlgorithm: 'ip-hash' };
  const find = (id: string) => (id === changed.id ? changed : registry.findDiagram(id));

  return { ...registry, findDiagram: find };
});

const { getStaticPaths } = conceptRoute as unknown as {
  getStaticPaths: () => Promise<{ params: { slug: string }; props: Record<string, unknown> }[]>;
};

describe('concept page with another default algorithm', () => {
  it('starts with the example of the default of the diagram', async () => {
    const render = await createPageRenderer();
    const featured = (await getStaticPaths()).find(
      (path) => path.params.slug === 'balanceo-de-carga',
    )!;

    const page = await render(ConceptPage, '/conceptos/balanceo-de-carga', featured);
    const shown = [...page.document.querySelectorAll('[data-example]:not([hidden])')].map((node) =>
      node.getAttribute('data-example'),
    );

    expect(shown).toEqual(['ip-hash']);
  });
});
