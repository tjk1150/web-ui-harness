import type { StateAction } from '../config/config.types.ts';

// These run inside the design page through a browser adapter, so they read nothing from this module (D-026).

// The selectors of the actions that match no element.
export function missingSelectors(actions: StateAction[]): string[] {
  const selectorOf = (action: StateAction) => ('click' in action ? action.click : 'addClass' in action ? action.addClass : action.setAttribute);
  return actions.map(selectorOf).filter((selector) => document.querySelector(selector) === null);
}

// Adds a class or sets an attribute on the first element the action's selector matches. Clicks go through the adapter.
export function applyStateAction(action: StateAction): null {
  if ('addClass' in action) document.querySelector(action.addClass)?.classList.add(action.class);
  if ('setAttribute' in action) document.querySelector(action.setAttribute)?.setAttribute(action.name, action.value);
  return null;
}

// Two animation frames, so styles and layout reflect the actions before anything is measured.
export function waitForFrames(): Promise<null> {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(null))));
}

// Stops every running animation and transition so the same design gives the same record whenever it is measured
// (D-045). One with an end is moved to its end; one that never ends is held at its start. Ones already finished or
// paused are left, so a second call counts only what started since. Returns how many of each.
export function settleAnimations(): { finished: number; held: number } {
  let finished = 0;
  let held = 0;
  for (const animation of document.getAnimations()) {
    if (animation.playState === 'finished' || animation.playState === 'paused') continue;
    const endTime = animation.effect?.getComputedTiming().endTime;
    try {
      if (endTime === Infinity) {
        animation.pause();
        animation.currentTime = 0;
        held += 1;
      } else {
        animation.finish();
        finished += 1;
      }
    } catch {
      // An animation that cannot be finished (playback rate 0) is held where it is.
      animation.pause();
      held += 1;
    }
  }
  return { finished, held };
}

// Elements with a CSS animation, and how many of them never end. Unlike the animations stopped, which leave out those
// that ended on their own before capture, this count is the same whenever the design is measured (D-045).
export function animatedElements(): { elements: number; endless: number } {
  let elements = 0;
  let endless = 0;
  for (const element of document.querySelectorAll('*')) {
    const style = getComputedStyle(element);
    if (style.animationName.split(',').every((name) => name.trim() === 'none')) continue;
    elements += 1;
    if (style.animationIterationCount.includes('infinite')) endless += 1;
  }
  return { elements, endless };
}
