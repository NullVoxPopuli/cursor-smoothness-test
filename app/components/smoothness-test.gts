import Component from "@glimmer/component";
import { tracked } from "@glimmer/tracking";
import { on } from "@ember/modifier";

import { Button } from "nvp.ui";
import { getPromiseState } from "reactiveweb/get-promise-state";

import { Report } from "#components/report.gts";
import { assess } from "#utils/assess.ts";
import { fixed } from "#utils/format.ts";
import { Recorder } from "#utils/recorder.ts";

import type { Assessment } from "#utils/assess.ts";

export const TEST_SECONDS = 5;

const seconds = (ms: number) => fixed(ms / 1000, 1);
const percent = (fraction: number) => Math.round(fraction * 100);

export class SmoothnessTest extends Component {
  recorder = new Recorder(TEST_SECONDS * 1000);

  @tracked request: Promise<Assessment | undefined> | undefined;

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
    const canvas = surface.querySelector("canvas");

    if (!canvas) return;

    this.request = this.recorder
      .record(surface, canvas)
      .then((recording) => recording && assess(recording));
  };

  <template>
    <section class="test" aria-labelledby="test-heading">
      <h2 id="test-heading">Cursor smoothness</h2>
      <p>
        Click the box, then move the mouse fast in all directions for
        {{TEST_SECONDS}}
        seconds. Each dot is one position that the OS gave the browser.
      </p>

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
              Move the mouse to start.
            {{/if}}
          {{else if this.assessment}}
            Click to test again.
          {{else}}
            Click here to start.
          {{/if}}
        </span>
      </button>

      {{#if this.isRecording}}
        <div class="test__controls">
          <progress
            max="100"
            value={{percent this.recorder.progress}}
            aria-label="Test progress"
          ></progress>
          <Button @onClick={{this.recorder.cancel}} data-test-cancel>Cancel</Button>
        </div>
      {{/if}}
    </section>

    {{#if this.assessment}}
      <Report @assessment={{this.assessment}} />
    {{/if}}
  </template>
}
