import { expect, it, vi } from 'vitest';
import * as simulation from '../src/simulate-run.js';

it('uses the requested round budget in every report run, including seeds and bonus comparisons', async () => {
  const argv = process.argv;
  const simulate = vi.spyOn(simulation, 'simulateRun');
  const output = vi.spyOn(console, 'log').mockImplementation(() => {});
  process.argv = [
    'node',
    'cli.ts',
    '--round-hours',
    '0.001',
    '--rounds',
    '1',
    '--probe-hours',
    '0',
  ];
  try {
    await import('../src/cli.js');
    expect(simulate.mock.calls.length).toBeGreaterThan(1);
    for (const [, options] of simulate.mock.calls) {
      expect(options.maxSecondsPerRound).toBe(3.6);
    }
  } finally {
    process.argv = argv;
    simulate.mockRestore();
    output.mockRestore();
  }
}, 15_000);
