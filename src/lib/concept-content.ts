import type { ConceptData } from './content-schema';

type Content = Pick<ConceptData, 'slug'> &
  Partial<Pick<ConceptData, 'diagram' | 'steps' | 'examples' | 'senior' | 'quiz' | 'path'>> & {
    /** Any sample counts, whatever the languages the section requires. */
    code?: object | undefined;
  };

/**
 * Whether a concept page has anything to teach yet. Without content the page says
 * it is under construction, and stays out of search engines and the sitemap.
 */
export function hasConceptContent({
  slug,
  diagram,
  steps = [],
  examples = [],
  senior = [],
  quiz = [],
  code,
  path = [],
}: Content): boolean {
  return Boolean(
    diagram ||
      code ||
      steps.length ||
      examples.length ||
      senior.length ||
      quiz.length ||
      // A learning path counts only if it leads somewhere else.
      path.some((other) => other !== slug),
  );
}
