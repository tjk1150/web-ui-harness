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
