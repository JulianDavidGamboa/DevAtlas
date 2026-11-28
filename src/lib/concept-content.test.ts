import { describe, expect, it } from 'vitest';
import { hasConceptContent } from './concept-content';

const placeholder = { slug: 'cache' };
const snippet = { file: 'a', note: 'b', code: 'c' };

describe('hasConceptContent', () => {
  it('is false for a concept with only its card data', () => {
    expect(hasConceptContent(placeholder)).toBe(false);
  });

  it('is false for empty lists and a path that only names itself', () => {
    expect(
      hasConceptContent({
        slug: 'cache',
        steps: [],
        examples: [],
        senior: [],
        quiz: [],
        path: ['cache'],
      }),
    ).toBe(false);
  });

  it.each([
    ['a diagram', { diagram: 'load-balancer' }],
    ['guide steps', { steps: [{ title: 'a', text: 'b', watch: 'c', delta: 'd' }] }],
    ['examples', { examples: [{ lang: 'nginx', code: 'a' }] }],
    ['senior expectations', { senior: ['a'] }],
    ['a quiz', { quiz: [{ q: 'a', options: ['b', 'c'], answer: 0, explain: 'd' }] }],
    [
      'code samples',
      { code: { java: snippet, node: snippet, python: snippet, go: snippet, php: snippet } },
    ],
    ['a learning path with other concepts', { path: ['cache', 'otro'] }],
  ])('is true once it has %s', (_name, content) => {
    expect(hasConceptContent({ ...placeholder, ...content })).toBe(true);
  });
});
