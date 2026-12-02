import Component from "@glimmer/component";
import { tracked } from "@glimmer/tracking";

import { Button } from "nvp.ui";
import { getPromiseState } from "reactiveweb/get-promise-state";

import { fixed, whole } from "#utils/format.ts";
import { measureRefreshRate } from "#utils/refresh-rate.ts";

export class RefreshRate extends Component {
  @tracked request = measureRefreshRate();

  get state() {
    return getPromiseState(this.request);
  }

  measure = () => {
    this.request = measureRefreshRate();
  };

  <template>
    <section class="refresh" aria-label="Screen refresh rate">
      <p aria-live="polite">
        Screen:
        {{#if this.state.isLoading}}
          <strong>measuring…</strong>
        {{else if this.state.resolved}}
          {{#let this.state.resolved as |rate|}}
            <strong data-test-refresh-rate>
              {{whole (if rate.nominal rate.nominal rate.hz)}}
              Hz
            </strong>
            <span class="refresh__detail">
              ({{fixed rate.hz 2}}
              Hz, frames
              {{fixed rate.frameMs 2}}
              ±
              {{fixed rate.jitterMs 2}}
              ms)
            </span>
          {{/let}}
        {{/if}}
      </p>

      <Button @onClick={{this.measure}} data-test-measure>Measure again</Button>
    </section>
  </template>
}
