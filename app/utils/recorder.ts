import { tracked } from "@glimmer/tracking";

export interface Sample {
  /**
   * When the OS reported this position, in `performance.now()` time.
   */
  t: number;
  x: number;
  y: number;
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
 * Records pointer positions and animation frames on a surface.
 *
 * The time starts at the first movement, so the time to get ready does not count.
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
  record(surface: HTMLElement, canvas: HTMLCanvasElement): Promise<Recording | undefined> {
    const samples: Sample[] = [];
    const frames: Frame[] = [];
    let events = 0;
    let pointerType = "mouse";
    let coalescedSeen = false;
    let firstMove: number | undefined;
    let counted = 0;
    let drawn = 0;
    let done = false;

    const rect = surface.getBoundingClientRect();
    const draw = trail(canvas, rect);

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
          x: item.clientX - rect.left,
          y: item.clientY - rect.top,
        });
      }

      if (firstMove === undefined) {
        firstMove = (list[0] as PointerEvent).timeStamp;
        this.started = true;
      }
    };

    surface.addEventListener("pointermove", onMove);

    this.elapsedMs = 0;
    this.started = false;

    return new Promise((resolve) => {
      const finish = (result: Recording | undefined) => {
        done = true;
        surface.removeEventListener("pointermove", onMove);
        this.#cancel = undefined;
        resolve(result);
      };

      this.#cancel = () => finish(undefined);

      const tick = (time: number) => {
        if (done) return;

        if (firstMove !== undefined) {
          frames.push({ t: time, samples: samples.length - counted });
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
