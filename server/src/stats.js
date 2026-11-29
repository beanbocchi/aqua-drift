// Process-wide counters and event-loop health, served at /stats when AQUA_STATS=1 (test/lab reads them).
import { monitorEventLoopDelay } from 'node:perf_hooks';

const loop = monitorEventLoopDelay({ resolution: 10 });
loop.enable();
const counts = {};

export const bump = (k, n = 1) => { counts[k] = (counts[k] || 0) + n; };

export function stats(reset = false) {
  const ms = (v) => Math.round(v / 1e4) / 100;
  const out = {
    loop: { p50: ms(loop.percentile(50)), p99: ms(loop.percentile(99)), max: ms(loop.max) },
    mem: Math.round(process.memoryUsage().rss / 1048576),
    counts: { ...counts },
  };
  if (reset) { loop.reset(); for (const k in counts) delete counts[k]; }
  return out;
}
