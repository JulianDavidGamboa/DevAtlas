// How a caller treats its calls: the wait before a retry and the circuit
// breaker. Pure functions, in seconds of traffic.
import type { BreakerDefinition, CallLimits, CircuitStatus, RetryWait } from './types';

export interface Circuit {
  status: CircuitStatus;
  /** Consecutive failed calls while closed. */
  failures: number;
  /** When it last opened. */
  openedAt: number;
  /** Whether the single call of a half-open circuit is on its way. */
  probing: boolean;
}

export const closedCircuit = (): Circuit => ({
  status: 'closed',
  failures: 0,
  openedAt: 0,
  probing: false,
});

export const openCircuit = (now: number): Circuit => ({
  ...closedCircuit(),
  status: 'open',
  openedAt: now,
});

/** Seconds to wait before a retry; `retry` is 1 for the first one. */
export function retryDelay(
  wait: RetryWait,
  { baseSeconds, capSeconds }: CallLimits,
  retry: number,
  random: number,
): number {
  if (wait === 'none') return 0;
  const longest = Math.min(capSeconds, baseSeconds * 2 ** (retry - 1));

  return wait === 'full-jitter' ? random * longest : longest;
}

/** An open circuit lets a probe through once it has waited long enough. */
export function tickCircuit(circuit: Circuit, { openSeconds }: BreakerDefinition, now: number) {
  return circuit.status === 'open' && now - circuit.openedAt >= openSeconds
    ? { ...circuit, status: 'half-open' as const }
    : circuit;
}

/** Whether a call may leave now, and the circuit once it has. */
export function admit(circuit: Circuit) {
  const probe = circuit.status === 'half-open' && !circuit.probing;

  return {
    allowed: circuit.status === 'closed' || probe,
    probe,
    circuit: probe ? { ...circuit, probing: true } : circuit,
  };
}

/** The circuit after the reply to a call. */
export function report(
  circuit: Circuit,
  { failureThreshold }: BreakerDefinition,
  { ok, probe }: { ok: boolean; probe: boolean },
  now: number,
): Circuit {
  if (probe) return ok ? closedCircuit() : openCircuit(now);
  // Replies to calls sent before it opened say nothing new.
  if (circuit.status !== 'closed') return circuit;
  if (ok) return closedCircuit();
  const failures = circuit.failures + 1;

  return failures >= failureThreshold ? openCircuit(now) : { ...circuit, failures };
}
