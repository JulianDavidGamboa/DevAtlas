/** Seniority levels, from first to last. Their colors live in tokens.css. */
export const LEVEL_IDS = ['trainee', 'junior', 'semisenior', 'senior', 'master'] as const;

export type LevelId = (typeof LEVEL_IDS)[number];

export interface Level {
  id: LevelId;
  name: string;
  description: string;
}

const LEVEL_DETAILS: Record<LevelId, Omit<Level, 'id'>> = {
  trainee: {
    name: 'Trainee',
    description: 'Estás empezando. Qué es cada cosa, con analogías y ejemplos mínimos.',
  },
  junior: {
    name: 'Junior',
    description: 'Ya escribes código. Cómo se usa cada concepto en proyectos reales.',
  },
  semisenior: {
    name: 'Semisenior',
    description: 'Trabajas con autonomía. Por qué funciona así y cómo depurarlo.',
  },
  senior: { name: 'Senior', description: 'Diseñas sistemas. Tradeoffs, fallos y escala.' },
  master: {
    name: 'Master',
    description: 'Decides la arquitectura. Teoría, límites y decisiones a largo plazo.',
  },
};

export function getLevel(id: LevelId): Level {
  return { id, ...LEVEL_DETAILS[id] };
}

export const LEVELS: readonly Level[] = LEVEL_IDS.map(getLevel);
