import { click, find, settled, triggerKeyEvent, visit, waitFor } from "@ember/test-helpers";
import { module, test } from "qunit";
import { setupApplicationTest } from "ember-qunit";

import { TEST_SECONDS } from "#components/smoothness-test.gts";

/**
 * Template text spans lines, so the white space is collapsed first.
 */
function textOf(selector: string) {
  return (find(selector)?.textContent ?? "").replace(/\s+/gu, " ").trim();
}

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

module("Application | smoothness test", function (hooks) {
  setupApplicationTest(hooks);

  test("measures the refresh rate", async function (assert) {
    await visit("/");

    assert.true(
      /^\d+ Hz$/u.test(textOf("[data-test-refresh-rate]")),
      textOf("[data-test-refresh-rate]"),
    );
  });

  test("records pointer movement outside the box and shows a result", async function (assert) {
    await visit("/");

    const surface = find("[data-test-surface]") as HTMLElement;

    /**
     * The recording stays pending until the time is up,
     * so the click cannot wait for it to settle.
     */
    void click(surface);
    await waitFor("[data-test-cancel]");

    assert.dom("[data-test-status]").hasText("Move the mouse to start.");
    assert.dom(document.documentElement).hasAttribute("data-recording");

    const start = performance.now();

    while (performance.now() - start < TEST_SECONDS * 1000 + 200) {
      const t = performance.now() / 100;

      /**
       * The body is outside the box, so this checks that the whole window records.
       */
      document.body.dispatchEvent(
        new PointerEvent("pointermove", {
          clientX: 150 + 100 * Math.cos(t),
          clientY: 150 + 100 * Math.sin(t),
          pointerType: "mouse",
          bubbles: true,
        }),
      );

      await nextFrame();
    }

    await settled();

    assert.dom("[data-test-report]").exists();
    assert.dom(document.documentElement).doesNotHaveAttribute("data-recording");
    assert
      .dom("[data-test-status]")
      .hasText("Click to test again. Each dot is one position from the OS.");

    /**
     * Synthetic events have no coalesced positions,
     * so the report says the real report rate is unknown.
     */
    assert.dom("[data-test-findings]").includesText("the real report rate of the mouse is unknown");
    assert.true(
      /^0 of \d+ \(0\.0%\)$/u.test(textOf("[data-test-stat='stalls']")),
      textOf("[data-test-stat='stalls']"),
    );
  });

  test("a cancelled recording shows no result", async function (assert) {
    await visit("/");

    void click("[data-test-surface]");
    await waitFor("[data-test-cancel]");
    await click("[data-test-cancel]");

    assert.dom("[data-test-report]").doesNotExist();
    assert
      .dom("[data-test-status]")
      .hasText("Click here, then move the mouse all over the window for 5 seconds.");
  });

  test("Escape cancels a recording", async function (assert) {
    await visit("/");

    void click("[data-test-surface]");
    await waitFor("[data-test-cancel]");
    await triggerKeyEvent(document.body, "keydown", "Escape");

    assert.dom("[data-test-cancel]").doesNotExist();
    assert.dom("[data-test-report]").doesNotExist();
    assert
      .dom("[data-test-status]")
      .hasText("Click here, then move the mouse all over the window for 5 seconds.");
  });
});
