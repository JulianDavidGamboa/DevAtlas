// WCAG AA contrast of the color pairs used by the pages, in both themes.
import { describe, expect, it } from 'vitest';
import { LEVEL_IDS } from '../lib/levels';
import tokensSource from './tokens.css?raw';

function readTokens(selector: string): Map<string, string> {
  const source = tokensSource.replace(/\r\n/g, '\n');
  const start = source.indexOf(`\n${selector} {`);
  const body = source.slice(start, source.indexOf('\n}', start));

  return new Map(
    [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((match) => [match[1]!, match[2]!.trim()]),
  );
}

const light = readTokens(':root');
const themes = { light, dark: new Map([...light, ...readTokens("[data-theme='dark']")]) };

type Rgb = number[];

function parseHex(value: string): Rgb {
  const match = /^#([0-9a-f]{6})$/i.exec(value);
  if (!match) throw new Error(`Not a six digit hex color: ${value}`);

  return [0, 2, 4].map((index) => parseInt(match[1]!.slice(index, index + 2), 16));
}

function luminance(color: Rgb): number {
  const [r, g, b] = color.map((channel) => {
    const value = channel / 255;

    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(foreground: Rgb, background: Rgb): number {
  const [high, low] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);

  return (high! + 0.05) / (low! + 0.05);
}

const blend = (foreground: Rgb, background: Rgb, alpha: number): Rgb =>
  foreground.map((channel, index) => channel * alpha + background[index]! * (1 - alpha));

describe.each(Object.entries(themes))('%s theme', (_name, tokens) => {
  const color = (name: string) => parseHex(tokens.get(`--color-${name}`) ?? `missing ${name}`);
  const opacity = (name: string) => Number(tokens.get(`--opacity-${name}`));
  const levels = LEVEL_IDS.map((id) => `level-${id}`);

  const text: [string, string][] = [
    ...['ink', 'text-muted'].flatMap((fg) =>
      ['bg', 'surface', 'surface-alt'].map((bg): [string, string] => [fg, bg]),
    ),
    // Level name on cards and concept pages.
    ...levels.flatMap((level): [string, string][] => [
      [level, 'surface'],
      [level, 'bg'],
    ]),
    // Pressed level pill, pressed area and primary button.
    ...levels.map((level): [string, string] => ['on-level', level]),
    ['on-level', 'ink'],
    ['bg', 'ink'],
    // Diagram labels.
    ['diagram-ink', 'surface-alt'],
    // Letter of the client, inside a request or a reply.
    ['diagram-mark-ink', 'diagram-packet'],
    ['diagram-mark-ink', 'diagram-reply'],
    // Metric chips of the concept page.
    ...['ink', 'text-muted', 'metric-warn', 'metric-bad'].map((fg): [string, string] => [
      fg,
      'chip',
    ]),
    // Step guide: open step and its "what to watch" box.
    ['ink', 'level-senior-tint'],
    ['text-muted', 'level-senior-tint'],
    ['ink', 'note-bg'],
    ['accent', 'note-bg'],
    // Algorithm pills.
    ['on-level', 'accent'],
    // Quiz answers and feedback.
    ['ink', 'answer-right-bg'],
    ['ink', 'answer-wrong-bg'],
    ['ink', 'feedback-wrong-bg'],
    ['on-level', 'answer-right'],
    ['on-level', 'answer-wrong'],
    ['text-muted', 'surface'],
    // Glossary: level badge on its soft background, and the definitions.
    ...levels.map((level): [string, string] => [level, `${level}-tint`]),
    ['text-body', 'bg'],
    // Level test: chosen option and the button before there is an answer.
    ['ink', 'selected-bg'],
    ['disabled-text', 'progress-pending'],
    // Search results: the selected one.
    ['text-muted', 'selected-bg'],
    // Code blocks.
    ['code-text', 'code-bg'],
    ['code-muted', 'code-bg'],
    ...['comment', 'keyword', 'string', 'string-expression', 'function', 'constant', 'parameter', 'punctuation', 'link'].map((token): [string, string] => [
      `code-${token}`,
      'code-bg',
    ]),
  ];

  // Parts of controls that must be told apart from their surroundings.
  const graphics: [string, string][] = [
    ['control-off', 'bg'],
    ['control-off', 'surface'],
    ['accent', 'bg'],
    ['tool-border', 'surface-alt'],
    ['diagram-broken', 'surface-alt'],
    // Progress bars of routes and level test.
    ...levels.map((level): [string, string] => [level, 'progress-track']),
    // Border and mark of the chosen option.
    ['accent', 'selected-bg'],
    ['control-off', 'surface-alt'],
  ];

  it.each(graphics)('%s against %s reaches 3:1', (foreground, background) => {
    expect(contrast(color(foreground), color(background))).toBeGreaterThanOrEqual(3);
  });

  it.each(text)('%s on %s reaches 4.5:1', (foreground, background) => {
    expect(contrast(color(foreground), color(background))).toBeGreaterThanOrEqual(4.5);
  });

  // Counters are dimmed with opacity, so the blended color is what must pass.
  const counters: [string, string, string][] = [
    ['counter-area', 'ink', 'bg'],
    ['counter-area', 'bg', 'ink'],
    ['counter-pill', 'ink', 'bg'],
    ['counter-pill-pressed', 'on-level', 'ink'],
    ...levels.map((level): [string, string, string] => ['counter-pill-pressed', 'on-level', level]),
  ];

  it.each(counters)('%s: %s on %s reaches 4.5:1', (name, foreground, background) => {
    const blended = blend(color(foreground), color(background), opacity(name));

    expect(contrast(blended, color(background))).toBeGreaterThanOrEqual(4.5);
  });
});
