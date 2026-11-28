// Unfinished concepts for tests of the concept pages. They are synthetic so that
// no test depends on a real concept staying unwritten.
import { conceptSchema } from '../lib/content-schema';

export const PLACEHOLDER_CONCEPT = conceptSchema.parse({
  title: 'Concepto sin escribir',
  slug: 'concepto-sin-escribir',
  area: 'arq',
  level: 'semisenior',
  summary: 'Un concepto sin contenido que solo existe en las pruebas.',
  thumbnail: 'flow',
});

/** A partially written concept: a quiz is its only content. */
export const QUIZ_ONLY_CONCEPT = conceptSchema.parse({
  title: 'Concepto con solo un quiz',
  slug: 'concepto-con-solo-un-quiz',
  area: 'arq',
  level: 'semisenior',
  summary: 'Un concepto con un quiz como único contenido que solo existe en las pruebas.',
  thumbnail: 'flow',
  quiz: [
    {
      q: '¿Esta pregunta es de prueba?',
      options: ['Sí', 'No'],
      answer: 0,
      explain: 'Solo existe en las pruebas.',
    },
  ],
});

/** Another one: a learning path to a different concept is its only content. */
export const PATH_ONLY_CONCEPT = conceptSchema.parse({
  title: 'Concepto con solo una ruta',
  slug: 'concepto-con-solo-una-ruta',
  area: 'arq',
  level: 'semisenior',
  summary: 'Un concepto con una ruta como único contenido que solo existe en las pruebas.',
  thumbnail: 'flow',
  // A path includes its own concept.
  path: ['concepto-con-solo-una-ruta', PLACEHOLDER_CONCEPT.slug],
});
