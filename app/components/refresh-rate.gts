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
    <section class="card" aria-labelledby="refresh-rate-heading">
      <h2 id="refresh-rate-heading">Screen refresh rate</h2>

      <div aria-live="polite">
        {{#if this.state.isLoading}}
          <p class="card__value">Measuring…</p>
        {{else if this.state.resolved}}
          {{#let this.state.resolved as |rate|}}
            <p class="card__value" data-test-refresh-rate>
              {{whole (if rate.nominal rate.nominal rate.hz)}}
              Hz
            </p>
            <p class="card__detail">
              Measured
              {{fixed rate.hz 2}}
              Hz over
              {{rate.frames}}
              frames. Each frame took
              {{fixed rate.frameMs 2}}
              ms, give or take
              {{fixed rate.jitterMs 2}}
              ms.
            </p>
          {{/let}}
        {{/if}}
      </div>

      <Button @onClick={{this.measure}} data-test-measure>Measure again</Button>
    </section>
  </template>
}
