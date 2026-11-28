// Synthetic AWS concepts and exam for tests, so that no test depends on which
// concepts have been written.
import type { AwsExam } from '../lib/aws-exam';
import { awsConceptSchema } from '../lib/content-schema';
import { getDiagram } from '../lib/diagram/registry';

/** Two small domains; the second one stays without concepts in most tests. */
export const SYNTHETIC_EXAM: AwsExam = {
  code: 'TEST-C01',
  guideUrl: 'https://docs.aws.amazon.com/synthetic.html',
  domains: [
    {
      id: 1,
      name: 'Primer dominio',
      weight: 60,
      tasks: [
        {
          id: '1.1',
          title: 'Primera tarea',
          skills: [
            { id: '1.1.1', text: 'Habilidad uno' },
            { id: '1.1.2', text: 'Habilidad dos' },
          ],
        },
        { id: '1.2', title: 'Segunda tarea', skills: [{ id: '1.2.1', text: 'Habilidad tres' }] },
      ],
    },
    {
      id: 2,
      name: 'Segundo dominio',
      weight: 40,
      tasks: [
        { id: '2.1', title: 'Tercera tarea', skills: [{ id: '2.1.1', text: 'Habilidad cuatro' }] },
      ],
    },
  ],
  services: ['Servicio de prueba'],
};

/** Frontmatter of an AWS concept with nothing to teach. */
export const awsFrontmatter = (slug: string, changes: Record<string, unknown> = {}) => ({
  title: `Concepto AWS ${slug}`,
  slug,
  summary: `Resumen sintético de ${slug} que solo existe en las pruebas.`,
  thumbnail: 'flow',
  skills: ['1.1.1'],
  services: ['Servicio de prueba'],
  sources: [
    {
      title: 'Página sintética',
      url: 'https://docs.aws.amazon.com/synthetic.html',
      checked: '2026-12-01',
    },
  ],
  ...changes,
});

const quiz = [
  { q: '¿Esta pregunta es de prueba?', options: ['Sí', 'No'], answer: 0, explain: 'Lo es.' },
];

/** What publishes a concept: a registered diagram with its guide. */
export function diagramContent(id = 'load-balancer') {
  const diagram = getDiagram(id);

  return {
    diagram: diagram.id,
    algorithms: diagram.algorithms.map((algorithm) => algorithm.id),
    steps: diagram.steps.map((_step, index) => ({
      title: `Paso ${index + 1}`,
      text: 'Texto',
      watch: 'Observa',
      delta: 'Cambia',
    })),
  };
}

/** A published entry of the collection: it comes with a diagram. */
export function awsEntry(slug: string, changes: Record<string, unknown> = {}) {
  const data = awsFrontmatter(slug, { ...diagramContent(), quiz, ...changes });

  return { id: slug, data: awsConceptSchema.parse(data) };
}
