import { analyzeFrames } from "./refresh-rate.ts";
import { median, percentile, sorted, standardDeviation } from "./stats.ts";

import type { Frame, Recording, Sample } from "./recorder.ts";
import type { RefreshRate } from "./refresh-rate.ts";

export type Verdict = "smooth" | "uneven" | "choppy" | "too-short";

export interface Assessment {
  verdict: Verdict;
  findings: string[];

  refresh: RefreshRate;

  /**
   * How often the OS reported a position while the pointer moved.
   */
  reportHz: number;

  /**
   * How often the browser dispatched `pointermove` while the pointer moved.
   */
  eventHz: number;

  intervalMedianMs: number;
  intervalP95Ms: number;

  /**
   * Standard deviation of the report intervals, divided by their mean.
   * 0 is a perfect clock.
   */
  intervalVariation: number;

  /**
   * Samples at the same position as the sample before them.
   */
  duplicates: number;
  samples: number;

  movingFrames: number;

  /**
   * Frames that got no new position while the pointer moved.
   * The cursor did not move on those frames.
   */
  stalledFrames: number;

  /**
   * The share of stalled frames that the report rate alone explains.
   */
  expectedStallRate: number;

  /**
   * `perFrame[n]` is the count of moving frames with n new samples.
   * The last entry counts the frames with that many or more.
   */
  perFrame: number[];

  /**
   * New samples per moving frame, in frame order, for a timeline.
   */
  timeline: number[];

  pointerType: string;

  /**
   * What reported the positions, in words: "mouse", "touch screen" or "pen".
   */
  device: string;

  /**
   * False when the browser gave one sample per event.
   * Then the report rate is only the event rate,
   * and the browser can hide reports that the OS sent.
   */
  coalesced: boolean;
}

const PER_FRAME_BUCKETS = 5;
const MIN_MOVING_FRAMES = 30;

/**
 * A pause longer than this is the person holding still, not a missing report.
 */
function pauseThreshold(intervalMedianMs: number) {
  return Math.max(50, intervalMedianMs * 4);
}

function reportIntervals(recording: Recording) {
  const all: number[] = [];

  for (let i = 1; i < recording.samples.length; i++) {
    const current = recording.samples[i] as Sample;

    if (current.startsStroke) continue;

    const delta = current.t - (recording.samples[i - 1] as Sample).t;

    if (delta > 0) all.push(delta);
  }

  const pause = pauseThreshold(median(all));
  const moving: number[] = [];

  for (const delta of all) {
    if (delta < pause) moving.push(delta);
  }

  return { moving, pause };
}

/**
 * A frame counts as moving when samples arrived shortly before or at it,
 * and again shortly after it.
 */
function movingFrames(frames: Frame[], pause: number): boolean[] {
  const moving: boolean[] = [];
  let lastArrival = -Infinity;

  for (const frame of frames) {
    if (frame.samples > 0) lastArrival = frame.t;

    moving.push(frame.t - lastArrival < pause);
  }

  let nextArrival = Infinity;

  for (let i = frames.length - 1; i >= 0; i--) {
    const frame = frames[i] as Frame;

    if (frame.samples > 0) {
      nextArrival = frame.t;
    } else if (nextArrival - frame.t >= pause) {
      moving[i] = false;
    }
  }

  return moving;
}

export function deviceName(pointerType: string) {
  if (pointerType === "touch") return "touch screen";
  if (pointerType === "pen") return "pen";

  return "mouse";
}

function round(value: number) {
  return Math.round(value);
}

function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

export function assess(recording: Recording): Assessment {
  const refresh = analyzeFrames(recording.frames.map((frame) => frame.t));
  const { moving: intervals, pause } = reportIntervals(recording);
  const sortedIntervals = sorted(intervals);
  const intervalMedianMs = percentile(sortedIntervals, 0.5);
  const intervalMean = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;

  const isMoving = movingFrames(recording.frames, pause);
  const perFrame: number[] = new Array<number>(PER_FRAME_BUCKETS).fill(0);
  const timeline: number[] = [];
  let stalledFrames = 0;

  for (let i = 0; i < recording.frames.length; i++) {
    const frame = recording.frames[i] as Frame;

    if (!isMoving[i] || frame.lifted) continue;

    const count = frame.samples;

    timeline.push(count);

    const bucket = Math.min(count, PER_FRAME_BUCKETS - 1);

    perFrame[bucket] = (perFrame[bucket] as number) + 1;

    if (count === 0) stalledFrames++;
  }

  let duplicates = 0;

  for (let i = 1; i < recording.samples.length; i++) {
    const previous = recording.samples[i - 1] as Sample;
    const current = recording.samples[i] as Sample;

    if (current.startsStroke) continue;

    if (current.t - previous.t < pause && current.x === previous.x && current.y === previous.y) {
      duplicates++;
    }
  }

  const movingCount = timeline.length;
  const movingSeconds = (movingCount * refresh.frameMs) / 1000;
  const reportHz = 1000 / intervalMedianMs;

  let movingEvents = 0;
  let movingSamples = 0;

  for (const count of timeline) {
    movingSamples += count;
  }

  /**
   * Events are not tied to frames in the recording,
   * so they get the same share of the moving time as the samples.
   */
  if (recording.samples.length > 0) {
    movingEvents = (recording.events * movingSamples) / recording.samples.length;
  }

  const assessment: Assessment = {
    verdict: "smooth",
    findings: [],
    refresh,
    reportHz,
    eventHz: movingSeconds > 0 ? movingEvents / movingSeconds : 0,
    intervalMedianMs,
    intervalP95Ms: percentile(sortedIntervals, 0.95),
    intervalVariation: standardDeviation(intervals) / intervalMean,
    duplicates,
    samples: recording.samples.length,
    movingFrames: movingCount,
    stalledFrames,
    expectedStallRate: Math.max(0, 1 - reportHz / refresh.hz),
    perFrame,
    timeline,
    pointerType: recording.pointerType,
    device: deviceName(recording.pointerType),
    coalesced: recording.coalesced,
  };

  judge(assessment);

  return assessment;
}

function judge(a: Assessment) {
  const findings = a.findings;

  if (a.movingFrames < MIN_MOVING_FRAMES || !Number.isFinite(a.reportHz)) {
    a.verdict = "too-short";
    findings.push("The pointer did not move enough to judge. Keep it moving for the whole test.");

    return;
  }

  const stallRate = a.stalledFrames / a.movingFrames;
  const duplicateRate = a.duplicates / a.samples;
  const refresh = round(a.refresh.nominal ?? a.refresh.hz);
  const report = round(a.reportHz);
  const unevenSteps =
    a.coalesced && a.reportHz > a.refresh.hz * 1.05 && a.reportHz < a.refresh.hz * 1.9;

  if (!a.coalesced) {
    findings.push(
      `This browser gave one position per event, so the real report rate of the ${a.device} is unknown. ` +
        `Chrome and Firefox give every position.`,
    );
  }

  const slowReports = a.reportHz < a.refresh.hz * 0.95;

  if (slowReports) {
    findings.push(
      `The ${a.device} reports about ${report} times per second, slower than the ${refresh} Hz screen. ` +
        `About ${percent(a.expectedStallRate)} of frames get no new position, so the cursor stops on those frames.`,
    );
  } else if (unevenSteps) {
    findings.push(
      `The ${a.device} reports about ${report} times per second, between one and two times the ${refresh} Hz screen. ` +
        `Some frames get one new position and some get two, so the steps of the cursor are uneven.`,
    );
  }

  const unexplained = stallRate - a.expectedStallRate;

  if (unexplained > 0.02) {
    findings.push(
      `${percent(unexplained)} of moving frames got no new position for another reason than the report rate. ` +
        `Something between the device and the browser holds positions back.`,
    );
  }

  if (a.intervalVariation > 0.35) {
    findings.push(
      `The time between reports is uneven: usually ${a.intervalMedianMs.toFixed(1)} ms, ` +
        `but 1 in 20 is ${a.intervalP95Ms.toFixed(1)} ms or longer.`,
    );
  }

  if (duplicateRate > 0.05) {
    findings.push(`${percent(duplicateRate)} of reports repeat the position before them.`);
  }

  if (a.refresh.longFrames > a.refresh.frames * 0.02) {
    findings.push(
      `The browser missed ${a.refresh.longFrames} of ${a.refresh.frames} screen refreshes. ` +
        `The page itself did not keep up, separate from the pointer.`,
    );
  }

  if (stallRate > 0.1) {
    a.verdict = "choppy";
  } else if (
    (slowReports && stallRate > 0.02) ||
    unexplained > 0.02 ||
    unevenSteps ||
    a.intervalVariation > 0.35 ||
    duplicateRate > 0.05
  ) {
    a.verdict = "uneven";
  }

  if (findings.length === 0) {
    findings.push(`Each frame got a new position, at an even pace.`);
  }
}
