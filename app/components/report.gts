import { htmlSafe } from "@ember/template";

import { fixed, percentOf, whole } from "#utils/format.ts";

import type { TOC } from "@ember/component/template-only";
import type { Assessment, Verdict } from "#utils/assess.ts";

const VERDICTS: Record<Verdict, string> = {
  smooth: "Smooth",
  uneven: "Uneven",
  choppy: "Choppy",
  "too-short": "Not enough movement",
};

const verdictLabel = (verdict: Verdict) => VERDICTS[verdict];

const bucketLabel = (index: number, buckets: number[]) => {
  if (index === buckets.length - 1) return `${index}+`;

  return String(index);
};

const barWidth = (count: number, buckets: number[]) => {
  const max = Math.max.apply(null, buckets);

  return htmlSafe(`inline-size: ${max === 0 ? 0 : (count / max) * 100}%`);
};

const TIMELINE_HEIGHT = 4;

const barHeight = (count: number) =>
  count === 0 ? TIMELINE_HEIGHT : Math.min(count, TIMELINE_HEIGHT);
const barY = (count: number) => TIMELINE_HEIGHT - barHeight(count);
const viewBox = (timeline: number[]) => `0 0 ${timeline.length} ${TIMELINE_HEIGHT}`;
const isStall = (count: number) => count === 0;
const reportsPerFrame = (a: Assessment) => a.reportHz / a.refresh.hz;

export const Report: TOC<{ Args: { assessment: Assessment } }> = <template>
  <section class="report" aria-labelledby="report-heading" data-test-report>
    <h2 id="report-heading">
      Result:
      <span class="report__verdict" data-verdict={{@assessment.verdict}} data-test-verdict>
        {{verdictLabel @assessment.verdict}}
      </span>
    </h2>

    <ul class="report__findings" data-test-findings>
      {{#each @assessment.findings as |finding|}}
        <li>{{finding}}</li>
      {{/each}}
    </ul>

    <dl class="report__stats">
      <div>
        <dt>Screen refresh rate</dt>
        <dd data-test-stat="refresh">{{fixed @assessment.refresh.hz 1}} Hz</dd>
      </div>
      <div>
        <dt>Position reports from the {{@assessment.pointerType}}</dt>
        <dd data-test-stat="report-rate">{{whole @assessment.reportHz}} per second</dd>
      </div>
      <div>
        <dt><code>pointermove</code> events</dt>
        <dd data-test-stat="event-rate">{{whole @assessment.eventHz}} per second</dd>
      </div>
      <div>
        <dt>Time between reports</dt>
        <dd data-test-stat="interval">
          {{fixed @assessment.intervalMedianMs 2}}
          ms usually,
          {{fixed @assessment.intervalP95Ms 2}}
          ms at the 95th percentile
        </dd>
      </div>
      <div>
        <dt>Reports per frame</dt>
        <dd data-test-stat="per-frame">{{fixed (reportsPerFrame @assessment) 1}}</dd>
      </div>
      <div>
        <dt>Frames without a new position</dt>
        <dd data-test-stat="stalls">
          {{@assessment.stalledFrames}}
          of
          {{@assessment.movingFrames}}
          ({{percentOf @assessment.stalledFrames @assessment.movingFrames}})
        </dd>
      </div>
      <div>
        <dt>Repeated positions</dt>
        <dd data-test-stat="duplicates">
          {{@assessment.duplicates}}
          of
          {{@assessment.samples}}
          ({{percentOf @assessment.duplicates @assessment.samples}})
        </dd>
      </div>
    </dl>

    <h3>New positions per frame</h3>
    <table class="report__histogram" data-test-histogram>
      <caption class="visually-hidden">Count of frames by how many new positions each frame got</caption>
      <thead>
        <tr>
          <th scope="col">Positions</th>
          <th scope="col">Frames</th>
          <th scope="col"><span class="visually-hidden">Share</span></th>
        </tr>
      </thead>
      <tbody>
        {{#each @assessment.perFrame as |count index|}}
          <tr data-stall={{isStall index}}>
            <th scope="row">{{bucketLabel index @assessment.perFrame}}</th>
            <td>{{count}}</td>
            <td class="report__bar-cell">
              <div class="report__bar" style={{barWidth count @assessment.perFrame}}></div>
            </td>
          </tr>
        {{/each}}
      </tbody>
    </table>

    <h3>Each frame, in order</h3>
    <p class="report__hint">
      Bar height is the count of new positions. Red frames got none, so the cursor stood still on
      them.
    </p>
    <svg
      class="report__timeline"
      viewBox={{viewBox @assessment.timeline}}
      preserveAspectRatio="none"
      role="img"
      aria-label="New positions per frame over the test"
      data-test-timeline
    >
      {{#each @assessment.timeline as |count index|}}
        <rect
          x={{index}}
          y={{barY count}}
          width="1"
          height={{barHeight count}}
          class={{if (isStall count) "report__stall" "report__frame"}}
        />
      {{/each}}
    </svg>
  </section>
</template>;
