// Content collections. Adding a concept only requires a new file named after its
// slug, in src/content/concepts or in src/content/aws.
import { defineCollection } from 'astro:content';
import { file, glob } from 'astro/loaders';
import {
  areaSchema,
  awsConceptSchema,
  conceptSchema,
  glossarySchema,
  routeSchema,
  testQuestionSchema,
} from './lib/content-schema';

const concepts = defineCollection({
  loader: glob({
    pattern: '**/*.mdx',
    base: './src/content/concepts',
    // The id is the file name; the catalog checks that it matches the slug.
    generateId: ({ entry }) => entry.replace(/\.mdx$/, ''),
  }),
  schema: conceptSchema,
});

/** Concepts of the AWS Developer section, listed only under /aws. */
const aws = defineCollection({
  loader: glob({
    pattern: '**/*.mdx',
    base: './src/content/aws',
    generateId: ({ entry }) => entry.replace(/\.mdx$/, ''),
  }),
  schema: awsConceptSchema,
});

const areas = defineCollection({
  loader: file('./src/content/areas.json'),
  schema: areaSchema,
});

const glossary = defineCollection({
  loader: file('./src/content/glossary.json'),
  schema: glossarySchema,
});

const routes = defineCollection({
  loader: file('./src/content/routes.json'),
  schema: routeSchema,
});

const levelTest = defineCollection({
  loader: file('./src/content/level-test.json'),
  schema: testQuestionSchema,
});

export const collections = { concepts, aws, areas, glossary, routes, levelTest };
