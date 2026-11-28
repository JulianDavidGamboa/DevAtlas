// The route and level test content must agree with the approved designs, the
// seed data and the concept files. Adding content must not break these tests:
// they require everything the sources hold, and allow more.
import { describe, expect, it, vi } from 'vitest';
import routesDesign from '../../design/Routes.dc.html?raw';
import testDesign from '../../design/Test.dc.html?raw';
import areaSeed from '../../seed/areas.json';
import conceptSeed from '../../seed/concepts.json';
import glossarySeed from '../../seed/glossary.json';
import { routeSchema, testQuestionSchema } from '../lib/content-schema';
import { LEVEL_IDS } from '../lib/levels';
import {
  loadCatalog,
  loadGlossary,
  loadLevelTest,
  loadRoutes,
  loadSearchIndex,
} from '../lib/load-catalog';
import { slugify } from '../lib/slug';
import { CONCEPT_IDS } from '../tests/content-collections.fakes';

vi.mock('astro:content', () => import('../tests/content-collections.fakes'));

const slugsOf = (route: Awaited<ReturnType<typeof loadRoutes>>[number]) =>
  route.stages.flatMap((stage) => stage.concepts.map((concept) => concept.slug));

/** Evaluates a literal written in the script of a design file. */
function evaluate<Value>(literal: string): Value {
  return new Function(`return (${literal});`)() as Value;
}

function readDesign<Value>(source: string, pattern: RegExp): Value {
  const literal = pattern.exec(source.replace(/\r\n/g, '\n'))?.[1];
  if (!literal) throw new Error(`The design no longer matches ${pattern}`);

  return evaluate<Value>(literal);
}

type DesignStage = [title: string, description: string, concepts: [title: string, area: string][]];

const designStages = readDesign<Record<string, DesignStage[]>>(
  routesDesign,
  /const R = (\{[\s\S]*?\n {4}\});/,
);
const designOutcomes = [...routesDesign.matchAll(/\bout: (\[[^\]]*\])/g)].map(([, list]) =>
  evaluate<string[]>(list!),
);

type DesignQuestion = [
  level: number,
  topic: string,
  q: string,
  options: string[],
  answer: number,
];

const designQuestions = readDesign<DesignQuestion[]>(
  testDesign,
  /const Q = (\[[\s\S]*?\n {4}\]);/,
);

describe('routes content', () => {
  it('lists every concept of its level exactly once', async () => {
    const routes = await loadRoutes();

    expect(routes.flatMap(slugsOf).sort()).toEqual([...CONCEPT_IDS].sort());
  });

  it.each(LEVEL_IDS.map((level, index) => [level, index] as const))(
    'keeps the concepts of the %s route in the stages of the design',
    async (level, index) => {
      const route = (await loadRoutes())[index]!;
      const design = designStages[level === 'semisenior' ? 'semi' : level]!;
      const titles = design.map(([title]) => title);

      expect(
        route.stages.map((stage) => stage.title).filter((title) => titles.includes(title)),
      ).toEqual(titles);
      for (const [title, description, concepts] of design) {
        const stage = route.stages.find((candidate) => candidate.title === title)!;
        const wanted = concepts.map(([name]) => name);

        expect(stage.description).toBe(description);
        // The same concepts in the same order; new ones may sit among them.
        expect(
          stage.concepts.map((concept) => concept.title).filter((name) => wanted.includes(name)),
        ).toEqual(wanted);
      }
    },
  );

  it('keeps the outcomes of the design', async () => {
    const routes = await loadRoutes();

    expect(designOutcomes).toHaveLength(LEVEL_IDS.length);
    routes.forEach((route, index) => {
      expect(route.outcomes).toEqual(expect.arrayContaining(designOutcomes[index]!));
    });
  });

  it('has an advice per level and a separate one for a perfect test', async () => {
    const routes = await loadRoutes();

    expect(routes.every((route) => route.recommendation.length > 0)).toBe(true);
    expect(routes[4]!.perfectRecommendation).toMatch(/^Respondiste todo bien\./);
    expect(routes[4]!.recommendation).not.toContain('todo bien');
  });

  it('rejects a route without stages or outcomes', () => {
    const route = { summary: 's', outcomes: ['o'], recommendation: 'r', stages: [] };

    expect(routeSchema.safeParse(route).success).toBe(false);
  });
});

describe('level test content', () => {
  it('has two questions per level, never easier than the one before', async () => {
    const questions = await loadLevelTest();

    expect(questions.map((question) => question.level)).toEqual(
      LEVEL_IDS.flatMap((level) => [level, level]),
    );
    expect(designQuestions).toHaveLength(10);
  });

  it.each(designQuestions)(
    'keeps the options and the answer of a level %i question about %s: %s',
    async (level, topic, q, options, answer) => {
      const found = (await loadLevelTest()).find((question) => question.q === q);

      expect(found).toBeDefined();
      expect(found!.level).toBe(LEVEL_IDS[level]);
      expect(found!.topic.toUpperCase()).toBe(topic);
      expect(found!.options).toEqual(options);
      expect(found!.options[found!.answer]).toBe(options[answer]);
    },
  );

  it('rejects an answer outside the options', () => {
    const question = {
      level: 'junior',
      area: 'web',
      order: 1,
      q: 'q',
      options: ['a', 'b'],
      answer: 2,
    };

    expect(testQuestionSchema.safeParse(question).success).toBe(false);
  });
});

describe('glossary and search content', () => {
  it('shows every term of the seed, unchanged', async () => {
    const terms = await loadGlossary();
    const shown = terms.map(({ term, area, level, definition, concept }) => ({
      term,
      area,
      level,
      definition,
      concept: concept?.title ?? null,
    }));

    expect(shown).toEqual(expect.arrayContaining(glossarySeed));
  });

  it('keeps every area and concept of the seed, unchanged', async () => {
    const { areas, concepts } = await loadCatalog();

    expect(areas).toEqual(
      expect.arrayContaining(areaSeed.map((area) => expect.objectContaining(area))),
    );
    expect(concepts).toEqual(
      expect.arrayContaining(
        conceptSeed.map(({ title, summary, area, level, diagram }) =>
          expect.objectContaining({
            slug: slugify(title),
            title,
            summary,
            area,
            level,
            thumbnail: diagram,
          }),
        ),
      ),
    );
  });

  it('indexes every concept, term and route', async () => {
    const [index, terms] = await Promise.all([loadSearchIndex(), loadGlossary()]);
    const count = (kind: string) => index.filter((entry) => entry.kind === kind).length;
    // AWS concepts are listed among the concepts too, from their own collection.
    const generic = index.filter((entry) => entry.href.startsWith('/conceptos/'));

    expect([generic.length, count('term'), count('route')]).toEqual([
      CONCEPT_IDS.length,
      terms.length,
      LEVEL_IDS.length,
    ]);
  });
});
