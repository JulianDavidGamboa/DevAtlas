// Checks the relations between collections, which a schema cannot see on its own.
// Any problem throws, so a broken content file fails the build.
import { failContent as fail } from './content-error';
import type { AreaData, ConceptData, GlossaryData } from './content-schema';
import { findDiagram } from './diagram/registry';
import type { DiagramDefinition } from './diagram/types';
import { ALL, sortConcepts, type Area, type ConceptSummary } from './filters';

export interface Entry<Data> {
  id: string;
  data: Data;
}

export interface CatalogInput {
  areas: readonly Entry<AreaData>[];
  concepts: readonly Entry<ConceptData>[];
  glossary?: readonly Entry<GlossaryData>[];
}

export interface Catalog {
  areas: Area[];
  concepts: ConceptSummary[];
}

/**
 * The offered algorithms must show what the diagram runs: its default among
 * them, in its order, and a list at all when some step follows the choice.
 */
function checkAlgorithms(
  { slug, algorithms, examples = [] }: DiagramContent,
  diagram: DiagramDefinition,
) {
  const choosable = diagram.steps.some(
    (step) => step.routing.balance === 'selected' || step.retry === 'selected',
  );
  if (!algorithms?.length) {
    if (algorithms || choosable) {
      fail(`"${slug}" must list the algorithms of "${diagram.id}" it offers`);
    }

    return;
  }

  const known = diagram.algorithms.map((algorithm) => algorithm.id);
  const unknown = algorithms.find((algorithm) => !known.includes(algorithm));
  if (unknown) fail(`"${slug}" uses algorithm "${unknown}", which "${diagram.id}" does not have`);

  if (new Set(algorithms).size !== algorithms.length) fail(`"${slug}" lists an algorithm twice`);

  const fallback = diagram.defaultAlgorithm;
  if (!algorithms.includes(fallback)) {
    fail(`"${slug}" must offer the default "${fallback}" of "${diagram.id}"`);
  }

  const ordered = known.filter((algorithm) => algorithms.includes(algorithm));
  if (ordered.join() !== algorithms.join()) {
    fail(`"${slug}" must keep the order of the algorithms of "${diagram.id}": ${ordered.join(', ')}`);
  }

  // An example tied to no algorithm serves the ones that have none of their own.
  if (examples.some((example) => example.algorithm === undefined)) return;

  const tied = new Set(examples.map((example) => example.algorithm));
  const uncovered = algorithms.find((algorithm) => !tied.has(algorithm));
  if (tied.size > 0 && uncovered) {
    fail(`"${slug}" needs an example for "${uncovered}", or one tied to no algorithm`);
  }
}

type DiagramContent = Pick<ConceptData, 'slug' | 'diagram' | 'algorithms' | 'steps' | 'examples'>;

/** The content of a concept must agree with the diagram it uses. */
export function checkDiagram(data: DiagramContent) {
  const { slug, diagram: id, algorithms = [], steps = [], examples = [] } = data;
  if (id === undefined) {
    if (algorithms.length > 0) fail(`"${slug}" lists algorithms but has no diagram`);

    return;
  }

  const diagram = findDiagram(id);
  if (!diagram) fail(`"${slug}" uses unregistered diagram "${id}"`);

  if (steps.length !== diagram.steps.length) {
    fail(`"${slug}" needs one guide step for each of the ${diagram.steps.length} steps of "${id}"`);
  }

  const referenced = [
    ...steps.flatMap((step) => Object.keys(step.byAlgorithm ?? {})),
    ...examples.flatMap((example) => example.algorithm ?? []),
  ];
  const missing = referenced.find((algorithm) => !algorithms.includes(algorithm));
  if (missing) fail(`"${slug}" has content for algorithm "${missing}", which it does not offer`);

  checkAlgorithms(data, diagram);
}

/** Returns the slugs of the concepts once they are known to be consistent. */
function checkConcepts(concepts: CatalogInput['concepts'], areaIds: ReadonlySet<string>) {
  const slugs = new Set<string>();

  for (const { id, data } of concepts) {
    if (id !== data.slug) fail(`file "${id}" declares the slug "${data.slug}"; they must match`);
    if (slugs.has(data.slug)) fail(`duplicate slug "${data.slug}"`);
    if (!areaIds.has(data.area)) fail(`concept "${data.slug}" uses unknown area "${data.area}"`);
    checkDiagram(data);
    slugs.add(data.slug);
  }

  for (const { data } of concepts) {
    const missing = data.path?.find((target) => !slugs.has(target));
    if (missing) fail(`the path of "${data.slug}" points to missing concept "${missing}"`);
    if (data.path && !data.path.includes(data.slug)) {
      fail(`the path of "${data.slug}" must include itself, to place it among the others`);
    }
  }

  return slugs;
}

function toSummary({ data }: Entry<ConceptData>): ConceptSummary {
  const { slug, title, summary, area, level, thumbnail, order } = data;

  return { slug, title, summary, area, level, thumbnail, order };
}

export type PathItem = {
  slug: string;
  title: string;
  /** Absent in sections without seniority levels. */
  level?: ConceptData['level'];
  relation: 'before' | 'after';
};

export type ConceptPage = {
  concept: ConceptData;
  area: Area;
  /** The other concepts of its learning path, in order. */
  path: PathItem[];
};

export function buildCatalog({ areas, concepts, glossary = [] }: CatalogInput): Catalog {
  const areaIds = new Set(areas.map((area) => area.id));
  if (areaIds.has(ALL)) fail(`the area id "${ALL}" is reserved for the "every area" filter`);

  const slugs = checkConcepts(concepts, areaIds);

  for (const { data } of glossary) {
    if (!areaIds.has(data.area)) fail(`term "${data.term}" uses unknown area "${data.area}"`);
    if (data.concept !== null && !slugs.has(data.concept)) {
      fail(`term "${data.term}" points to missing concept "${data.concept}"`);
    }
  }

  return {
    areas: [...areas]
      .sort((a, b) => a.data.order - b.data.order)
      .map(({ id, data }) => ({ id, name: data.name, iconPath: data.iconPath })),
    concepts: sortConcepts(concepts.map(toSummary)),
  };
}

function toPath({ slug, path = [] }: ConceptData, bySlug: ReadonlyMap<string, ConceptData>) {
  const own = path.indexOf(slug);

  return path.flatMap((target, index): PathItem[] => {
    if (index === own) return [];
    const { title, level } = bySlug.get(target)!;

    return [{ slug: target, title, level, relation: index < own ? 'before' : 'after' }];
  });
}

/** Everything each concept page needs, once the content is known to be consistent. */
export function buildConceptPages(input: CatalogInput): ConceptPage[] {
  const areas = new Map(buildCatalog(input).areas.map((area) => [area.id, area]));
  const bySlug = new Map(input.concepts.map(({ data }) => [data.slug, data]));

  return input.concepts.map(({ data }) => ({
    concept: data,
    area: areas.get(data.area)!,
    path: toPath(data, bySlug),
  }));
}
