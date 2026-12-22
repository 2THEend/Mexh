/**
 * Pure audio signal helpers (no Web Audio DOM globals required so they are
 * directly unit-testable with Node's test runner).
 */

export function peakNormalizeBuffer(samples: Float32Array, targetPeak = 0.85): Float32Array {
  let maxAbs = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > maxAbs) maxAbs = a;
  }
  if (maxAbs < 1e-6) {
    return samples;
  }
  const scale = targetPeak / maxAbs;
  for (let i = 0; i < samples.length; i++) {
    samples[i] *= scale;
  }
  return samples;
}

export function speedToThrusterGain(speedMs: number, boosting: boolean): number {
  if (boosting) return 0.38;
  const norm = Math.max(0, Math.min(1, speedMs / 22));
  return norm * 0.14;
}

export function computePitchJitter(seed: number, range = 0.08): number {
  const clamped = Math.max(0, Math.min(1, seed));
  return 1 + (clamped * 2 - 1) * range;
}
