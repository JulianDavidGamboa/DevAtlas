// Validates the real AWS concept files, whatever their number (also none).
import { describe, expect, it } from 'vitest';
import { buildAwsCatalog } from '../lib/aws-catalog';
import { AWS_EXAM } from '../lib/aws-exam';
import { getCollection } from '../tests/content-collections.fakes';

describe('AWS content files', () => {
  it('forms a consistent catalog with the exam and the generic concepts', async () => {
    const [aws, concepts] = await Promise.all([getCollection('aws'), getCollection('concepts')]);

    expect(() =>
      buildAwsCatalog({ aws: aws as never, concepts: concepts as never, exam: AWS_EXAM }),
    ).not.toThrow();
  });
});
