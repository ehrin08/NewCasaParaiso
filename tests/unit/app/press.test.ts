// A message that would move the page waits for the pointer press to finish.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createPressGate } from '../../../src/app/press.ts';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup() {
  const win = new EventTarget();
  const gate = createPressGate(win);
  const fire = (type: string, extra: object = { button: 0 }) =>
    win.dispatchEvent(Object.assign(new Event(type), extra));
  const run = vi.fn();
  return { gate, fire, run };
}

describe('createPressGate', () => {
  test('runs at once when nothing is pressed, as for keyboard blur', () => {
    const { gate, run } = setup();
    gate.afterPress(run);
    expect(run).toHaveBeenCalledOnce();
  });

  test('a mouse press: waits until after the click', () => {
    const { gate, fire, run } = setup();
    fire('pointerdown');
    gate.afterPress(run);
    fire('pointerup');
    fire('click');
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(0);
    expect(run).toHaveBeenCalledOnce();
  });

  test('a touch tap, where focus moves after the finger lifts', () => {
    const { gate, fire, run } = setup();
    fire('pointerdown');
    fire('pointerup');
    vi.advanceTimersByTime(50);
    gate.afterPress(run);
    expect(run).not.toHaveBeenCalled();
    fire('click');
    vi.advanceTimersByTime(0);
    expect(run).toHaveBeenCalledOnce();
  });

  test.each([
    ['released with no click', ['pointerup']],
    ['cancelled', ['pointercancel']],
    ['released where no event reached us', ['pointermove']],
    ['taken by another window', ['blur']],
    ['followed by a key', ['keydown']],
  ])('a press %s does not leave the message waiting', (_name, events) => {
    const { gate, fire, run } = setup();
    fire('pointerdown');
    gate.afterPress(run);
    for (const event of events) fire(event, { button: 0, buttons: 0 });
    vi.advanceTimersByTime(1000);
    expect(run).toHaveBeenCalledOnce();
  });

  test('dragging with the button held keeps waiting', () => {
    const { gate, fire, run } = setup();
    fire('pointerdown');
    gate.afterPress(run);
    fire('pointermove', { buttons: 1 });
    vi.advanceTimersByTime(5000);
    expect(run).not.toHaveBeenCalled();
  });

  test('another button, such as a right click, is not a press', () => {
    const { gate, fire, run } = setup();
    fire('pointerdown', { button: 2 });
    gate.afterPress(run);
    expect(run).toHaveBeenCalledOnce();
  });

  test('what is waiting can be dropped', () => {
    const { gate, fire, run } = setup();
    fire('pointerdown');
    gate.afterPress(run);
    gate.drop();
    fire('click');
    vi.advanceTimersByTime(1000);
    expect(run).not.toHaveBeenCalled();
  });

  test('after dispose it listens no longer', () => {
    const { gate, fire, run } = setup();
    gate.dispose();
    fire('pointerdown');
    gate.afterPress(run);
    expect(run).toHaveBeenCalledOnce();
  });
});
