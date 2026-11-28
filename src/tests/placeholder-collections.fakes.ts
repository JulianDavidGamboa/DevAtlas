// The real content plus synthetic unfinished concepts, as a stand-in for
// `astro:content`. It keeps an empty and a partially written page in the site
// even when every real concept has been written.
import { PATH_ONLY_CONCEPT, PLACEHOLDER_CONCEPT, QUIZ_ONLY_CONCEPT } from './concept-fixtures';
import * as real from './content-collections.fakes';

const SYNTHETIC = [PLACEHOLDER_CONCEPT, QUIZ_ONLY_CONCEPT, PATH_ONLY_CONCEPT];

export const CONCEPT_IDS = [...real.CONCEPT_IDS, ...SYNTHETIC.map((concept) => concept.slug)];

export async function getCollection(name: Parameters<typeof real.getCollection>[0]) {
  const entries: { id: string; data: object }[] = await real.getCollection(name);
  if (name !== 'concepts') return entries;

  return [...entries, ...SYNTHETIC.map((concept) => ({ id: concept.slug, data: concept }))];
}
