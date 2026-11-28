import { describe, expect, it } from 'vitest';
import {
  buildTestQuestions,
  getAnswerOptions,
  goBack,
  goNext,
  LEVEL_TEST_KEY,
  loadTest,
  NEW_TEST,
  pickAnswer,
  recommendLevel,
  saveTest,
  scoreByLevel,
  startTest,
  type TestQuestion,
  type TestState,
} from './level-test';
import { LEVEL_IDS } from './levels';

const questions: TestQuestion[] = LEVEL_IDS.flatMap((level, index) =>
  [0, 1].map((n) => ({
    id: `${level}-${n}`,
    level,
    topic: 'Web',
    q: `Question ${index * 2 + n}`,
    options: ['A', 'B', 'C'],
    answer: 1,
  })),
);
const allRight = questions.map(() => 1);

const answerAll = (answers: readonly number[]) =>
  answers.reduce<TestState>(
    (state, answer) => goNext(pickAnswer(state, questions, answer), questions),
    startTest(),
  );

describe('running the test', () => {
  it('starts on the first question', () => {
    expect(NEW_TEST).toEqual({ index: -1, answers: [], done: false });
    expect(startTest()).toEqual({ index: 0, answers: [], done: false });
  });

  it('offers "No lo sé" after the options', () => {
    expect(getAnswerOptions(questions[0]!)).toEqual(['A', 'B', 'C', 'No lo sé']);
  });

  it('lets the answer change before moving on', () => {
    const state = pickAnswer(pickAnswer(startTest(), questions, 0), questions, 3);

    expect(state.answers).toEqual([3]);
  });

  it('ignores impossible answers, and answers outside a question', () => {
    expect(pickAnswer(startTest(), questions, 4).answers).toEqual([]);
    expect(pickAnswer(startTest(), questions, 0.5).answers).toEqual([]);
    expect(pickAnswer(NEW_TEST, questions, 0)).toBe(NEW_TEST);
  });

  it('does not advance without an answer', () => {
    expect(goNext(startTest(), questions).index).toBe(0);
  });

  it('goes back keeping the answers, never before the first question', () => {
    const second = goNext(pickAnswer(startTest(), questions, 2), questions);

    expect(goBack(second)).toEqual({ index: 0, answers: [2], done: false });
    expect(goBack(startTest()).index).toBe(0);
  });

  it('finishes after the last question', () => {
    const state = answerAll(allRight);

    expect(state).toEqual({ index: 9, answers: allRight, done: true });
    expect(pickAnswer(state, questions, 0)).toBe(state);
  });
});

describe('scoring', () => {
  const rowsFor = (wrong: number[]) =>
    scoreByLevel(
      questions,
      allRight.map((answer, index) => (wrong.includes(index) ? 3 : answer)),
    );

  it('counts the right answers of each level', () => {
    expect(rowsFor([2])).toEqual([
      { level: 'trainee', correct: 2, total: 2 },
      { level: 'junior', correct: 1, total: 2 },
      { level: 'semisenior', correct: 2, total: 2 },
      { level: 'senior', correct: 2, total: 2 },
      { level: 'master', correct: 2, total: 2 },
    ]);
  });

  it.each([
    [[0], 'trainee'],
    [[2, 8], 'junior'],
    [[5], 'semisenior'],
    [[7], 'senior'],
    [[9], 'master'],
  ])('recommends the first level with a mistake (%j)', (wrong, level) => {
    expect(recommendLevel(rowsFor(wrong))).toEqual({ level, perfect: false });
  });

  it('recommends master, and says so, when everything is right', () => {
    expect(recommendLevel(rowsFor([]))).toEqual({ level: 'master', perfect: true });
  });
});

describe('stored result', () => {
  function memory(initial?: string) {
    const store = new Map<string, string>(
      initial === undefined ? [] : [[LEVEL_TEST_KEY, initial]],
    );

    return () => ({
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    });
  }

  it('comes back as it was saved, finished or not', () => {
    for (const state of [answerAll(allRight), goBack(answerAll(allRight.slice(0, 3)))]) {
      const storage = memory();
      saveTest(storage, questions, state);

      expect(loadTest(storage, questions)).toEqual(state);
    }
  });

  it('is dropped when the questions change', () => {
    const storage = memory();
    saveTest(storage, questions, answerAll(allRight));
    const edited = questions.map((q, i) => (i === 0 ? { ...q, q: 'Edited' } : q));

    expect(loadTest(storage, edited)).toEqual(NEW_TEST);
  });

  it.each<[string, (saved: object) => string]>([
    ['broken JSON', () => '{'],
    ['null', () => 'null'],
    ['a position outside the test', (v) => JSON.stringify({ ...v, index: 10 })],
    [
      'an impossible answer',
      (v) => JSON.stringify({ ...v, answers: [7], done: false, index: 0 }),
    ],
    ['missing answers', (v) => JSON.stringify({ ...v, answers: [1], done: false, index: 4 })],
    ['a result without answers', (v) => JSON.stringify({ ...v, answers: [], index: 0 })],
    ['an old version', (v) => JSON.stringify({ ...v, version: 0 })],
  ])('ignores %s', (_name, corrupt) => {
    const storage = memory();
    saveTest(storage, questions, answerAll(allRight));
    const saved = JSON.parse(storage().getItem(LEVEL_TEST_KEY)!) as object;

    expect(loadTest(memory(corrupt(saved)), questions)).toEqual(NEW_TEST);
  });

  it('survives a blocked storage', () => {
    const blocked = (): never => {
      throw new Error('blocked');
    };

    expect(loadTest(blocked, questions)).toEqual(NEW_TEST);
    expect(() => saveTest(blocked, questions, startTest())).not.toThrow();
  });
});

describe('buildTestQuestions', () => {
  const areas = [{ id: 'web', name: 'Web y APIs', iconPath: 'M0 0' }];
  const entries = questions.map(({ id, level, q, options, answer }, order) => ({
    id,
    data: {
      level,
      q,
      options: [...options],
      answer,
      area: 'web',
      order,
      label: undefined as string | undefined,
    },
  }));

  it('orders the questions and names their topic', () => {
    const built = buildTestQuestions([...entries].reverse(), areas);

    expect(built.map((q) => q.id)).toEqual(questions.map((q) => q.id));
    expect(built[0]!.topic).toBe('Web y APIs');
    const labelled = entries.map((e) => ({ ...e, data: { ...e.data, label: 'Web' } }));
    expect(buildTestQuestions(labelled, areas)[0]!.topic).toBe('Web');
  });

  it('requires two questions per level', () => {
    expect(() => buildTestQuestions(entries.slice(1), areas)).toThrow(/trainee/);
  });

  it('requires rising difficulty', () => {
    const swapped = entries.map((entry) =>
      entry.data.order === 0 ? { ...entry, data: { ...entry.data, order: 99 } } : entry,
    );

    expect(() => buildTestQuestions(swapped, areas)).toThrow(/difficulty/);
  });

  it('rejects an unknown area', () => {
    expect(() => buildTestQuestions(entries, [])).toThrow(/web/);
  });
});
