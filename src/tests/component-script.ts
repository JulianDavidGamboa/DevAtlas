// Runs the client script written in a component, inside a Node test.
import ts from 'typescript';
import { expect } from 'vitest';

interface Options {
  /** Rendered page, to check that it ships the script. */
  html: string;
  /** Component file name without extension, and its source. */
  name: string;
  source: string;
  /** Modules the script imports, by the specifier it uses. */
  imports: Record<string, unknown>;
  globals: Record<string, unknown>;
}

/**
 * The component's own code runs against the given page, so removing a call from
 * it, or the script altogether, fails the test.
 */
export function runComponentScript({ html, name, source, imports, globals }: Options) {
  expect(html, `${name} ships no client script`).toMatch(
    new RegExp(`<script[^>]+${name}\\.astro\\?astro&(amp;)?type=script`),
  );
  // `import.meta` only exists in modules, so the build flag becomes a global.
  const script = (/<script>([\s\S]*?)<\/script>/.exec(source)?.[1] ?? '').replaceAll(
    'import.meta.env.DEV',
    'DEV',
  );
  const { outputText } = ts.transpileModule(script, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const load = (specifier: string) => {
    const found = imports[specifier];
    if (!found) throw new Error(`Unexpected import ${specifier}`);

    return found;
  };

  new Function('require', 'exports', ...Object.keys(globals), outputText)(
    load,
    {},
    ...Object.values(globals),
  );
}
