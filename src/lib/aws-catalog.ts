// Checks the AWS concepts against the exam and the generic concepts, and decides
// which ones are published. Any problem throws, so a broken file fails the build.
import type { AwsConceptSummary, AwsCoverage, AwsDomain } from './aws';
import type { AwsExam } from './aws-exam';
import { checkDiagram, type Entry, type PathItem } from './catalog';
import { hasConceptContent } from './concept-content';
import { failContent as fail } from './content-error';
import type { AwsConceptData, ConceptData } from './content-schema';
import { sortConcepts } from './filters';

/** Slugs that are addresses of the section itself. */
const RESERVED_SLUGS = new Set(['simulacro']);

export interface AwsCatalogInput {
  aws: readonly Entry<AwsConceptData>[];
  /** The generic concepts, which AWS ones may build on. */
  concepts: readonly Entry<ConceptData>[];
  exam: AwsExam;
}

/** Everything one AWS concept page needs. */
export type AwsPage = {
  concept: AwsConceptData;
  domain: { id: number; name: string };
  /** The published concepts of its learning path, in order. */
  path: PathItem[];
  /** The generic concepts it extends that have something to read. */
  buildsOn: { slug: string; title: string }[];
};

export interface AwsCatalog {
  domains: AwsDomain[];
  /** Published concepts, in the order the section lists them. */
  concepts: AwsConceptSummary[];
  pages: AwsPage[];
  coverage: AwsCoverage;
}

/** An AWS concept teaches with its diagram: without one it stays a draft. */
const isPublished = (data: AwsConceptData) => data.diagram !== undefined;

const skillsOf = (exam: AwsExam) =>
  exam.domains.flatMap((domain) =>
    domain.tasks.flatMap((task) => task.skills.map((skill) => skill.id)),
  );

function checkConcepts({ aws, concepts, exam }: AwsCatalogInput) {
  const skills = new Set(skillsOf(exam));
  const generic = new Set(concepts.map(({ data }) => data.slug));
  const slugs = new Set<string>();

  for (const { id, data } of aws) {
    const { slug } = data;
    if (id !== slug) fail(`file "${id}" declares the slug "${slug}"; they must match`);
    if (slugs.has(slug)) fail(`duplicate slug "${slug}"`);
    if (RESERVED_SLUGS.has(slug)) fail(`the slug "${slug}" is reserved`);
    // Progress and quiz results are stored by slug.
    if (generic.has(slug)) fail(`the slug "${slug}" is used by both an AWS and a generic concept`);
    const unknown = data.skills.find((skill) => !skills.has(skill));
    if (unknown) fail(`"${slug}" covers unknown skill "${unknown}"`);
    const missing = data.buildsOn?.find((target) => !generic.has(target));
    if (missing) fail(`"${slug}" builds on missing concept "${missing}"`);
    checkDiagram(data);
    slugs.add(slug);
  }

  for (const { data } of aws) {
    const missing = data.path?.find((target) => !slugs.has(target));
    if (missing) fail(`the path of "${data.slug}" points to missing AWS concept "${missing}"`);
    if (data.path && !data.path.includes(data.slug)) {
      fail(`the path of "${data.slug}" must include itself, to place it among the others`);
    }
  }
}

export function buildAwsCatalog(input: AwsCatalogInput): AwsCatalog {
  checkConcepts(input);

  const { exam } = input;
  const published = input.aws.map((entry) => entry.data).filter(isPublished);
  const bySlug = new Map(published.map((data) => [data.slug, data]));
  const generic = new Map(input.concepts.map(({ data }) => [data.slug, data]));

  const domains: AwsDomain[] = exam.domains.map(({ id, name, weight, tasks }) => ({
    id,
    name,
    weight,
    tasks: tasks.map((task) => ({
      ...task,
      concepts: sortConcepts(
        published
          // The first skill places a concept.
          .filter((data) => task.skills.some((skill) => skill.id === data.skills[0]))
          .map(({ slug, title, summary, thumbnail, order }): AwsConceptSummary => ({
            slug,
            title,
            summary,
            thumbnail,
            order,
            domain: id,
          })),
      ),
    })),
  }));
  const concepts = domains.flatMap((domain) => domain.tasks.flatMap((task) => task.concepts));

  const pages = concepts.map(({ slug, domain }): AwsPage => {
    const concept = bySlug.get(slug)!;
    const { path = [], buildsOn = [] } = concept;
    const own = path.indexOf(slug);

    return {
      concept,
      domain: { id: domain, name: domains.find((candidate) => candidate.id === domain)!.name },
      path: path.flatMap((target, index): PathItem[] => {
        const other = bySlug.get(target);
        if (index === own || !other) return [];
        const relation = index < own ? 'before' : 'after';

        return [{ slug: target, title: other.title, relation }];
      }),
      buildsOn: buildsOn.flatMap((target) => {
        const base = generic.get(target)!;

        return hasConceptContent(base) ? [{ slug: target, title: base.title }] : [];
      }),
    };
  });

  return {
    domains,
    concepts,
    pages,
    coverage: {
      covered: new Set(published.flatMap((data) => data.skills)).size,
      total: skillsOf(exam).length,
    },
  };
}
