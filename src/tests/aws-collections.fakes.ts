// A stand-in for `astro:content` where the test decides which AWS concepts exist.
// The rest is the real content plus the synthetic unfinished concepts.
import type { awsEntry } from './aws-fixtures';
import * as base from './placeholder-collections.fakes';

export const awsCollection: { entries: ReturnType<typeof awsEntry>[] } = { entries: [] };

export async function getCollection(name: Parameters<typeof base.getCollection>[0]) {
  return name === 'aws' ? awsCollection.entries : base.getCollection(name);
}
