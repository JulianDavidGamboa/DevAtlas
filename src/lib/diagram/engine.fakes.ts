import type { FrameClock } from './engine';

/** A manual `requestAnimationFrame`, so tests control time. */
export function createFakeClock(): FrameClock & {
  /** Delivers up to `frames` frames, `interval` milliseconds apart. */
  run(frames: number, interval?: number): void;
  wait(milliseconds: number): void;
  pending(): number;
  maxPending(): number;
} {
  const queue = new Map<number, (timestamp: number) => void>();
  let now = 1000;
  let handle = 0;
  let most = 0;

  return {
    request(callback) {
      handle += 1;
      queue.set(handle, callback);
      most = Math.max(most, queue.size);

      return handle;
    },
    cancel(id) {
      queue.delete(id);
    },
    run(frames, interval = 40) {
      for (let frame = 0; frame < frames; frame += 1) {
        const callbacks = [...queue.values()];
        queue.clear();
        now += interval;
        callbacks.forEach((callback) => callback(now));
      }
    },
    wait(milliseconds) {
      now += milliseconds;
    },
    pending: () => queue.size,
    maxPending: () => most,
  };
}
