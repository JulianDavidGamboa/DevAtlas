// Rules of the level test and the progress kept in the browser.
import { failContent } from './content-error';
import type { TestQuestionData } from './content-schema';
import type { Area } from './filters';
import { LEVEL_IDS, type LevelId } from './levels';
import { hashValue, readStored, writeStored, type StorageGetter } from './storage';

export interface TestQuestion {
  id: string;
  level: LevelId;
  /** Subject shown next to the question. */
  topic: string;
  q: string;
  options: readonly string[];
  /** Index of the correct option. */
  answer: number;
}

export interface TestState {
  /** Current question, or -1 on the introduction. */
  index: number;
  /** Option picked in each question answered so far. */
  answers: number[];
  done: boolean;
}

export interface LevelScore {
  level: LevelId;
  correct: number;
  total: number;
}

export interface Recommendation {
  level: LevelId;
  /** Whether every answer was right. */
  perfect: boolean;
}

export const NEW_TEST: TestState = { index: -1, answers: [], done: false };

export const LEVEL_TEST_KEY = 'dev-atlas:level-test';
const STORAGE_VERSION = 1;
const QUESTIONS_PER_LEVEL = 2;
/** Counts as a mistake, and avoids guessing. */
const UNKNOWN_OPTION = 'No lo sé';

export function getAnswerOptions(question: TestQuestion): string[] {
  return [...question.options, UNKNOWN_OPTION];
}

const isAnswer = (value: unknown, question: TestQuestion): value is number =>
  Number.isInteger(value) &&
  (value as number) >= 0 &&
  (value as number) < getAnswerOptions(question).length;

export function startTest(): TestState {
  return { index: 0, answers: [], done: false };
}

export function pickAnswer(
  state: TestState,
  questions: readonly TestQuestion[],
  option: number,
): TestState {
  const question = questions[state.index];
  if (state.done || !question || !isAnswer(option, question)) return state;

  const answers = [...state.answers];
  answers[state.index] = option;

  return { ...state, answers };
}

export function goBack(state: TestState): TestState {
  return state.done || state.index <= 0 ? state : { ...state, index: state.index - 1 };
}

export function goNext(state: TestState, questions: readonly TestQuestion[]): TestState {
  if (state.done || state.answers[state.index] === undefined) return state;
  if (state.index + 1 >= questions.length) return { ...state, done: true };

  return { ...state, index: state.index + 1 };
}

export function scoreByLevel(
  questions: readonly TestQuestion[],
  answers: readonly number[],
): LevelScore[] {
  return LEVEL_IDS.map((level) => {
    const own = questions.flatMap((question, index) =>
      question.level === level ? [answers[index] === question.answer] : [],
    );

    return { level, correct: own.filter(Boolean).length, total: own.length };
  });
}

/** The first level with a mistake; the last one when there is none. */
export function recommendLevel(scores: readonly LevelScore[]): Recommendation {
  const failed = scores.find((score) => score.correct < score.total);

  return failed
    ? { level: failed.level, perfect: false }
    : { level: scores.at(-1)!.level, perfect: true };
}

const signatureOf = (questions: readonly TestQuestion[]) =>
  hashValue(questions.map(({ level, q, options, answer }) => [level, q, options, answer]));

function parseState(value: unknown, questions: readonly TestQuestion[]): TestState | undefined {
  const { version, signature, index, answers, done } = (value ?? {}) as Record<string, unknown>;
  if (version !== STORAGE_VERSION || signature !== signatureOf(questions)) return undefined;
  if (typeof done !== 'boolean' || !Array.isArray(answers)) return undefined;
  if (!Number.isInteger(index)) return undefined;

  const position = index as number;
  if (position < -1 || position >= questions.length) return undefined;
  if (position === -1) return !done && answers.length === 0 ? NEW_TEST : undefined;
  // Everything before the current question is answered.
  if (answers.length < position || answers.length > questions.length) return undefined;
  if (!answers.every((answer, item) => isAnswer(answer, questions[item]!))) return undefined;
  if (done && (answers.length !== questions.length || position !== questions.length - 1)) {
    return undefined;
  }

  return { index: position, answers: answers as number[], done };
}

export function loadTest(
  getStorage: StorageGetter<'getItem'>,
  questions: readonly TestQuestion[],
): TestState {
  const stored = readStored(getStorage, LEVEL_TEST_KEY);

  // Blocked storage or unreadable value: the test starts over.
  return (stored && parseState(stored.value, questions)) || NEW_TEST;
}

export function saveTest(
  getStorage: StorageGetter<'setItem'>,
  questions: readonly TestQuestion[],
  state: TestState,
): void {
  writeStored(getStorage, LEVEL_TEST_KEY, {
    version: STORAGE_VERSION,
    signature: signatureOf(questions),
    ...state,
  });
}

/** The questions in order: two per level, never easier than the one before. */
export function buildTestQuestions(
  entries: readonly { id: string; data: TestQuestionData }[],
  areas: readonly Area[],
): TestQuestion[] {
  const areaNames = new Map(areas.map((area) => [area.id, area.name]));
  const questions = [...entries]
    .sort((a, b) => a.data.order - b.data.order)
    .map(({ id, data: { level, area, label, q, options, answer } }) => {
      const areaName = areaNames.get(area);
      if (areaName === undefined) failContent(`question "${id}" uses unknown area "${area}"`);

      return { id, level, topic: label ?? areaName, q, options, answer };
    });

  for (const level of LEVEL_IDS) {
    const count = questions.filter((question) => question.level === level).length;
    if (count !== QUESTIONS_PER_LEVEL) {
      failContent(`the level test needs ${QUESTIONS_PER_LEVEL} ${level} questions, not ${count}`);
    }
  }

  const ranks = questions.map((question) => LEVEL_IDS.indexOf(question.level));
  if (ranks.some((rank, index) => rank < (ranks[index - 1] ?? 0))) {
    failContent('the level test must go up in difficulty');
  }

  return questions;
}
