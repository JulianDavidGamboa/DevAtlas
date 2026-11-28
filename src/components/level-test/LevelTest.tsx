// The level test: introduction, one question at a time, and the recommended
// route. The progress and the result stay in this browser.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import {
  getAnswerOptions,
  goBack,
  goNext,
  loadTest,
  NEW_TEST,
  pickAnswer,
  recommendLevel,
  saveTest,
  scoreByLevel,
  startTest,
  type TestQuestion,
  type TestState,
} from '../../lib/level-test';
import { getLevel, type LevelId } from '../../lib/levels';
import { routeHref, type Route } from '../../lib/routes';
import { getTabForKey } from '../../lib/tabs';
import styles from './LevelTest.module.css';

const LETTERS = 'ABCDEFGH';
const storage = () => window.localStorage;
/** A radio group also moves with the vertical arrows. */
const VERTICAL_KEYS: Record<string, string> = {
  ArrowDown: 'ArrowRight',
  ArrowUp: 'ArrowLeft',
};

type Advice = Pick<Route, 'level' | 'recommendation' | 'perfectRecommendation'>;

interface Props {
  questions: readonly TestQuestion[];
  routes: readonly Advice[];
}

const levelColor = (level: LevelId) =>
  ({ '--level-color': `var(--color-level-${level})` }) as CSSProperties;

function summarize(questions: readonly TestQuestion[], state: TestState) {
  const scores = scoreByLevel(questions, state.answers);

  return {
    scores,
    correct: scores.reduce((total, score) => total + score.correct, 0),
    recommended: recommendLevel(scores),
  };
}

/** What a screen reader hears when the view changes. */
function announce(questions: readonly TestQuestion[], state: TestState): string {
  if (state.index < 0) return '';
  if (!state.done) return `Pregunta ${state.index + 1} de ${questions.length}`;

  const { correct, recommended } = summarize(questions, state);

  return `Resultado: ${correct} de ${questions.length}. Ruta recomendada: ${getLevel(recommended.level).name}.`;
}

export default function LevelTest({ questions, routes }: Props) {
  const [state, setState] = useState<TestState>(NEW_TEST);
  const [announcement, setAnnouncement] = useState('');
  // Set by the reader's actions, so restoring the progress never moves the focus.
  const moveFocus = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    setState(loadTest(storage, questions));
    // The questions are fixed for the life of the page.
  }, []);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    heading.current?.focus();
  }, [state.index, state.done]);

  const update = (changed: TestState) => {
    if (changed === state) return;
    const moved = changed.index !== state.index || changed.done !== state.done;
    saveTest(storage, questions, changed);
    setState(changed);
    if (!moved) return;

    moveFocus.current = true;
    setAnnouncement(announce(questions, changed));
  };

  const running = state.index >= 0 && !state.done;

  return (
    <div className={styles.test}>
      <p className="visually-hidden" role="status" data-announcement="">
        {announcement}
      </p>

      {state.index < 0 && (
        <div className={styles.intro}>
          <p className={styles.eyebrow}>Test de nivel</p>
          <h1 ref={heading} tabIndex={-1}>
            ¿Por dónde empiezo?
          </h1>
          <p className={styles.lead}>
            {questions.length} preguntas, unos 3 minutos. Subimos de dificultad poco a poco y al
            final te recomendamos la ruta con la que empezar. No hay nota; tu resultado se guarda
            solo en este navegador.
          </p>
          <ul data-requires-js="">
            <li>Puedes cambiar tu respuesta antes de avanzar.</li>
            <li>Si no sabes una, elige “No lo sé”: cuenta como error, pero ayuda a afinar tu ruta.</li>
          </ul>
          <button
            type="button"
            className={styles.primary}
            onClick={() => update(startTest())}
            data-requires-js=""
          >
            Empezar el test
          </button>
        </div>
      )}

      {running && (
        <Question
          questions={questions}
          state={state}
          heading={heading}
          onPick={(option) => update(pickAnswer(state, questions, option))}
          onBack={() => update(goBack(state))}
          onNext={() => update(goNext(state, questions))}
        />
      )}

      {state.done && (
        <Result
          {...summarize(questions, state)}
          total={questions.length}
          routes={routes}
          heading={heading}
          onRestart={() => update(NEW_TEST)}
        />
      )}
    </div>
  );
}

interface QuestionProps {
  questions: readonly TestQuestion[];
  state: TestState;
  heading: React.RefObject<HTMLHeadingElement | null>;
  onPick(option: number): void;
  onBack(): void;
  onNext(): void;
}

function Question({ questions, state, heading, onPick, onBack, onNext }: QuestionProps) {
  const question = questions[state.index]!;
  const options = getAnswerOptions(question);
  const picked = state.answers[state.index];
  const last = state.index + 1 === questions.length;
  const group = useRef<HTMLDivElement>(null);

  const move = (event: KeyboardEvent, current: number) => {
    const target = getTabForKey(VERTICAL_KEYS[event.key] ?? event.key, current, options.length);
    if (target === null) return;

    event.preventDefault();
    onPick(target);
    group.current?.querySelectorAll<HTMLElement>('[role="radio"]')[target]?.focus();
  };

  return (
    <section className={styles.running} aria-labelledby="test-question">
      <h1 className="visually-hidden">Test de nivel</h1>
      <div className={styles.status}>
        <span className={styles.position} data-position="">
          Pregunta {state.index + 1} de {questions.length}
        </span>
        <span className={styles.topic}>{question.topic}</span>
      </div>
      <div className={styles.bars} aria-hidden="true">
        {questions.map(({ id }, index) => (
          <span
            key={id}
            data-bar={
              index < state.index ? 'done' : index === state.index ? 'current' : 'pending'
            }
          />
        ))}
      </div>
      <h2 id="test-question" ref={heading} tabIndex={-1} data-question="">
        {question.q}
      </h2>
      <div
        ref={group}
        className={styles.options}
        role="radiogroup"
        aria-labelledby="test-question"
      >
        {options.map((option, index) => {
          const checked = picked === index;

          return (
            <button
              key={`${question.id}-${index}`}
              type="button"
              role="radio"
              aria-checked={checked}
              // One tab stop: the checked option, or the first one.
              tabIndex={index === (picked ?? 0) ? 0 : -1}
              onClick={() => onPick(index)}
              onKeyDown={(event) => move(event, index)}
            >
              <span className={styles.mark} aria-hidden="true">
                {checked ? '✓' : LETTERS[index]}
              </span>
              <span data-option-text="">{option}</span>
            </button>
          );
        })}
      </div>
      <div className={styles.moves}>
        {state.index > 0 ? (
          <button type="button" className={styles.secondary} onClick={onBack} data-back="">
            Anterior
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          className={styles.primary}
          aria-disabled={picked === undefined}
          onClick={onNext}
          data-next=""
        >
          {last ? 'Ver resultado' : 'Siguiente'}
        </button>
      </div>
    </section>
  );
}

type ResultProps = ReturnType<typeof summarize> & {
  total: number;
  routes: readonly Advice[];
  heading: React.RefObject<HTMLHeadingElement | null>;
  onRestart(): void;
};

function Result({
  scores,
  correct,
  recommended,
  total,
  routes,
  heading,
  onRestart,
}: ResultProps) {
  const { name } = getLevel(recommended.level);
  const advice = routes.find((route) => route.level === recommended.level)!;
  const text =
    (recommended.perfect && advice.perfectRecommendation) || advice.recommendation;

  return (
    <section className={styles.result} style={levelColor(recommended.level)} data-result="">
      <div className={styles.verdict}>
        <p className={styles.eyebrow}>
          Tu resultado · {correct} de {total}
        </p>
        <h1 ref={heading} tabIndex={-1}>
          Empieza por la ruta <span>{name}</span>
        </h1>
        <p className={styles.lead}>{text}</p>
      </div>
      <ul className={styles.scores} aria-label="Aciertos por nivel">
        {scores.map((score) => (
          <li key={score.level} style={levelColor(score.level)} data-level-score={score.level}>
            <span className={styles.levelName}>{getLevel(score.level).name}</span>
            <span className={styles.track} aria-hidden="true">
              <span style={{ width: `${(score.correct / score.total) * 100}%` }} />
            </span>
            <span className={styles.tally}>
              <span data-score="">
                {score.correct}/{score.total}
              </span>
              <span className="visually-hidden"> respuestas correctas</span>
            </span>
          </li>
        ))}
      </ul>
      <div className={styles.actions}>
        <a className={styles.primary} href={routeHref(recommended.level)} data-recommended="">
          Ver la ruta {name}
        </a>
        <button type="button" className={styles.secondary} onClick={onRestart}>
          Repetir el test
        </button>
      </div>
    </section>
  );
}
