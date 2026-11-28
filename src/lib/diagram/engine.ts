// Drives one diagram: owns its state, its single animation frame request and the
// rules about when that loop may run. No DOM and no React in here.
import { toFrame, type DiagramFrame } from './frame';
import {
  advance,
  fixedAlgorithm,
  isSettled,
  previewState,
  replayStep,
  selectAlgorithm,
  selectStep,
  settle,
  clampStep,
  type SimulationState,
} from './simulation';
import type { DiagramDefinition } from './types';

export interface FrameClock {
  request(callback: (timestamp: number) => void): number;
  cancel(handle: number): void;
}

/** `still` is a frame shown without motion that the reader never paused. */
export type PlaybackStatus = 'playing' | 'paused' | 'still';

export interface DiagramSnapshot {
  step: number;
  algorithm: string;
  /** Whether the step uses that algorithm whatever the reader chooses. */
  fixed: boolean;
  status: PlaybackStatus;
  frame: DiagramFrame;
}

type Listener = (snapshot: DiagramSnapshot) => void;

/** About thirty frames per second, which is plenty for these drawings. */
const MIN_FRAME_MS = 32;
const FIRST_FRAME_SECONDS = 1 / 30;
/** Longest step of the simulation, so a stalled page does not jump ahead. */
const MAX_FRAME_SECONDS = 0.05;

// Read at call time: the module is also imported while building the pages.
const browserClock: FrameClock = {
  request: (callback) => window.requestAnimationFrame(callback),
  cancel: (handle) => window.cancelAnimationFrame(handle),
};

export class DiagramEngine {
  readonly definition: DiagramDefinition;
  #clock: FrameClock;
  #state: SimulationState;
  #listeners = new Set<Listener>();
  #started = false;
  #visible = false;
  #reducedMotion = false;
  /** What the reader asked for. Without a request, motion follows the system. */
  #choice: 'play' | 'pause' | null = null;
  #handle: number | null = null;
  /** Whether the state is a still frame, composed instead of played. */
  #still = false;
  #lastTimestamp: number | null = null;
  #snapshot: DiagramSnapshot | null = null;
  #initial: DiagramSnapshot;

  constructor(
    definition: DiagramDefinition,
    { clock = browserClock }: { clock?: FrameClock } = {},
  ) {
    this.definition = definition;
    this.#clock = clock;
    this.#state = previewState(definition, 0, definition.defaultAlgorithm);
    this.#initial = this.getSnapshot();
  }

  /** Allows the loop to run, within the limits of visibility and motion. */
  start({ reducedMotion }: { reducedMotion: boolean }): void {
    this.#started = true;
    this.#reducedMotion = reducedMotion;
    if (this.#showsStills()) this.#showStill(this.#state.step, this.#state.algorithm);
    this.#changed();
  }

  /** Cancels the loop. The state is kept, so the diagram can start again. */
  stop(): void {
    this.#started = false;
    this.#changed();
  }

  setVisible(visible: boolean): void {
    if (visible === this.#visible) return;
    this.#visible = visible;
    this.#sync();
  }

  setReducedMotion(reducedMotion: boolean): void {
    if (reducedMotion === this.#reducedMotion) return;
    this.#reducedMotion = reducedMotion;
    if (reducedMotion) {
      // Asking for motion before does not override the new preference.
      if (this.#choice === 'play') this.#choice = null;
      this.#showStill(this.#state.step, this.#state.algorithm);
    }
    this.#changed();
  }

  setStep(step: number): void {
    if (this.#showsStills()) {
      this.#showStill(clampStep(this.definition, step), this.#state.algorithm);
    } else {
      this.#state = selectStep(this.definition, this.#state, step);
      this.#still = false;
    }
    this.#changed();
  }

  setAlgorithm(algorithm: string): void {
    if (!this.definition.algorithms.some(({ id }) => id === algorithm)) return;
    if (this.#showsStills()) {
      this.#showStill(this.#state.step, algorithm);
    } else {
      this.#state = selectAlgorithm(this.definition, this.#state, algorithm);
    }
    this.#changed();
  }

  /** Runs the current step again from its beginning. */
  replay(): void {
    this.#choice = 'play';
    this.#state = replayStep(this.definition, this.#state);
    this.#still = false;
    this.#changed();
  }

  play(): void {
    // The still of an outage or of a circuit breaker shows how it ends: play
    // the step from the beginning.
    const { outage, breaker } = this.definition.steps[this.#state.step]!;
    if (this.#still && (outage || breaker)) {
      this.#state = replayStep(this.definition, this.#state);
      this.#still = false;
    }
    this.#choice = 'play';
    this.#changed();
  }

  pause(): void {
    this.#choice = 'pause';
    // Nothing may keep easing for readers who asked for less motion.
    if (this.#reducedMotion) this.#state = settle(this.definition, this.#state);
    this.#changed();
  }

  subscribe = (listener: Listener): (() => void) => {
    this.#listeners.add(listener);

    return () => {
      this.#listeners.delete(listener);
    };
  };

  getState(): SimulationState {
    return this.#state;
  }

  getStep = (): number => this.#state.step;

  /** The one in effect: a step may fix its own, whatever the reader chose. */
  getAlgorithm = (): string =>
    fixedAlgorithm(this.definition, this.#state.step) ?? this.#state.algorithm;

  /** The same object until something changes. */
  getSnapshot = (): DiagramSnapshot => {
    this.#snapshot ??= {
      step: this.#state.step,
      algorithm: this.getAlgorithm(),
      fixed: fixedAlgorithm(this.definition, this.#state.step) !== undefined,
      status: this.#status(),
      frame: toFrame(this.definition, this.#state),
    };

    return this.#snapshot;
  };

  /** The picture of the page as built, before any script runs. */
  getInitialSnapshot = (): DiagramSnapshot => this.#initial;

  #isPlaying(): boolean {
    if (!this.#started) return false;

    return this.#choice ? this.#choice === 'play' : !this.#reducedMotion;
  }

  #status(): PlaybackStatus {
    if (this.#isPlaying()) return 'playing';

    return this.#started && this.#choice === 'pause' ? 'paused' : 'still';
  }

  #showsStills(): boolean {
    return this.#reducedMotion && this.#choice !== 'play';
  }

  #showStill(step: number, algorithm: string): void {
    this.#state = previewState(this.definition, step, algorithm);
    this.#still = true;
  }

  #needsLoop(): boolean {
    if (!this.#started || !this.#visible) return false;
    if (this.#isPlaying()) return true;

    // Paused: finish the transition to the new step, then rest.
    return !this.#reducedMotion && !isSettled(this.definition, this.#state);
  }

  /** Requests or cancels the frame so that there is exactly one when needed. */
  #sync(): void {
    if (this.#needsLoop()) {
      this.#handle ??= this.#clock.request(this.#tick);

      return;
    }
    if (this.#handle !== null) this.#clock.cancel(this.#handle);
    this.#handle = null;
    // The next frame starts afresh instead of covering the time spent idle.
    this.#lastTimestamp = null;
  }

  #tick = (timestamp: number): void => {
    this.#handle = null;
    const since = this.#lastTimestamp === null ? null : timestamp - this.#lastTimestamp;

    if (since === null || since >= MIN_FRAME_MS) {
      const seconds =
        since === null ? FIRST_FRAME_SECONDS : Math.min(MAX_FRAME_SECONDS, since / 1000);
      this.#lastTimestamp = timestamp;
      const playing = this.#isPlaying();
      this.#still &&= !playing;
      this.#state = advance(this.definition, this.#state, seconds, playing);
      this.#emit();
    }
    this.#sync();
  };

  #changed(): void {
    this.#sync();
    this.#emit();
  }

  #emit(): void {
    this.#snapshot = null;
    if (this.#listeners.size === 0) return;
    const snapshot = this.getSnapshot();
    this.#listeners.forEach((listener) => listener(snapshot));
  }
}
