import { describe, expect, it } from 'vitest';
import {
  NEW_QUIZ,
  QUIZ_STORAGE_PREFIX,
  answerQuestion,
  getProgress,
  getResultMessage,
  getScore,
  loadQuiz,
  nextQuestion,
  saveQuiz,
  type QuizQuestion,
  type QuizState,
} from './quiz';
import { blockedStorage, createStorage } from './theme.fakes';

const question = (answer: number, q = `Question ${answer}`): QuizQuestion => ({
  q,
  options: ['A', 'B', 'C', 'D'],
  answer,
  explain: 'Because.',
});

const questions = [question(1), question(2), question(3), question(0)];

/** Answers the given options one question after another. */
function play(...options: number[]): QuizState {
  return options.reduce((state, option, index) => {
    const answered = answerQuestion(index ? nextQuestion(state, questions) : state, questions, option);

    return answered;
  }, NEW_QUIZ);
}

describe('answering', () => {
  it('starts on the first question with nothing picked', () => {
    expect(NEW_QUIZ).toEqual({ answers: [], index: 0, done: false });
  });

  it('records the pick of the current question', () => {
    expect(answerQuestion(NEW_QUIZ, questions, 2)).toEqual({
      answers: [2],
      index: 0,
      done: false,
    });
  });

  it('locks a question once answered', () => {
    const state = answerQuestion(NEW_QUIZ, questions, 2);

    expect(answerQuestion(state, questions, 1)).toBe(state);
  });

  it.each([-1, 4, 1.5])('ignores the option %j, which does not exist', (option) => {
    expect(answerQuestion(NEW_QUIZ, questions, option)).toBe(NEW_QUIZ);
  });

  it('does not move on before answering', () => {
    expect(nextQuestion(NEW_QUIZ, questions)).toBe(NEW_QUIZ);
  });

  it('moves on after answering', () => {
    expect(nextQuestion(play(1), questions)).toEqual({ answers: [1], index: 1, done: false });
  });

  it('shows the result after the last question', () => {
    const state = nextQuestion(play(1, 2, 3, 0), questions);

    expect(state).toMatchObject({ index: 3, done: true });
    expect(nextQuestion(state, questions)).toBe(state);
  });
});

describe('score and progress', () => {
  it('counts the correct picks', () => {
    expect(getScore(NEW_QUIZ, questions)).toBe(0);
    expect(getScore(play(1, 0, 3, 0), questions)).toBe(3);
  });

  it('marks each question as done, current or pending', () => {
    expect(getProgress(NEW_QUIZ, 4)).toEqual(['current', 'pending', 'pending', 'pending']);
    expect(getProgress(play(1), 4)).toEqual(['done', 'pending', 'pending', 'pending']);
    expect(getProgress(nextQuestion(play(1), questions), 4)).toEqual([
      'done',
      'current',
      'pending',
      'pending',
    ]);
  });
});

describe('getResultMessage', () => {
  const messages = { perfect: 'perfect', good: 'good', retry: 'retry' };

  it.each([
    [4, 'perfect'],
    [3, 'good'],
    [2, 'retry'],
    [0, 'retry'],
  ])('for %i of 4 says %s', (score, expected) => {
    expect(getResultMessage(score, 4, messages)).toBe(expected);
  });

  it('has a message for every outcome when the concept gives none', () => {
    const defaults = [4, 3, 0].map((score) => getResultMessage(score, 4));

    expect(new Set(defaults).size).toBe(3);
    expect(defaults.every((message) => message.length > 0)).toBe(true);
  });

  it('never calls a single wrong answer out of one a good result', () => {
    expect(getResultMessage(0, 1, messages)).toBe('retry');
  });
});

describe('quiz storage', () => {
  const key = `${QUIZ_STORAGE_PREFIX}cache`;
  const saved = (state: QuizState) => {
    const storage = createStorage();
    saveQuiz(() => storage, 'cache', questions, state);

    return storage;
  };

  it.each([
    ['a fresh quiz', NEW_QUIZ],
    ['an answered question', play(1)],
    ['the middle of the quiz', nextQuestion(play(1, 0), questions)],
    ['a finished quiz', nextQuestion(play(1, 2, 3, 0), questions)],
  ])('restores %s', (_name, state) => {
    const storage = saved(state);

    expect(loadQuiz(() => storage, 'cache', questions)).toEqual(state);
  });

  it('keeps each concept apart', () => {
    const storage = saved(play(1));

    expect(storage.getItem(key)).not.toBeNull();
    expect(loadQuiz(() => storage, 'sharding', questions)).toEqual(NEW_QUIZ);
  });

  it('starts over when the questions changed', () => {
    const storage = saved(play(1));
    const edited = [question(1, 'Another question'), ...questions.slice(1)];

    expect(loadQuiz(() => storage, 'cache', edited)).toEqual(NEW_QUIZ);
  });

  const stored = (changes: object) => {
    const storage = saved(play(1));
    const value = { ...JSON.parse(storage.getItem(key)!), ...changes };

    return createStorage({ [key]: JSON.stringify(value) });
  };

  it.each([
    ['an option out of range', { answers: [9] }],
    ['an answer that is not a number', { answers: ['1'] }],
    ['answers that are not a list', { answers: 'all' }],
    ['a question that does not exist', { index: 7 }],
    ['a gap before the current question', { answers: [], index: 2 }],
    ['answers ahead of the current question', { answers: [1, 2, 3], index: 0 }],
    ['a result with unanswered questions', { done: true }],
    ['a flag that is not a boolean', { done: 'yes' }],
    ['another version', { version: 99 }],
  ])('discards %s', (_name, changes) => {
    const storage = stored(changes);

    expect(loadQuiz(() => storage, 'cache', questions)).toEqual(NEW_QUIZ);
  });

  it.each(['not json', 'null', '42', '[]'])('survives the stored text %j', (text) => {
    const storage = createStorage({ [key]: text });

    expect(loadQuiz(() => storage, 'cache', questions)).toEqual(NEW_QUIZ);
  });

  it('works without storage when the browser blocks it', () => {
    expect(loadQuiz(blockedStorage, 'cache', questions)).toEqual(NEW_QUIZ);
    expect(() => saveQuiz(blockedStorage, 'cache', questions, play(1))).not.toThrow();
  });

  it('ignores a failing write', () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };

    expect(() => saveQuiz(() => full, 'cache', questions, play(1))).not.toThrow();
  });
});
