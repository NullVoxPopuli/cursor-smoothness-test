import Component from "@glimmer/component";
import { tracked } from "@glimmer/tracking";
import { on } from "@ember/modifier";

import { Button } from "nvp.ui";
import { getPromiseState } from "reactiveweb/get-promise-state";

import { Report } from "#components/report.gts";
import { assess } from "#utils/assess.ts";
import { fixed } from "#utils/format.ts";
import { copyTrail, Recorder } from "#utils/recorder.ts";

import type { Assessment } from "#utils/assess.ts";

export const TEST_SECONDS = 5;

const seconds = (ms: number) => fixed(ms / 1000, 1);
const percent = (fraction: number) => Math.round(fraction * 100);

type Input = "mouse" | "touch" | "pen";

const WORDS: Record<Input, { start: string; begin: string; again: string }> = {
  mouse: {
    start: `Click here, then move the mouse all over the window for ${TEST_SECONDS} seconds.`,
    begin: "Move the mouse to start.",
    again: "Click to test again. Each dot is one position from the OS.",
  },
  touch: {
    start: `Tap here, then drag a finger all over the screen for ${TEST_SECONDS} seconds.`,
    begin: "Drag a finger to start.",
    again: "Tap to test again. Each dot is one position from the OS.",
  },
  pen: {
    start: `Tap here, then drag the pen all over the screen for ${TEST_SECONDS} seconds.`,
    begin: "Drag the pen to start.",
    again: "Tap to test again. Each dot is one position from the OS.",
  },
};

/**
 * Before the first tap or click, the primary pointer of the device is the best guess.
 */
function primaryInput(): Input {
  return window.matchMedia("(pointer: coarse)").matches ? "touch" : "mouse";
}

function inputOf(event: MouseEvent): Input {
  const type = "pointerType" in event ? (event as PointerEvent).pointerType : "";

  if (type === "touch" || type === "pen") return type;
  if (type === "mouse") return "mouse";

  return primaryInput();
}

export class SmoothnessTest extends Component {
  recorder = new Recorder(TEST_SECONDS * 1000);

  @tracked request: Promise<Assessment | undefined> | undefined;
  @tracked input: Input = primaryInput();

  get words() {
    return WORDS[this.input];
  }

  get state() {
    return this.request ? getPromiseState(this.request) : undefined;
  }

  get isRecording() {
    return this.state?.isLoading ?? false;
  }

  get assessment() {
    return this.state?.resolved;
  }

  start = (event: MouseEvent) => {
    if (this.isRecording) return;

    const surface = event.currentTarget as HTMLElement;
    const preview = surface.querySelector("canvas");
    const overlay = surface.parentElement?.querySelector<HTMLCanvasElement>(".test__overlay");

    if (!preview || !overlay) return;

    this.input = inputOf(event);
    this.request = this.recorder.record(overlay).then((recording) => {
      if (!recording) return undefined;

      copyTrail(overlay, preview);

      return assess(recording);
    });
  };

  <template>
    <section class="test" aria-label="Smoothness test">
      <button
        type="button"
        class="test__surface"
        data-recording={{this.isRecording}}
        data-test-surface
        {{on "click" this.start}}
      >
        <canvas class="test__trail" aria-hidden="true"></canvas>
        <span class="test__status" aria-live="polite" data-test-status>
          {{#if this.isRecording}}
            {{#if this.recorder.started}}
              Keep moving…
              {{seconds this.recorder.elapsedMs}}
              s
            {{else}}
              {{this.words.begin}}
            {{/if}}
          {{else if this.assessment}}
            {{this.words.again}}
          {{else}}
            {{this.words.start}}
          {{/if}}
        </span>
      </button>

      {{! The overlay lets pointer events through, so the page under it stays usable. }}
      <canvas
        class="test__overlay"
        data-recording={{this.isRecording}}
        aria-hidden="true"
        data-test-overlay
      ></canvas>

      {{#if this.isRecording}}
        <div class="test__controls">
          <progress
            max="100"
            value={{percent this.recorder.progress}}
            aria-label="Test progress"
          ></progress>
          <Button @onClick={{this.recorder.cancel}} @tooltip="Escape" data-test-cancel>
            Cancel
          </Button>
        </div>
      {{/if}}
    </section>

    {{#if this.assessment}}
      <Report @assessment={{this.assessment}} />
    {{/if}}
  </template>
}
