import { describe, expect, it } from 'vitest';
import { admit, closedCircuit, openCircuit, report, retryDelay, tickCircuit } from './calls';

const LIMITS = { baseSeconds: 1, capSeconds: 3 };
const BREAKER = { failureThreshold: 3, openSeconds: 5 };

describe('retryDelay', () => {
  it('does not wait without a wait strategy', () => {
    expect([1, 2, 3].map((retry) => retryDelay('none', LIMITS, retry, 0.9))).toEqual([0, 0, 0]);
  });

  it('doubles the wait on each retry, up to the cap', () => {
    expect([1, 2, 3, 4].map((retry) => retryDelay('exponential', LIMITS, retry, 0.9))).toEqual([
      1, 2, 3, 3,
    ]);
  });

  it('takes a random share of the capped wait with full jitter', () => {
    expect([1, 2, 3].map((retry) => retryDelay('full-jitter', LIMITS, retry, 0.5))).toEqual([
      0.5, 1, 1.5,
    ]);
    expect(retryDelay('full-jitter', LIMITS, 2, 0)).toBe(0);
  });
});

describe('circuit', () => {
  const fail = { ok: false, probe: false };
  const times = (count: number) =>
    Array.from({ length: count }).reduce<ReturnType<typeof report>>(
      (circuit) => report(circuit, BREAKER, fail, 2),
      closedCircuit(),
    );

  it('lets every call through while closed', () => {
    expect(admit(closedCircuit())).toEqual({
      allowed: true,
      probe: false,
      circuit: closedCircuit(),
    });
  });

  it('opens at the threshold of consecutive failures, not before', () => {
    expect(times(2).status).toBe('closed');
    expect(times(3)).toMatchObject({ status: 'open', openedAt: 2 });
  });

  it('forgets the failures after a success', () => {
    const recovered = report(times(2), BREAKER, { ok: true, probe: false }, 2);

    expect(report(recovered, BREAKER, fail, 2).status).toBe('closed');
  });

  it('lets nothing through while open', () => {
    expect(admit(openCircuit(0)).allowed).toBe(false);
  });

  it('turns half-open only once the wait is over', () => {
    expect(tickCircuit(openCircuit(1), BREAKER, 5.9).status).toBe('open');
    expect(tickCircuit(openCircuit(1), BREAKER, 6).status).toBe('half-open');
    expect(tickCircuit(closedCircuit(), BREAKER, 60)).toEqual(closedCircuit());
  });

  const halfOpen = () => tickCircuit(openCircuit(0), BREAKER, 5);

  it('lets a single probe through while half-open', () => {
    const first = admit(halfOpen());

    expect(first).toMatchObject({ allowed: true, probe: true });
    expect(admit(first.circuit).allowed).toBe(false);
  });

  it('closes when the probe succeeds', () => {
    const probing = admit(halfOpen()).circuit;

    expect(report(probing, BREAKER, { ok: true, probe: true }, 6)).toEqual(closedCircuit());
  });

  it('opens again, for a new wait, when the probe fails', () => {
    const probing = admit(halfOpen()).circuit;

    expect(report(probing, BREAKER, { ok: false, probe: true }, 6)).toMatchObject({
      status: 'open',
      openedAt: 6,
    });
  });

  // Replies to calls sent before it opened must not move it.
  it.each([true, false])('ignores a late reply (ok: %s) unless it is the probe', (ok) => {
    const late = { ok, probe: false };

    expect(report(openCircuit(1), BREAKER, late, 4)).toEqual(openCircuit(1));
    expect(report(halfOpen(), BREAKER, late, 6)).toEqual(halfOpen());
  });
});
