// Generation of one page per concept of the collection.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as conceptRoute from '../pages/conceptos/[slug].astro';
import ConceptPage from '../pages/conceptos/[slug].astro';
import { CONCEPT_IDS, getCollection } from './content-collections.fakes';
import { createPageRenderer } from './render';

vi.mock('astro:content', () => import('./content-collections.fakes'));

type StaticPath = { params: { slug: string }; props: Record<string, unknown> };

const { getStaticPaths } = conceptRoute as unknown as {
  getStaticPaths: () => Promise<StaticPath[]>;
};

let paths: StaticPath[];
let render: Awaited<ReturnType<typeof createPageRenderer>>;

beforeAll(async () => {
  paths = await getStaticPaths();
  render = await createPageRenderer();
});

const open = (slug: string) => {
  const path = paths.find((candidate) => candidate.params.slug === slug);
  if (!path) throw new Error(`No page for ${slug}`);

  return render(ConceptPage, `/conceptos/${slug}`, { params: path.params, props: path.props });
};

describe('concept pages', () => {
  it('generates exactly one page per concept file', () => {
    const slugs = paths.map((path) => path.params.slug).sort();

    expect(slugs).toEqual([...CONCEPT_IDS].sort());
  });

  it.each(['balanceo-de-carga', 'cache', 'ebpf-y-el-kernel'])(
    'renders the page of %s with its own title and area',
    async (slug) => {
      const concept = (await getCollection('concepts')).find((entry) => entry.id === slug)!;
      const data = concept.data as { title: string; area: string };
      const area = (await getCollection('areas')).find((entry) => entry.id === data.area)!;

      const page = await open(slug);

      expect(page.document.querySelector('main h1')?.textContent?.trim()).toBe(data.title);
      expect(page.document.title).toBe(`${data.title} — Dev Atlas`);
      expect(page.document.querySelector('main')?.textContent).toContain(
        (area.data as { name: string }).name,
      );
      expect(page.document.querySelector(`main a[href="/?area=${data.area}"], main a[href="/"]`))
        .toBeTruthy();
    },
  );
});
