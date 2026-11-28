// Lists the pages worth indexing, decided by the content: a concept appears once
// it has something to teach.
import type { APIRoute } from 'astro';
import { hasConceptContent } from '../lib/concept-content';
import { loadConceptPages } from '../lib/load-catalog';
import { INDEXABLE_SECTIONS, buildSitemap } from '../lib/seo';

export const GET: APIRoute = async () => {
  const concepts = (await loadConceptPages())
    .filter(({ concept }) => hasConceptContent(concept))
    .map(({ concept }) => `/conceptos/${concept.slug}`)
    .sort();

  return new Response(buildSitemap(import.meta.env.SITE, [...INDEXABLE_SECTIONS, ...concepts]), {
    headers: { 'content-type': 'application/xml; charset=utf-8' },
  });
};
