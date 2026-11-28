// Schemas of the content collections. See "Modelo de datos" in docs/SPEC.md.
import { z } from 'astro/zod';
import { LEVEL_IDS } from './levels';
import { isSlug } from './slug';
import { THUMBNAIL_KINDS } from './thumbnails';

const text = z.string().trim().min(1);
const slug = z.string().refine(isSlug, 'Use lowercase ASCII words joined by hyphens');
const level = z.enum(LEVEL_IDS);

/** One step of the guided walkthrough: OBSERVA is `watch`, CAMBIA is `delta`. */
const guideStep = z.strictObject({
  title: text,
  text,
  watch: text,
  delta: text,
  /** Texts that replace the ones above while an algorithm is selected. */
  byAlgorithm: z
    .record(slug, z.strictObject({ text: text.optional(), watch: text.optional() }))
    .optional(),
});

/** "En la práctica": configuration shown next to the diagram. */
const example = z.strictObject({
  /** Shown while this algorithm is selected. */
  algorithm: slug.optional(),
  /** Language used to highlight the code. */
  lang: slug,
  // Not trimmed: its indentation matters.
  code: z.string().min(1),
});

const quizQuestion = z
  .strictObject({
    q: text,
    options: z.array(text).min(2),
    /** Index of the correct option. */
    answer: z.int().min(0),
    explain: text,
  })
  .refine((question) => question.answer < question.options.length, {
    message: 'The answer must be the index of one of the options',
    path: ['answer'],
  });

// The source is not trimmed: its indentation matters.
const snippet = z.strictObject({ file: text, note: text, code: z.string().min(1) });

export const conceptSchema = z.strictObject({
  title: text,
  slug,
  area: slug,
  level,
  summary: text,
  /** Introduction of the concept page. The summary is used without it. */
  lead: text.optional(),
  /** Card thumbnail. */
  thumbnail: z.enum(THUMBNAIL_KINDS),
  /** Position among the concepts of the same level. */
  order: z.int().optional(),
  /** Id of a registered diagram. */
  diagram: slug.optional(),
  algorithms: z.array(slug).optional(),
  steps: z.array(guideStep).optional(),
  examples: z.array(example).optional(),
  /** "Qué se espera de un senior". */
  senior: z.array(text).optional(),
  /** Slugs of the learning path. */
  path: z.array(slug).optional(),
  quiz: z.array(quizQuestion).optional(),
  /** Messages shown with the quiz score. */
  quizResult: z.strictObject({ perfect: text, good: text, retry: text }).optional(),
  /** Sentence under the title of the code section. */
  codeIntro: text.optional(),
  code: z
    .strictObject({ java: snippet, node: snippet, python: snippet, go: snippet, php: snippet })
    .optional(),
});

// Only quoted text: an unquoted date arrives already converted (a Date, or a
// longer text from an MDX import), and an impossible one rolls over silently.
const date = z.iso
  .date({ error: 'Write a real date in quotes, such as "2026-12-01"' })
  .transform((value) => new Date(value));

const isOfficialAwsUrl = (value: string) => {
  // Without both slashes a browser reads the address as one of this site.
  const url = value.startsWith('https://') ? URL.parse(value) : null;
  if (!url || url.username || url.password) return false;

  return /(^|\.)aws\.amazon\.com$/.test(url.hostname);
};

/** Where a technical claim of an AWS concept comes from. */
const awsSource = z.strictObject({
  title: text,
  url: z
    .string()
    .refine(isOfficialAwsUrl, 'Use an https:// page under aws.amazon.com, without credentials'),
  /** Day the page was consulted. */
  checked: date,
});

/**
 * A concept of the AWS Developer section. It has neither area nor seniority
 * level (so no senior expectations either): its exam skills place it, and the
 * first one decides its domain and task.
 */
export const awsConceptSchema = conceptSchema.omit({ area: true, level: true, senior: true }).extend({
  /** Numbers of the exam skills it covers, the primary one first. */
  skills: z.array(text).min(1),
  services: z.array(text).min(1),
  /** Slugs of the generic concepts it extends. */
  buildsOn: z.array(slug).optional(),
  /** What to know before reading the configuration examples. */
  examplesIntro: text.optional(),
  sources: z.array(awsSource).min(1),
  /** Node.js and Python are required; the other languages are optional. */
  code: z
    .strictObject({
      java: snippet.optional(),
      node: snippet,
      python: snippet,
      go: snippet.optional(),
      php: snippet.optional(),
    })
    .optional(),
});

export const areaSchema = z.object({
  name: text,
  iconPath: text,
  /** Position in the area sidebar. */
  order: z.int(),
});

export const glossarySchema = z.object({
  /** Handed over by the file loader; it is also the anchor of the term. */
  id: slug.optional(),
  term: text,
  area: slug,
  level,
  definition: text,
  /** Slug of the related concept. */
  concept: slug.nullable(),
});

const routeStage = z.strictObject({
  title: text,
  description: text,
  /** Slugs of the concepts, in study order. */
  concepts: z.array(slug).min(1),
});

/** One study route; its id is the level. */
export const routeSchema = z.strictObject({
  /** The file loader hands the id of the entry to the schema too. */
  id: z.string().optional(),
  /** One line shown in the search results. */
  summary: text,
  /** "Al terminar podrás". */
  outcomes: z.array(text).min(1),
  /** Advice shown when the level test recommends this route. */
  recommendation: text,
  /** Replaces the advice when every answer of the test was right. */
  perfectRecommendation: text.optional(),
  stages: z.array(routeStage).min(1),
});

/** One question of the level test. */
export const testQuestionSchema = z
  .strictObject({
    /** The file loader hands the id of the entry to the schema too. */
    id: z.string().optional(),
    level,
    area: slug,
    /** Shorter name of the subject, instead of the name of the area. */
    label: text.optional(),
    /** Position in the test. */
    order: z.int(),
    q: text,
    options: z.array(text).min(2),
    /** Index of the correct option. */
    answer: z.int().min(0),
  })
  .refine((question) => question.answer < question.options.length, {
    message: 'The answer must be the index of one of the options',
    path: ['answer'],
  });

export type ConceptData = z.infer<typeof conceptSchema>;
export type AwsConceptData = z.infer<typeof awsConceptSchema>;
export type AreaData = z.infer<typeof areaSchema>;
export type GlossaryData = z.infer<typeof glossarySchema>;
export type RouteData = z.infer<typeof routeSchema>;
export type TestQuestionData = z.infer<typeof testQuestionSchema>;
