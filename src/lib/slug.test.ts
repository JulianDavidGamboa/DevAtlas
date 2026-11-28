import { describe, expect, it } from 'vitest';
import { isSlug, slugify } from './slug';

describe('slugify', () => {
  it.each([
    ['Balanceo de carga', 'balanceo-de-carga'],
    ['Caché', 'cache'],
    ['Programación orientada a objetos', 'programacion-orientada-a-objetos'],
    ['Cliente–servidor', 'cliente-servidor'],
    ['HTTP/3 y QUIC', 'http-3-y-quic'],
    ['CI/CD', 'ci-cd'],
    ['SQL: JOINs', 'sql-joins'],
    ['OWASP: inyección y XSS', 'owasp-inyeccion-y-xss'],
    ['  Diseño   de APIs  ', 'diseno-de-apis'],
    ['¿Qué es?', 'que-es'],
  ])('turns %j into %j', (title, slug) => {
    expect(slugify(title)).toBe(slug);
  });

  it('is idempotent', () => {
    expect(slugify(slugify('Relojes lógicos y orden de eventos'))).toBe(
      'relojes-logicos-y-orden-de-eventos',
    );
  });
});

describe('isSlug', () => {
  it.each(['cache', 'http-3-y-quic', 'a1'])('accepts %j', (value) => {
    expect(isSlug(value)).toBe(true);
  });

  it.each(['', 'Caché', 'two words', '-lead', 'trail-', 'a--b', 'a_b', 'a/b', 'a.mdx'])(
    'rejects %j',
    (value) => {
      expect(isSlug(value)).toBe(false);
    },
  );
});
