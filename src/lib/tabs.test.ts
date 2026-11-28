// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { bindTabs, getTabForKey } from './tabs';

describe('getTabForKey', () => {
  it.each([
    ['ArrowRight', 0, 1],
    ['ArrowRight', 2, 0],
    ['ArrowLeft', 1, 0],
    ['ArrowLeft', 0, 2],
    ['Home', 2, 0],
    ['End', 0, 2],
  ])('moves with %s from %i to %i', (key, current, expected) => {
    expect(getTabForKey(key, current, 3)).toBe(expected);
  });

  it.each(['Enter', ' ', 'Tab', 'ArrowDown'])('leaves %j alone', (key) => {
    expect(getTabForKey(key, 0, 3)).toBeNull();
  });
});

describe('bindTabs', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div id="tabs">
        <div role="tablist">
          <button role="tab" id="t0" aria-controls="p0" aria-selected="true">Java</button>
          <button role="tab" id="t1" aria-controls="p1" aria-selected="false" tabindex="-1">Go</button>
          <button role="tab" id="t2" aria-controls="p2" aria-selected="false" tabindex="-1">PHP</button>
        </div>
        <div role="tabpanel" id="p0"></div>
        <div role="tabpanel" id="p1" hidden></div>
        <div role="tabpanel" id="p2" hidden></div>
      </div>`;
    bindTabs(document.querySelector('#tabs')!);
  });

  const tab = (index: number) => document.querySelector<HTMLButtonElement>(`#t${index}`)!;
  const state = () =>
    [0, 1, 2].map((index) => ({
      selected: tab(index).getAttribute('aria-selected'),
      tabbable: tab(index).tabIndex === 0,
      shown: !document.querySelector<HTMLElement>(`#p${index}`)!.hidden,
    }));
  const only = (index: number) =>
    [0, 1, 2].map((item) => ({
      selected: String(item === index),
      tabbable: item === index,
      shown: item === index,
    }));
  const press = (index: number, key: string) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    tab(index).dispatchEvent(event);

    return event;
  };

  it('selects a tab on click', () => {
    tab(2).click();

    expect(state()).toEqual(only(2));
  });

  it('selects and focuses with the arrow keys', () => {
    const event = press(0, 'ArrowRight');

    expect(state()).toEqual(only(1));
    expect(document.activeElement).toBe(tab(1));
    expect(event.defaultPrevented).toBe(true);
  });

  it('wraps around and jumps to the ends', () => {
    press(0, 'ArrowLeft');
    expect(state()).toEqual(only(2));

    press(2, 'Home');
    expect(state()).toEqual(only(0));
  });

  it('does not take over other keys', () => {
    expect(press(0, 'Tab').defaultPrevented).toBe(false);
    expect(state()).toEqual(only(0));
  });
});
