// The real content plus one synthetic concept without content, as a stand-in for
// `astro:content`. It keeps a placeholder page in the site even when every real
// concept has been written.
import { PLACEHOLDER_CONCEPT } from './concept-fixtures';
import * as real from './content-collections.fakes';

export const CONCEPT_IDS = [...real.CONCEPT_IDS, PLACEHOLDER_CONCEPT.slug];

export async function getCollection(name: Parameters<typeof real.getCollection>[0]) {
  const entries: { id: string; data: object }[] = await real.getCollection(name);
  if (name !== 'concepts') return entries;

  return [...entries, { id: PLACEHOLDER_CONCEPT.slug, data: PLACEHOLDER_CONCEPT }];
}
