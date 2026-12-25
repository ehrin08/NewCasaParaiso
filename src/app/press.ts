// A message that appears when a field is left pushes down what is below it. If that
// happens between pressing and releasing, the press lands on nothing. So while a
// pointer is down, the message waits for the press to finish.

/** How long after release to wait for a click. A tap moves focus after the release. */
const CLICK_WAIT_MS = 500;

export function createPressGate(target: EventTarget) {
  let pressed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let waiting: (() => void)[] = [];

  function finish() {
    clearTimeout(timer);
    pressed = false;
    const due = waiting;
    waiting = [];
    for (const run of due) run();
  }
  /** Later, so that the click has done its work first. */
  function finishIn(ms: number) {
    clearTimeout(timer);
    timer = setTimeout(finish, ms);
  }

  const handlers: Record<string, (event: Event) => void> = {
    pointerdown(event) {
      // The main button, a finger or a pen.
      if ((event as PointerEvent).button !== 0) return;
      clearTimeout(timer);
      pressed = true;
    },
    pointerup() {
      if (pressed) finishIn(CLICK_WAIT_MS);
    },
    click() {
      if (pressed) finishIn(0);
    },
    pointercancel() {
      if (pressed) finishIn(0);
    },
    // The release was missed, for example outside the window.
    pointermove(event) {
      if (pressed && (event as PointerEvent).buttons === 0) finishIn(CLICK_WAIT_MS);
    },
    keydown() {
      if (pressed) finish();
    },
    blur(event) {
      // The window itself, not a field.
      if (pressed && event.target === target) finish();
    },
  };
  // Capture, so that nothing on the page can hide an event from this.
  for (const [type, handler] of Object.entries(handlers)) {
    target.addEventListener(type, handler, { capture: true });
  }

  return {
    /** Runs now, or when the press in progress has finished. */
    afterPress(run: () => void) {
      if (pressed) waiting.push(run);
      else run();
    },
    /** Forgets what is waiting. */
    drop() {
      waiting = [];
    },
    dispose() {
      clearTimeout(timer);
      waiting = [];
      pressed = false;
      for (const [type, handler] of Object.entries(handlers)) {
        target.removeEventListener(type, handler, { capture: true });
      }
    },
  };
}
