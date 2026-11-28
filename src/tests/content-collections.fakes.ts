// Stand-in for `astro:content`, which only has data during a build. It reads the
// real content files and validates them with the real schemas.
import areas from '../content/areas.json';
import glossary from '../content/glossary.json';
import levelTest from '../content/level-test.json';
import routes from '../content/routes.json';
import {
  areaSchema,
  conceptSchema,
  glossarySchema,
  routeSchema,
  testQuestionSchema,
} from '../lib/content-schema';

const modules = import.meta.glob<{ frontmatter: Record<string, unknown> }>(
  '../content/concepts/**/*.mdx',
  { eager: true },
);

export const CONCEPT_IDS = Object.keys(modules).map((path) =>
  path.replace('../content/concepts/', '').replace(/\.mdx$/, ''),
);

const collections = {
  areas: () => areas.map(({ id, ...data }) => ({ id, data: areaSchema.parse(data) })),
  // Like the file loader, these schemas also receive the id.
  glossary: () => glossary.map((entry) => ({ id: entry.id, data: glossarySchema.parse(entry) })),
  routes: () => routes.map((entry) => ({ id: entry.id, data: routeSchema.parse(entry) })),
  levelTest: () =>
    levelTest.map((entry) => ({ id: entry.id, data: testQuestionSchema.parse(entry) })),
  concepts: () =>
    Object.values(modules).map((module, index) => ({
      id: CONCEPT_IDS[index]!,
      data: conceptSchema.parse(module.frontmatter),
    })),
};

export async function getCollection(name: keyof typeof collections) {
  return collections[name]();
}
