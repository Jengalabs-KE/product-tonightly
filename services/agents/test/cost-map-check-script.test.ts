/**
 * The pass and fail rules of scripts/cost-map-check.mjs, tested on sample vitest output.
 */
import { describe, expect, it } from 'vitest';
// @ts-expect-error the script is plain JavaScript without types
import { decide } from '../../../scripts/cost-map-check.mjs';

const plain = ' Test Files  1 passed (1)\n      Tests  54 passed (54)\n';
const coloured = ' \u001b[2m Test Files \u001b[22m \u001b[1m\u001b[32m1 passed\u001b[39m\u001b[22m\u001b[90m (1)\u001b[39m\n      \u001b[2mTests\u001b[22m \u001b[1m\u001b[32m54 passed\u001b[39m\u001b[22m\u001b[90m (54)\u001b[39m\n';

describe('cost-map-check decide', () => {
  it('passes a plain passing run', () => {
    expect(decide({ status: 0, stdout: plain }).code).toBe(0);
  });
  it('passes a passing run with colour codes in the summary', () => {
    expect(decide({ status: 0, stdout: coloured }).code).toBe(0);
  });
  it('fails an exit 0 run where every test was skipped', () => {
    const r = decide({ status: 0, stdout: ' Tests  54 skipped (54)\n' });
    expect(r.code).toBe(1);
    expect(r.message).toMatch(/did not report passed tests/);
  });
  it('fails an exit 0 run with no summary', () => {
    expect(decide({ status: 0, stdout: '' }).code).toBe(1);
    expect(decide({ status: 0, stdout: undefined }).code).toBe(1);
  });
  it('fails a failed run, with plain or coloured output', () => {
    expect(decide({ status: 1, stdout: ' Tests  2 failed | 52 passed (54)\n' }).code).toBe(1);
    expect(decide({ status: 1, stdout: coloured }).code).toBe(1);
  });
  it('fails a run that could not start', () => {
    const r = decide({ error: new Error('spawn ENOENT'), status: null, stdout: '' });
    expect(r.code).toBe(1);
    expect(r.message).toMatch(/could not start the check: spawn ENOENT/);
  });
  it('fails when there is no exit status', () => {
    expect(decide({ status: null, stdout: plain }).code).toBe(1);
  });
});
