import { describe, expect, it } from 'vitest';
import { areaSchema, conceptSchema, glossarySchema } from './content-schema';

const minimal = {
  title: 'Balanceo de carga',
  slug: 'balanceo-de-carga',
  area: 'arq',
  level: 'senior',
  summary: 'Reparte las peticiones entre varios servidores.',
  thumbnail: 'flow',
};

const snippet = { file: 'main.go', note: 'Go 1.19+.', code: 'package main' };

const complete = {
  ...minimal,
  order: 10,
  diagram: 'load-balancer',
  algorithms: ['round-robin', 'least-connections'],
  steps: [{ title: 'Uno', text: 'Texto', watch: 'Mira', delta: '1 servidor' }],
  senior: ['Elegir el algoritmo.'],
  path: ['cache', 'circuit-breaker'],
  quiz: [{ q: '¿Qué hace?', options: ['A', 'B'], answer: 1, explain: 'Porque sí.' }],
  code: { java: snippet, node: snippet, python: snippet, go: snippet, php: snippet },
};

const accepts = (data: unknown) => conceptSchema.safeParse(data).success;

describe('conceptSchema', () => {
  it('accepts a concept that only has the seed fields', () => {
    expect(conceptSchema.parse(minimal)).toEqual(minimal);
  });

  it('accepts a concept with every later field', () => {
    expect(conceptSchema.parse(complete)).toEqual(complete);
  });

  it.each(Object.keys(minimal))('requires %s', (field) => {
    const data: Record<string, unknown> = { ...minimal };
    delete data[field];

    expect(accepts(data)).toBe(false);
  });

  it.each([
    ['title', ''],
    ['title', '   '],
    ['summary', ''],
    ['slug', 'Balanceo de carga'],
    ['slug', 'caché'],
    ['area', ''],
    ['level', 'semi'],
    ['thumbnail', 'pie'],
    ['order', 1.5],
    ['diagram', 'Load Balancer'],
    ['algorithms', 'round-robin'],
    ['path', ['Not a slug']],
  ])('rejects %s = %j', (field, value) => {
    expect(accepts({ ...minimal, [field]: value })).toBe(false);
  });

  it('rejects unknown fields, so typos do not pass silently', () => {
    expect(accepts({ ...minimal, sumary: 'typo' })).toBe(false);
  });

  it('rejects an incomplete guide step', () => {
    expect(accepts({ ...minimal, steps: [{ title: 'Uno', text: 'Texto' }] })).toBe(false);
  });

  it.each([-1, 2, 0.5])('rejects a quiz answer index of %j for two options', (answer) => {
    const quiz = [{ q: '¿?', options: ['A', 'B'], answer, explain: 'x' }];

    expect(accepts({ ...minimal, quiz })).toBe(false);
  });

  it('rejects a quiz question with a single option', () => {
    const quiz = [{ q: '¿?', options: ['A'], answer: 0, explain: 'x' }];

    expect(accepts({ ...minimal, quiz })).toBe(false);
  });

  it('requires the five languages when code is present', () => {
    expect(accepts({ ...minimal, code: { java: snippet } })).toBe(false);
  });
});

describe('areaSchema', () => {
  const area = { name: 'Arquitectura', iconPath: 'M12 3l9 5', order: 3 };

  it('accepts a complete area', () => {
    expect(areaSchema.safeParse(area).success).toBe(true);
  });

  it.each(['name', 'iconPath', 'order'])('requires %s', (field) => {
    const data: Record<string, unknown> = { ...area };
    delete data[field];

    expect(areaSchema.safeParse(data).success).toBe(false);
  });
});

describe('glossarySchema', () => {
  const term = {
    term: 'API',
    area: 'web',
    level: 'trainee',
    definition: 'Contrato entre programas.',
    concept: null,
  };

  it('accepts a term with or without a related concept', () => {
    expect(glossarySchema.safeParse(term).success).toBe(true);
    expect(glossarySchema.safeParse({ ...term, concept: 'api-rest' }).success).toBe(true);
  });

  it('requires the related concept to be a slug', () => {
    expect(glossarySchema.safeParse({ ...term, concept: 'API REST' }).success).toBe(false);
  });

  it('accepts the id the file loader hands over only when it is a slug', () => {
    const parsed = glossarySchema.safeParse({ ...term, id: 'api-rest' });

    expect(parsed.data).toHaveProperty('id', 'api-rest');
    for (const id of ['API', 'api rest', 'índice', '']) {
      expect(glossarySchema.safeParse({ ...term, id }).success).toBe(false);
    }
  });

  it('rejects an unknown level', () => {
    expect(glossarySchema.safeParse({ ...term, level: 'expert' }).success).toBe(false);
  });
});

describe('conceptSchema: concept page fields', () => {
  const step = { title: 'Uno', text: 'Texto', watch: 'Mira', delta: '1 servidor' };

  it('accepts a lead, per algorithm step texts, examples and result messages', () => {
    const data = {
      ...minimal,
      lead: 'Texto largo de la página.',
      codeIntro: 'El mismo ejemplo en cinco lenguajes.',
      steps: [{ ...step, byAlgorithm: { 'ip-hash': { text: 'Otro', watch: 'Otra cosa' } } }],
      examples: [{ algorithm: 'ip-hash', lang: 'nginx', code: '  ip_hash;\n' }],
      quizResult: { perfect: 'Bien', good: 'Casi', retry: 'Otra vez' },
    };

    expect(conceptSchema.parse(data)).toEqual(data);
  });

  it.each([
    ['lead', ''],
    ['steps', [{ ...step, byAlgorithm: { 'IP Hash': { text: 'x' } } }]],
    ['steps', [{ ...step, byAlgorithm: { 'ip-hash': { title: 'x' } } }]],
    ['examples', [{ lang: 'nginx' }]],
    ['examples', [{ code: 'x' }]],
    ['quizResult', { perfect: 'Bien' }],
  ])('rejects %s = %j', (field, value) => {
    expect(accepts({ ...minimal, [field]: value })).toBe(false);
  });
});
