// Lists the pages worth indexing, decided by the content: a concept appears once
// it has something to teach, and the AWS section once it has a concept.
import type { APIRoute } from 'astro';
import { AWS_PATH, awsConceptHref } from '../lib/aws';
import { hasConceptContent } from '../lib/concept-content';
import { loadAwsCatalog, loadConceptPages } from '../lib/load-catalog';
import { INDEXABLE_SECTIONS, buildSitemap } from '../lib/seo';

export const GET: APIRoute = async () => {
  const concepts = (await loadConceptPages())
    .filter(({ concept }) => hasConceptContent(concept))
    .map(({ concept }) => `/conceptos/${concept.slug}`)
    .sort();

  const aws = (await loadAwsCatalog()).concepts.map(({ slug }) => awsConceptHref(slug)).sort();
  const paths = [...INDEXABLE_SECTIONS, ...concepts, ...(aws.length ? [AWS_PATH, ...aws] : [])];

  return new Response(buildSitemap(import.meta.env.SITE, paths), {
    headers: { 'content-type': 'application/xml; charset=utf-8' },
  });
};
