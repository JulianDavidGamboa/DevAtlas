// Scheduling, pausing and step control of the engine.
import { describe, expect, it } from 'vitest';
import { DiagramEngine } from './engine';
import { createFakeClock } from './engine.fakes';
import { getDiagram } from './registry';

const diagram = getDiagram('load-balancer');

function setup({ reducedMotion = false, visible = true } = {}) {
  const clock = createFakeClock();
  const engine = new DiagramEngine(diagram, { clock });
  engine.start({ reducedMotion });
  engine.setVisible(visible);

  return { clock, engine };
}

const time = (engine: DiagramEngine) => engine.getState().time;

describe('DiagramEngine: loop', () => {
  it('does nothing until it is started and visible', () => {
    const clock = createFakeClock();
    const engine = new DiagramEngine(diagram, { clock });
    expect(clock.pending()).toBe(0);

    engine.setVisible(true);
    expect(clock.pending()).toBe(0);

    engine.start({ reducedMotion: false });
    expect(clock.pending()).toBe(1);
  });

  it('keeps a single frame request, whatever is called', () => {
    const { clock, engine } = setup();

    engine.start({ reducedMotion: false });
    engine.setVisible(true);
    engine.setStep(2);
    engine.setAlgorithm('ip-hash');
    engine.replay();
    engine.play();

    expect(clock.pending()).toBe(1);
    clock.run(10);
    expect(clock.pending()).toBe(1);
    expect(clock.maxPending()).toBe(1);
  });

  it('advances the simulation by the elapsed time', () => {
    const { clock, engine } = setup();
    const start = time(engine);

    clock.run(31);

    // The first frame counts as one thirtieth of a second.
    expect(time(engine) - start).toBeCloseTo(1 / 30 + 30 * 0.04);
  });

  it('draws at most about thirty frames per second', () => {
    const { clock, engine } = setup();
    let frames = 0;
    engine.subscribe(() => {
      frames += 1;
    });

    clock.run(61, 1000 / 60);

    expect(frames).toBeLessThanOrEqual(31);
    expect(frames).toBeGreaterThanOrEqual(28);
    expect(clock.pending()).toBe(1);
  });

  it('bounds a long gap between frames', () => {
    const { clock, engine } = setup();
    clock.run(2);
    const before = time(engine);

    clock.run(1, 5000);

    expect(time(engine) - before).toBeCloseTo(0.05);
  });

  it('is deterministic for the same timestamps', () => {
    const first = setup();
    const second = setup();

    first.clock.run(120);
    second.clock.run(120);

    expect(first.engine.getSnapshot()).toEqual(second.engine.getSnapshot());
  });
});

describe('DiagramEngine: visibility', () => {
  it('stops requesting frames while not visible', () => {
    const { clock, engine } = setup();
    clock.run(5);
    const before = time(engine);

    engine.setVisible(false);

    expect(clock.pending()).toBe(0);
    expect(time(engine)).toBe(before);
  });

  it('resumes without a time jump', () => {
    const { clock, engine } = setup();
    clock.run(5);
    engine.setVisible(false);
    const before = time(engine);
    clock.wait(60_000);

    engine.setVisible(true);
    clock.run(1);

    expect(time(engine) - before).toBeCloseTo(1 / 30);
  });

  it('applies a step chosen while hidden, and animates it once visible', () => {
    const { clock, engine } = setup({ visible: false });

    engine.setStep(1);

    expect(engine.getStep()).toBe(1);
    expect(clock.pending()).toBe(0);
    expect(engine.getState().levels.entities.balancer).toBeLessThan(1);

    engine.setVisible(true);
    clock.run(40);
    expect(engine.getState().levels.entities.balancer).toBe(1);
  });
});

describe('DiagramEngine: pause and replay', () => {
  it('stops the loop once paused and settled', () => {
    const { clock, engine } = setup();
    clock.run(30);

    engine.pause();

    expect(engine.getSnapshot().status).toBe('paused');
    expect(clock.pending()).toBe(0);
  });

  it('resumes where it stopped', () => {
    const { clock, engine } = setup();
    clock.run(30);
    engine.pause();
    const { packets, elapsed } = engine.getState();
    clock.wait(10_000);

    engine.play();
    expect(engine.getSnapshot().status).toBe('playing');
    expect(engine.getState().packets).toEqual(packets);
    clock.run(1);
    expect(engine.getState().elapsed - elapsed).toBeCloseTo(1 / 30);
  });

  it('still eases to a new step while paused, then stops again', () => {
    const { clock, engine } = setup();
    clock.run(10);
    engine.pause();

    engine.setStep(2);
    expect(clock.pending()).toBe(1);
    clock.run(100);

    expect(engine.getState().levels.entities.serverB).toBe(1);
    expect(engine.getState().packets).toEqual([]);
    expect(clock.pending()).toBe(0);
  });

  it('plays again when the step is replayed', () => {
    const { clock, engine } = setup();
    engine.setStep(2);
    clock.run(60);
    engine.pause();

    engine.replay();

    expect(engine.getSnapshot().status).toBe('playing');
    expect(engine.getState()).toMatchObject({ step: 2, elapsed: 0, packets: [] });
    expect(clock.pending()).toBe(1);
  });
});

describe('DiagramEngine: steps and algorithms', () => {
  it('changes step within range', () => {
    const { engine } = setup();

    engine.setStep(3);
    expect(engine.getStep()).toBe(3);
    engine.setStep(40);
    expect(engine.getStep()).toBe(4);
    engine.setStep(-1);
    expect(engine.getStep()).toBe(0);
  });

  it('changes the algorithm and ignores unknown ones', () => {
    const { engine } = setup();

    engine.setAlgorithm('ip-hash');
    engine.setAlgorithm('random');

    expect(engine.getAlgorithm()).toBe('ip-hash');
    expect(engine.getSnapshot().algorithm).toBe('ip-hash');
  });

  it('keeps the traffic when only the algorithm changes', () => {
    const { clock, engine } = setup();
    engine.setStep(3);
    clock.run(40);
    const { packets } = engine.getState();

    engine.setAlgorithm('least-connections');

    expect(engine.getState().packets).toEqual(packets);
  });
});

describe('DiagramEngine: subscriptions', () => {
  it('delivers the state to paint after every change', () => {
    const { clock, engine } = setup();
    const received: number[] = [];
    engine.subscribe((snapshot) => received.push(snapshot.step));

    engine.setStep(2);
    clock.run(1);

    expect(received).toEqual([2, 2]);
  });

  it('keeps the same snapshot until something changes', () => {
    const { engine } = setup({ visible: false });
    const snapshot = engine.getSnapshot();

    expect(engine.getSnapshot()).toBe(snapshot);
    engine.setStep(1);
    expect(engine.getSnapshot()).not.toBe(snapshot);
  });

  it('stops delivering after unsubscribing', () => {
    const { engine } = setup();
    let calls = 0;
    const unsubscribe = engine.subscribe(() => {
      calls += 1;
    });

    unsubscribe();
    engine.setStep(1);

    expect(calls).toBe(0);
  });

  it('offers an initial snapshot that never changes, for server rendering', () => {
    const { clock, engine } = setup();
    const initial = engine.getInitialSnapshot();

    engine.setStep(2);
    clock.run(5);

    expect(engine.getInitialSnapshot()).toBe(initial);
    expect(initial).toMatchObject({ step: 0, status: 'still' });
    expect(initial.frame.packets.length).toBeGreaterThan(0);
    expect(new DiagramEngine(diagram, { clock }).getInitialSnapshot()).toEqual(initial);
  });
});

describe('DiagramEngine: teardown', () => {
  it('cancels the pending frame when stopped', () => {
    const { clock, engine } = setup();

    engine.stop();
    expect(clock.pending()).toBe(0);

    engine.setStep(2);
    engine.setVisible(true);
    engine.play();
    expect(clock.pending()).toBe(0);
  });

  it('can start again without a time jump', () => {
    const { clock, engine } = setup();
    clock.run(5);
    engine.stop();
    const before = time(engine);
    clock.wait(9_000);

    engine.start({ reducedMotion: false });
    engine.setVisible(true);
    clock.run(1);

    expect(time(engine) - before).toBeCloseTo(1 / 30);
  });
});

describe('DiagramEngine: reduced motion', () => {
  it('shows a still frame and runs no loop', () => {
    const { clock, engine } = setup({ reducedMotion: true });

    expect(clock.pending()).toBe(0);
    expect(engine.getSnapshot().status).toBe('still');
    expect(engine.getSnapshot().frame.packets.length).toBeGreaterThan(0);
  });

  it('jumps to a still frame of the chosen step', () => {
    const { clock, engine } = setup({ reducedMotion: true });

    engine.setStep(4);

    expect(clock.pending()).toBe(0);
    expect(engine.getState().levels.entities.serverB).toBe(1);
    expect(engine.getState().metrics.srv).toMatchObject({ value: '2 / 3', changedAt: null });
    expect(engine.getState().packets.length).toBeGreaterThan(0);
  });

  it('updates the readings of a new algorithm without animating', () => {
    const { clock, engine } = setup({ reducedMotion: true });
    engine.setStep(3);

    engine.setAlgorithm('ip-hash');

    expect(clock.pending()).toBe(0);
    expect(engine.getState().metrics.p95).toMatchObject({ value: '160 ms', changedAt: null });
  });

  it('animates only after the reader asks for it', () => {
    const { clock, engine } = setup({ reducedMotion: true });

    engine.play();

    expect(engine.getSnapshot().status).toBe('playing');
    expect(clock.pending()).toBe(1);
    engine.pause();
    expect(engine.getSnapshot().status).toBe('paused');
    expect(clock.pending()).toBe(0);
  });

  describe('playing from the still of the outage', () => {
    /** Plays until the cut and returns what happened with server 2 before it. */
    function watch({ clock, engine }: ReturnType<typeof setup>) {
      const failures = new Set<number>();
      const link = () => engine.getSnapshot().frame.links.find(({ id }) => id === 'toB')!;
      let frames = 0;
      while (!link().broken && frames < 400) {
        clock.run(1);
        frames += 1;
        for (const burst of engine.getState().bursts) {
          if (burst.kind === 'fail') failures.add(burst.id);
        }
      }

      return { failures: failures.size, cut: link().broken, frames };
    }

    it.each(['round-robin', 'least-connections', 'ip-hash'])(
      'runs the whole step with %s, failures first and then the cut',
      (algorithm) => {
        const page = setup({ reducedMotion: true });
        page.engine.setAlgorithm(algorithm);
        page.engine.setStep(4);

        page.engine.play();

        expect(page.engine.getState()).toMatchObject({ elapsed: 0, packets: [], bursts: [] });
        expect(page.engine.getState().metrics.srv!.value).toBe('3 / 3');
        const seen = watch(page);
        expect(seen.failures).toBeGreaterThanOrEqual(2);
        expect(seen.cut).toBe(true);
      },
    );

    it('starts over as well after pausing and choosing the step again', () => {
      const page = setup({ reducedMotion: true });
      page.engine.setStep(4);
      page.engine.play();
      page.clock.run(20);
      page.engine.pause();
      page.engine.setStep(4);

      page.engine.play();

      expect(page.engine.getState().elapsed).toBe(0);
    });

    it('resumes, without starting over, a motion that was paused', () => {
      const page = setup({ reducedMotion: true });
      page.engine.setStep(4);
      page.engine.play();
      page.clock.run(40);
      page.engine.pause();
      const { elapsed } = page.engine.getState();

      page.engine.play();

      expect(elapsed).toBeGreaterThan(1);
      expect(page.engine.getState().elapsed).toBe(elapsed);
    });

    it('also starts over when the preference was switched on during the step', () => {
      const page = setup();
      page.engine.setStep(4);
      page.clock.run(30);
      page.engine.setReducedMotion(true);

      page.engine.play();

      expect(page.engine.getState().elapsed).toBe(0);
    });

    it('resumes after a pause once the motion came back on its own', () => {
      const page = setup({ reducedMotion: true });
      page.engine.setStep(4);
      page.engine.setReducedMotion(false);
      page.clock.run(20);
      page.engine.pause();
      const { elapsed } = page.engine.getState();

      page.engine.play();

      expect(page.engine.getState().elapsed).toBe(elapsed);
    });

    it('keeps going from the still in a step without an outage', () => {
      const page = setup({ reducedMotion: true });
      page.engine.setStep(2);
      const { elapsed, packets } = page.engine.getState();

      page.engine.play();

      expect(page.engine.getState().elapsed).toBe(elapsed);
      expect(page.engine.getState().packets).toEqual(packets);
    });
  });

  it('shows still frames again when paused', () => {
    const { clock, engine } = setup({ reducedMotion: true });
    engine.play();
    engine.pause();

    engine.setStep(2);

    expect(clock.pending()).toBe(0);
    expect(engine.getState().levels.entities.serverB).toBe(1);
  });

  it('replays by starting the motion, as an explicit request', () => {
    const { clock, engine } = setup({ reducedMotion: true });

    engine.replay();

    expect(engine.getSnapshot().status).toBe('playing');
    expect(clock.pending()).toBe(1);
  });

  it('stops as soon as the preference is switched on', () => {
    const { clock, engine } = setup();
    engine.setStep(2);
    clock.run(2);

    engine.setReducedMotion(true);

    expect(clock.pending()).toBe(0);
    expect(engine.getSnapshot().status).toBe('still');
    expect(engine.getState().levels.entities.serverB).toBe(1);
  });

  it('plays again when the preference is switched off, unless paused', () => {
    const playing = setup({ reducedMotion: true });
    playing.engine.setReducedMotion(false);
    expect(playing.engine.getSnapshot().status).toBe('playing');

    const paused = setup();
    paused.engine.pause();
    paused.engine.setReducedMotion(true);
    paused.engine.setReducedMotion(false);
    expect(paused.engine.getSnapshot().status).toBe('paused');
  });
});
