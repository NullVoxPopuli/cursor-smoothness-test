import { mean, median, percentile, sorted } from "./stats.ts";

export interface RefreshRate {
  /**
   * Frames per second, from the frames that took about one frame time.
   */
  hz: number;

  /**
   * The common refresh rate that `hz` is close to, if any.
   */
  nominal: number | undefined;

  frameMs: number;

  /**
   * Spread of the frame times, from the 10th to the 90th percentile.
   */
  jitterMs: number;

  /**
   * Frames that took 1.5 frame times or longer.
   * The browser skipped a screen refresh for each one.
   */
  longFrames: number;

  frames: number;
}

const COMMON_RATES = [
  24, 30, 48, 50, 60, 72, 75, 85, 90, 100, 120, 144, 160, 165, 170, 175, 180, 200, 240, 280, 300,
  360, 480, 500, 540,
];

/**
 * Within this fraction of a common rate, the rate is called by its common name.
 */
const NOMINAL_TOLERANCE = 0.03;

function nominalRate(hz: number): number | undefined {
  for (const rate of COMMON_RATES) {
    if (Math.abs(hz - rate) / rate <= NOMINAL_TOLERANCE) return rate;
  }

  return undefined;
}

/**
 * `times` are `requestAnimationFrame` timestamps, in order.
 *
 * The median frame time ignores the frames that the browser skipped.
 * The mean of the frames near the median gives a more exact rate
 * than the median alone, because timestamps are rounded.
 */
export function analyzeFrames(times: ArrayLike<number>): RefreshRate {
  const deltas: number[] = [];

  for (let i = 1; i < times.length; i++) {
    deltas.push((times[i] as number) - (times[i - 1] as number));
  }

  const typical = median(deltas);
  const normal: number[] = [];
  let longFrames = 0;

  for (const delta of deltas) {
    if (delta >= typical * 1.5) {
      longFrames++;
    } else if (delta > typical * 0.5) {
      normal.push(delta);
    }
  }

  const frameMs = mean(normal);
  const hz = 1000 / frameMs;
  const sortedNormal = sorted(normal);

  return {
    hz,
    nominal: nominalRate(hz),
    frameMs,
    jitterMs: percentile(sortedNormal, 0.9) - percentile(sortedNormal, 0.1),
    longFrames,
    frames: deltas.length,
  };
}

/**
 * Collects animation frames for `durationMs`.
 *
 * A hidden tab gets no animation frames, so this waits until the tab is visible again.
 */
export function collectFrames(durationMs: number): Promise<number[]> {
  return new Promise((resolve) => {
    const times: number[] = [];

    function tick(time: number) {
      times.push(time);

      if (time - (times[0] as number) >= durationMs) {
        resolve(times);

        return;
      }

      requestAnimationFrame(tick);
    }

    requestAnimationFrame(tick);
  });
}

export async function measureRefreshRate(durationMs = 1500): Promise<RefreshRate> {
  return analyzeFrames(await collectFrames(durationMs));
}
