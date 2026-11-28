// Rules of the quiz of a concept and the progress kept in the browser.
import { hashValue, readStored, writeStored } from './storage';

export interface QuizQuestion {
  q: string;
  options: readonly string[];
  /** Index of the correct option. */
  answer: number;
  explain: string;
}

export interface QuizState {
  /** Option picked in each question answered so far. */
  answers: number[];
  index: number;
  done: boolean;
}

export interface ResultMessages {
  perfect: string;
  good: string;
  retry: string;
}

export type QuestionProgress = 'done' | 'current' | 'pending';

export const NEW_QUIZ: QuizState = { answers: [], index: 0, done: false };

export const QUIZ_STORAGE_PREFIX = 'dev-atlas:quiz:';
const STORAGE_VERSION = 1;

const DEFAULT_MESSAGES: ResultMessages = {
  perfect: 'Respondiste todo bien. Dominas este concepto.',
  good: 'Muy bien. Repasa lo que fallaste y vuelve a intentarlo.',
  retry: 'Vuelve a leer el concepto y prueba otra vez.',
};

const isOption = (value: unknown, question: QuizQuestion): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < question.options.length;

export function answerQuestion(
  state: QuizState,
  questions: readonly QuizQuestion[],
  option: number,
): QuizState {
  const question = questions[state.index];
  if (!question || state.answers.length > state.index || !isOption(option, question)) return state;

  return { ...state, answers: [...state.answers, option] };
}

export function nextQuestion(state: QuizState, questions: readonly QuizQuestion[]): QuizState {
  if (state.done || state.answers.length <= state.index) return state;
  if (state.index + 1 >= questions.length) return { ...state, done: true };

  return { ...state, index: state.index + 1 };
}

export function getScore(state: QuizState, questions: readonly QuizQuestion[]): number {
  return state.answers.filter((answer, index) => questions[index]?.answer === answer).length;
}

export function getProgress(state: QuizState, total: number): QuestionProgress[] {
  return Array.from({ length: total }, (_, index) => {
    if (index < state.answers.length) return 'done';

    return index === state.index ? 'current' : 'pending';
  });
}

export function getResultMessage(
  score: number,
  total: number,
  messages: ResultMessages = DEFAULT_MESSAGES,
): string {
  if (score === total) return messages.perfect;

  return score > 0 && score >= total - 1 ? messages.good : messages.retry;
}

const signatureOf = (questions: readonly QuizQuestion[]) =>
  hashValue(questions.map(({ q, options, answer }) => [q, options, answer]));

function parseState(value: unknown, questions: readonly QuizQuestion[]): QuizState | undefined {
  const { version, signature, answers, index, done } = (value ?? {}) as Record<string, unknown>;
  if (version !== STORAGE_VERSION || signature !== signatureOf(questions)) return undefined;
  if (typeof done !== 'boolean' || !Array.isArray(answers)) return undefined;
  if (!Number.isInteger(index) || !questions[index as number]) return undefined;

  const position = index as number;
  // Everything before the current question is answered, and nothing after it.
  if (answers.length !== position && answers.length !== position + 1) return undefined;
  if (!answers.every((answer, item) => isOption(answer, questions[item]!))) return undefined;
  if (done && answers.length !== questions.length) return undefined;

  return { answers: answers as number[], index: position, done };
}

/** A getter, because merely reading `window.localStorage` can throw. */
export function loadQuiz(
  getStorage: () => Pick<Storage, 'getItem'>,
  slug: string,
  questions: readonly QuizQuestion[],
): QuizState {
  const stored = readStored(getStorage, `${QUIZ_STORAGE_PREFIX}${slug}`);

  // Blocked storage or unreadable value: the quiz starts over.
  return (stored && parseState(stored.value, questions)) || NEW_QUIZ;
}

export function saveQuiz(
  getStorage: () => Pick<Storage, 'setItem'>,
  slug: string,
  questions: readonly QuizQuestion[],
  state: QuizState,
): void {
  // With a blocked or full storage the progress lasts as long as the page.
  writeStored(getStorage, `${QUIZ_STORAGE_PREFIX}${slug}`, {
    version: STORAGE_VERSION,
    signature: signatureOf(questions),
    ...state,
  });
}
