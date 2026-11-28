import { getCollection } from 'astro:content';
import { buildAwsCatalog } from './aws-catalog';
import { AWS_EXAM } from './aws-exam';
import { buildCatalog, buildConceptPages } from './catalog';
import { buildGlossary } from './glossary';
import { buildTestQuestions } from './level-test';
import { buildRoutes } from './routes';
import { buildSearchIndex } from './site-search';

async function readCollections() {
  const [areas, concepts, glossary] = await Promise.all([
    getCollection('areas'),
    getCollection('concepts'),
    getCollection('glossary'),
  ]);

  return { areas, concepts, glossary };
}

/** Reads every collection and fails the build if they are inconsistent. */
export async function loadCatalog() {
  return buildCatalog(await readCollections());
}

export async function loadConceptPages() {
  return buildConceptPages(await readCollections());
}

/** The AWS section, once its concepts agree with the exam and the generic ones. */
export async function loadAwsCatalog() {
  const [aws, concepts] = await Promise.all([getCollection('aws'), getCollection('concepts')]);

  return buildAwsCatalog({ aws, concepts, exam: AWS_EXAM });
}

export async function loadRoutes() {
  const [{ areas, concepts }, routes] = await Promise.all([
    loadCatalog(),
    getCollection('routes'),
  ]);

  return buildRoutes({ routes, concepts, areas });
}

/** The glossary terms, once the catalog knows that their links are right. */
export async function loadGlossary() {
  const collections = await readCollections();
  const { areas, concepts } = buildCatalog(collections);

  return buildGlossary({ terms: collections.glossary, areas, concepts });
}

export async function loadLevelTest() {
  const [{ areas }, questions] = await Promise.all([loadCatalog(), getCollection('levelTest')]);

  return buildTestQuestions(questions, areas);
}

export async function loadSearchIndex() {
  const [{ areas, concepts }, terms, routes, aws] = await Promise.all([
    loadCatalog(),
    loadGlossary(),
    loadRoutes(),
    loadAwsCatalog(),
  ]);

  return buildSearchIndex({
    concepts,
    areas,
    terms,
    routes,
    aws: aws.pages.map((page) => page.concept),
  });
}
