// Just enough CSS parsing to assert on the rules of a stylesheet source.

export interface CssRule {
  selectors: string[];
  declarations: Map<string, string>;
  /** Enclosing at-rules, outermost first. */
  atRules: string[];
}

function parseDeclarations(body: string): Map<string, string> {
  return new Map(
    body
      .split(';')
      .map((line) => line.trim())
      .filter((line) => line.includes(':'))
      .map((line) => {
        const colon = line.indexOf(':');

        return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
      }),
  );
}

/** Style rules of a stylesheet without nesting, other than inside at-rules. */
export function parseCss(source: string): CssRule[] {
  const rules: CssRule[] = [];
  const atRules: string[] = [];
  let buffer = '';
  let selector: string | undefined;

  for (const char of source.replace(/\/\*[\s\S]*?\*\//g, '')) {
    if (char === '{') {
      const prelude = buffer.trim();
      if (prelude.startsWith('@')) atRules.push(prelude);
      else selector = prelude;
      buffer = '';
    } else if (char === '}') {
      if (selector === undefined) {
        atRules.pop();
      } else {
        rules.push({
          selectors: selector.split(',').map((part) => part.trim()),
          declarations: parseDeclarations(buffer),
          atRules: [...atRules],
        });
        selector = undefined;
      }
      buffer = '';
    } else {
      buffer += char;
    }
  }

  return rules;
}
