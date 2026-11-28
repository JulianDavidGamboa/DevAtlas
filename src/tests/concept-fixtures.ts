// A concept without any content, for tests of placeholder pages. It is synthetic
// so that no test depends on a real concept staying unwritten.
import { conceptSchema } from '../lib/content-schema';

export const PLACEHOLDER_CONCEPT = conceptSchema.parse({
  title: 'Concepto sin escribir',
  slug: 'concepto-sin-escribir',
  area: 'arq',
  level: 'semisenior',
  summary: 'Un concepto sin contenido que solo existe en las pruebas.',
  thumbnail: 'flow',
});
