// The dialog is loaded on demand from a client script, and the build does not
// attach to that chunk the styles that a page of its own (/buscar) already uses.
// Every stylesheet the dialog needs must therefore come with the launcher.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const folder = dirname(fileURLToPath(import.meta.url));

/** Stylesheets reachable from a module through its relative imports. */
function stylesheets(file: string, seen = new Set<string>()): string[] {
  if (seen.has(file)) return [];
  seen.add(file);
  if (file.endsWith('.css')) return [file];

  return [...readFileSync(file, 'utf8').matchAll(/^(?:import|export)\s[^;]*?'(\.[^']+)';/gm)]
    .filter(([statement]) => !/^(?:import|export) type /.test(statement))
    .flatMap(([, path]) => {
      const target = resolve(dirname(file), path!);
      const found = ['', '.ts', '.tsx'].map((end) => target + end).find((name) => existsSync(name));

      return found ? stylesheets(found, seen) : [];
    });
}

describe('search dialog styles', () => {
  const needed = stylesheets(resolve(folder, 'search-dialog.tsx')).map((file) =>
    relative(folder, file).replaceAll('\\', '/'),
  );
  const launcher = readFileSync(resolve(folder, 'SearchLauncher.astro'), 'utf8');
  const frontmatter = launcher.split(/^---$/m)[1] ?? '';

  it('finds the stylesheets of the dialog and of its list', () => {
    expect(needed).toEqual(
      expect.arrayContaining(['SearchDialog.module.css', 'SearchPalette.module.css']),
    );
  });

  it.each(needed)('ships %s with every page that can open the dialog', (file) => {
    expect(frontmatter).toContain(`import './${file}';`);
  });
});
