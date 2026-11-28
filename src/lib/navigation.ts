import { AWS_PATH, AWS_SECTION_NAME } from './aws';

export interface NavTarget {
  href: string;
  /** Other path prefixes that belong to this destination. */
  sections: readonly string[];
}

export interface NavItem extends NavTarget {
  label: string;
  /** Start of the label, all that narrow screens show of it. */
  shortLabel?: string;
}

export const MAIN_NAV: readonly NavItem[] = [
  { label: 'Conceptos', href: '/', sections: ['/conceptos'] },
  { label: 'Rutas por nivel', shortLabel: 'Rutas', href: '/rutas', sections: ['/test'] },
  { label: 'Glosario', href: '/glosario', sections: [] },
  { label: AWS_SECTION_NAME, shortLabel: 'AWS', href: AWS_PATH, sections: [] },
];

export const SEARCH_NAV: NavItem = { label: 'Buscar', href: '/buscar', sections: [] };

/** Reduces build and runtime variants of a path (slash, `.html`) to one form. */
export function normalizePath(pathname: string): string {
  const path = pathname.replace(/(\/index)?\.html$/, '').replace(/\/+$/, '');

  return path || '/';
}

/**
 * Value for `aria-current`: "page" for the destination itself, "true" for a page
 * that only belongs to its section, and nothing otherwise.
 */
export function getAriaCurrent(target: NavTarget, pathname: string): 'page' | 'true' | undefined {
  const path = normalizePath(pathname);
  if (path === target.href) return 'page';

  const prefixes = target.href === '/' ? target.sections : [target.href, ...target.sections];
  const belongs = prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));

  return belongs ? 'true' : undefined;
}
