import { module, test } from "qunit";

import { assess } from "#utils/assess.ts";
import { analyzeFrames } from "#utils/refresh-rate.ts";

import type { Frame, Recording, Sample } from "#utils/recorder.ts";

interface Simulation {
  refreshHz: number;
  reportHz: number;
  seconds: number;
  pointerType?: string;

  /**
   * Every `liftEvery` ms, the finger is off the screen for `liftMs`.
   */
  liftEvery?: number;
  liftMs?: number;

  /**
   * Every `holdEvery` ms, reports reach the browser only `holdMs` later,
   * all at once.
   */
  holdEvery?: number;
  holdMs?: number;
}

/**
 * A pointer that moves in a circle at a steady report rate.
 * Each report arrives at the first frame after it.
 */
function simulate(options: Simulation): Recording {
  const frameMs = 1000 / options.refreshHz;
  const reportMs = 1000 / options.reportHz;
  const totalMs = options.seconds * 1000;
  const samples: Sample[] = [];
  const frames: Frame[] = [];

  const isLifted = (t: number) =>
    options.liftEvery !== undefined &&
    options.liftMs !== undefined &&
    t % options.liftEvery < options.liftMs;

  let wasLifted = false;

  for (let t = 0; t < totalMs; t += reportMs) {
    if (isLifted(t)) {
      wasLifted = true;
      continue;
    }

    samples.push({
      t,
      x: 200 + 100 * Math.cos(t / 100),
      y: 200 + 100 * Math.sin(t / 100),
      startsStroke: wasLifted,
    });
    wasLifted = false;
  }

  const arrival = (sample: Sample) => {
    const { holdEvery, holdMs } = options;

    if (holdEvery === undefined || holdMs === undefined) return sample.t;

    const start = Math.floor(sample.t / holdEvery) * holdEvery;

    return sample.t < start + holdMs ? start + holdMs : sample.t;
  };

  let next = 0;

  for (let t = frameMs; t <= totalMs; t += frameMs) {
    let count = 0;

    while (next < samples.length && arrival(samples[next] as Sample) <= t) {
      count++;
      next++;
    }

    frames.push({ t, samples: count, lifted: isLifted(t) || isLifted(t - frameMs) });
  }

  return {
    samples,
    events: frames.length,
    frames,
    pointerType: options.pointerType ?? "mouse",
    coalesced: true,
  };
}

module("analyzeFrames", function () {
  test("finds the refresh rate, and skips missed frames", function (assert) {
    const times: number[] = [];

    for (let i = 0; i < 288; i++) {
      /**
       * Frame 100 is missing, as if the browser missed a refresh.
       */
      if (i !== 100) times.push((i * 1000) / 144);
    }

    const rate = analyzeFrames(times);

    assert.strictEqual(rate.nominal, 144);
    assert.strictEqual(Math.round(rate.hz * 10) / 10, 144);
    assert.strictEqual(rate.longFrames, 1);
  });

  test("gives no nominal rate far from a common rate", function (assert) {
    const times: number[] = [];

    for (let i = 0; i < 100; i++) {
      times.push((i * 1000) / 107);
    }

    assert.strictEqual(analyzeFrames(times).nominal, undefined);
  });
});

module("assess", function () {
  test("a fast mouse on a 60 Hz screen is smooth", function (assert) {
    const result = assess(simulate({ refreshHz: 60, reportHz: 1000, seconds: 3 }));

    assert.strictEqual(result.verdict, "smooth");
    assert.strictEqual(result.stalledFrames, 0);
    assert.strictEqual(Math.round(result.reportHz), 1000);
    assert.deepEqual(result.findings, ["Each frame got a new position, at an even pace."]);
  });

  test("a mouse that reports once per frame is smooth", function (assert) {
    const result = assess(simulate({ refreshHz: 60, reportHz: 60, seconds: 3 }));

    assert.strictEqual(result.verdict, "smooth");
    assert.strictEqual(result.stalledFrames, 0);
  });

  test("a 125 Hz mouse on a 144 Hz screen leaves frames without a position", function (assert) {
    const result = assess(simulate({ refreshHz: 144, reportHz: 125, seconds: 3 }));

    assert.strictEqual(result.verdict, "choppy");
    assert.true(result.stalledFrames > 0);
    assert.strictEqual(result.perFrame[0], result.stalledFrames);
    assert.true(
      (result.findings[0] as string).startsWith("The mouse reports about 125 times per second"),
      result.findings[0],
    );
  });

  test("a 200 Hz mouse on a 144 Hz screen moves in uneven steps", function (assert) {
    const result = assess(simulate({ refreshHz: 144, reportHz: 200, seconds: 3 }));

    assert.strictEqual(result.verdict, "uneven");
    assert.true(
      (result.findings[0] as string).includes("between one and two times the 144 Hz screen"),
      result.findings[0],
    );
  });

  test("reports that arrive late are found", function (assert) {
    const result = assess(
      simulate({ refreshHz: 60, reportHz: 1000, seconds: 3, holdEvery: 300, holdMs: 40 }),
    );

    assert.strictEqual(result.verdict, "choppy");
    assert.true(
      result.findings.some((finding) => finding.includes("holds positions back")),
      result.findings.join("\n"),
    );
  });

  test("too little movement gives no verdict", function (assert) {
    const result = assess(simulate({ refreshHz: 60, reportHz: 1000, seconds: 0.2 }));

    assert.strictEqual(result.verdict, "too-short");
  });

  test("a touch screen is named in the findings", function (assert) {
    const result = assess(
      simulate({ refreshHz: 120, reportHz: 60, seconds: 3, pointerType: "touch" }),
    );

    assert.strictEqual(result.device, "touch screen");
    assert.true(
      (result.findings[0] as string).startsWith(
        "The touch screen reports about 60 times per second",
      ),
      result.findings[0],
    );
  });

  test("frames while the finger is off the screen are not stalls", function (assert) {
    const result = assess(
      simulate({
        refreshHz: 60,
        reportHz: 240,
        seconds: 3,
        pointerType: "touch",
        liftEvery: 500,
        liftMs: 40,
      }),
    );

    assert.strictEqual(result.stalledFrames, 0);
    assert.strictEqual(result.verdict, "smooth");
  });

  test("a few stalls from a report rate close to the refresh rate are smooth", function (assert) {
    const result = assess(simulate({ refreshHz: 60, reportHz: 58, seconds: 3 }));

    assert.true(result.stalledFrames > 0, `${result.stalledFrames} stalled frames`);
    assert.strictEqual(result.verdict, "smooth");
    assert.deepEqual(result.findings, ["Each frame got a new position, at an even pace."]);
  });
});
