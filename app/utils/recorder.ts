import { tracked } from "@glimmer/tracking";

export interface Sample {
  /**
   * When the OS reported this position, in `performance.now()` time.
   */
  t: number;
  x: number;
  y: number;

  /**
   * The first sample after a finger or pen touched down.
   * The time since the sample before it is not a report interval.
   */
  startsStroke: boolean;
}

export interface Frame {
  /**
   * The `requestAnimationFrame` timestamp.
   */
  t: number;

  /**
   * How many samples arrived since the previous frame.
   */
  samples: number;

  /**
   * A finger or pen was off the screen during this frame,
   * or touched down and did not move yet.
   * No positions are expected then.
   */
  lifted: boolean;
}

export interface Recording {
  /**
   * Every position that the OS reported, also the positions
   * that the browser merged into one `pointermove` event.
   */
  samples: Sample[];

  /**
   * How many `pointermove` events the browser dispatched.
   */
  events: number;

  frames: Frame[];
  pointerType: string;

  /**
   * Whether the browser gave the positions inside each event.
   */
  coalesced: boolean;
}

/**
 * Records pointer positions and animation frames over the whole window.
 * Mouse moves count without a button, touch and pen moves count while dragging.
 *
 * The time starts at the first movement, so the time to get ready does not count.
 *
 * Escape cancels.
 */
export class Recorder {
  readonly durationMs: number;

  @tracked elapsedMs = 0;
  @tracked started = false;

  #cancel: (() => void) | undefined;

  constructor(durationMs: number) {
    this.durationMs = durationMs;
  }

  get progress() {
    return Math.min(1, this.elapsedMs / this.durationMs);
  }

  cancel = () => {
    this.#cancel?.();
  };

  /**
   * Resolves with `undefined` when the recording is cancelled.
   */
  record(canvas: HTMLCanvasElement): Promise<Recording | undefined> {
    const samples: Sample[] = [];
    const frames: Frame[] = [];
    let events = 0;
    let pointerType = "mouse";
    let coalescedSeen = false;
    let firstMove: number | undefined;
    let counted = 0;
    let drawn = 0;
    let done = false;
    let down = true;
    let liftedSinceFrame = false;
    let newStroke = false;

    const draw = trail(canvas, canvas.getBoundingClientRect());

    const onMove = (event: PointerEvent) => {
      events++;
      pointerType = event.pointerType || pointerType;

      /**
       * Synthetic events and some browsers give no coalesced events.
       * Then the event itself is the only sample.
       */
      const coalesced = event.getCoalescedEvents?.() ?? [];
      const list = coalesced.length > 0 ? coalesced : [event];

      if (coalesced.length > 0) coalescedSeen = true;

      for (const item of list) {
        samples.push({
          t: item.timeStamp,
          x: item.clientX,
          y: item.clientY,
          startsStroke: newStroke,
        });
        newStroke = false;
      }

      if (firstMove === undefined) {
        firstMove = (list[0] as PointerEvent).timeStamp;
        this.started = true;
      }
    };

    /**
     * A mouse moves without a button, so only touch and pen lift.
     */
    const onDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse") return;

      down = true;
      newStroke = true;
    };

    const onUp = (event: PointerEvent) => {
      if (event.pointerType === "mouse") return;

      down = false;
      liftedSinceFrame = true;
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") this.cancel();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKey);

    /**
     * Stops touch drags from scrolling the page, see `html[data-recording]` in the styles.
     */
    document.documentElement.setAttribute("data-recording", "");

    this.elapsedMs = 0;
    this.started = false;

    return new Promise((resolve) => {
      const finish = (result: Recording | undefined) => {
        done = true;
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerdown", onDown);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        window.removeEventListener("keydown", onKey);
        document.documentElement.removeAttribute("data-recording");
        this.#cancel = undefined;
        resolve(result);
      };

      this.#cancel = () => finish(undefined);

      const tick = (time: number) => {
        if (done) return;

        if (firstMove !== undefined) {
          frames.push({
            t: time,
            samples: samples.length - counted,
            lifted: !down || liftedSinceFrame || newStroke,
          });
          liftedSinceFrame = false;
          counted = samples.length;
          drawn = draw(samples, drawn);
          this.elapsedMs = time - firstMove;

          if (this.elapsedMs >= this.durationMs) {
            finish({ samples, events, frames, pointerType, coalesced: coalescedSeen });

            return;
          }
        }

        requestAnimationFrame(tick);
      };

      requestAnimationFrame(tick);
    });
  }
}

/**
 * Draws a scaled copy of the trail into the preview canvas,
 * so that the trail stays in view after the full window overlay hides.
 */
export function copyTrail(from: HTMLCanvasElement, to: HTMLCanvasElement) {
  const rect = to.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;

  to.width = Math.round(rect.width * scale);
  to.height = Math.round(rect.height * scale);

  const context = to.getContext("2d");

  if (!context || from.width === 0 || from.height === 0) return;

  const fit = Math.min(to.width / from.width, to.height / from.height);
  const width = from.width * fit;
  const height = from.height * fit;

  context.drawImage(from, (to.width - width) / 2, (to.height - height) / 2, width, height);
}

/**
 * Draws a line through the samples, with a dot at each sample.
 * Wide gaps between dots show where positions are missing.
 */
function trail(canvas: HTMLCanvasElement, rect: DOMRect) {
  const scale = window.devicePixelRatio || 1;

  canvas.width = Math.round(rect.width * scale);
  canvas.height = Math.round(rect.height * scale);

  const context = canvas.getContext("2d");

  if (!context) return () => 0;

  context.scale(scale, scale);
  context.clearRect(0, 0, rect.width, rect.height);

  const color = getComputedStyle(canvas).color;

  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = 1;

  return (samples: Sample[], from: number) => {
    for (let i = Math.max(1, from); i < samples.length; i++) {
      const previous = samples[i - 1] as Sample;
      const current = samples[i] as Sample;

      context.globalAlpha = 0.35;
      context.beginPath();
      context.moveTo(previous.x, previous.y);
      context.lineTo(current.x, current.y);
      context.stroke();

      context.globalAlpha = 1;
      context.fillRect(current.x - 1.5, current.y - 1.5, 3, 3);
    }

    return samples.length;
  };
}
