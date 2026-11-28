// "Comprueba lo aprendido": one question at a time, with an explanation for each
// answer. The progress stays in this browser.
import { useEffect, useRef, useState } from 'react';
import {
  answerQuestion,
  getProgress,
  getResultMessage,
  getScore,
  loadQuiz,
  NEW_QUIZ,
  nextQuestion,
  saveQuiz,
  type QuizQuestion,
  type QuizState,
  type ResultMessages,
} from '../../lib/quiz';
import styles from './Quiz.module.css';

const LETTERS = 'ABCDEFGH';
const storage = () => window.localStorage;

interface Props {
  slug: string;
  questions: readonly QuizQuestion[];
  messages?: ResultMessages | undefined;
  /** Where to go after finishing. */
  next: { href: string; label: string };
}

export default function Quiz({ slug, questions, messages, next }: Props) {
  const [state, setState] = useState<QuizState>(NEW_QUIZ);
  // Set by the reader's actions, so restoring the progress never moves the focus.
  const moveFocus = useRef(false);
  const heading = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    setState(loadQuiz(storage, slug, questions));
    // The questions are fixed for the life of the page.
  }, [slug]);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    heading.current?.focus();
  }, [state.index, state.done]);

  const update = (changed: QuizState, focus = false) => {
    if (changed === state) return;
    moveFocus.current = focus;
    saveQuiz(storage, slug, questions, changed);
    setState(changed);
  };

  const question = questions[state.index]!;
  const picked = state.answers[state.index];
  const answered = picked !== undefined;
  const right = picked === question.answer;
  const score = getScore(state, questions);
  const last = state.index + 1 === questions.length;

  return (
    <>
      <div className={styles.header}>
        <h2 id="quiz-title">Comprueba lo aprendido</h2>
        <span data-progress="">
          {state.done ? 'Resultado' : `Pregunta ${state.index + 1} de ${questions.length}`}
        </span>
      </div>

      {state.done ? (
        <div className={styles.result}>
          <p className={styles.score} data-result="" tabIndex={-1} ref={heading}>
            <span data-score="">
              {score} de {questions.length}
            </span>
            <span className="visually-hidden"> respuestas correctas</span>
          </p>
          <p className={styles.message}>{getResultMessage(score, questions.length, messages)}</p>
          <div className={styles.actions}>
            <button type="button" className={styles.action} onClick={() => update(NEW_QUIZ, true)}>
              Repetir el quiz
            </button>
            <a className={`${styles.action} ${styles.primary}`} href={next.href}>
              {next.label}
            </a>
          </div>
        </div>
      ) : (
        <div className={styles.running}>
          <div className={styles.bars} aria-hidden="true">
            {getProgress(state, questions.length).map((progress, index) => (
              <span key={index} data-bar={progress} />
            ))}
          </div>
          <p className={styles.question} data-question="" tabIndex={-1} ref={heading}>
            {question.q}
          </p>
          <div
            className={styles.options}
            role="group"
            aria-label="Opciones de respuesta"
            data-options=""
          >
            {question.options.map((option, index) => {
              const correct = answered && index === question.answer;
              const wrong = answered && index === picked && !correct;
              const outcome = correct ? 'correct' : wrong ? 'wrong' : answered ? 'other' : undefined;

              return (
                <button
                  key={`${state.index}-${index}`}
                  type="button"
                  data-outcome={outcome}
                  aria-disabled={answered}
                  onClick={() => update(answerQuestion(state, questions, index))}
                >
                  <span className={styles.mark} data-mark="" aria-hidden="true">
                    {correct ? '✓' : wrong ? '✕' : LETTERS[index]}
                  </span>
                  <span data-option-text="">{option}</span>
                  {correct && <span className="visually-hidden"> (respuesta correcta)</span>}
                  {wrong && <span className="visually-hidden"> (tu respuesta, incorrecta)</span>}
                </button>
              );
            })}
          </div>
          {/* Always present, so screen readers hear what appears inside. */}
          <div
            className={styles.feedback}
            data-outcome={answered ? (right ? 'correct' : 'wrong') : undefined}
          >
            <p role="status">
              {answered && (
                <>
                  <strong>{right ? 'Correcto.' : 'No exactamente.'}</strong> {question.explain}
                </>
              )}
            </p>
            {answered && (
              <button
                type="button"
                className={`${styles.action} ${styles.primary}`}
                onClick={() => update(nextQuestion(state, questions), true)}
              >
                {last ? 'Ver resultado' : 'Siguiente pregunta'}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
