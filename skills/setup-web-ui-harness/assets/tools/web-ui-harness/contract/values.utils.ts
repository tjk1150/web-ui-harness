import type { Baseline, ButtonValues } from '../baseline/baseline.types.ts';
import { BUTTON_NUMBER_FIELDS, ROLE_NUMBER_FIELDS } from '../baseline/baseline.constants.ts';
import type { ValueMap } from './contract.types.ts';

export function buttonKey(button: Pick<ButtonValues, 'size' | 'variant'>): string {
  return `${button.size}/${button.variant}`;
}

// Every number in the baseline under the name a reason's relation uses for it.
export function buildValueMap(baseline: Pick<Baseline, 'roles' | 'buttons'>): ValueMap {
  const entries: [string, number][] = [];
  for (const role of baseline.roles) {
    for (const field of ROLE_NUMBER_FIELDS) entries.push([`role:${role.name}.${field}`, role[field]]);
  }
  for (const button of baseline.buttons) {
    for (const field of BUTTON_NUMBER_FIELDS) entries.push([`button:${buttonKey(button)}.${field}`, button[field]]);
  }
  return Object.fromEntries(entries);
}

// The "what" of an exception names one value, such as "button:md/primary.paddingInline".
export function exceptionValues(baseline: Pick<Baseline, 'exceptions'>): ReadonlySet<string> {
  return new Set(baseline.exceptions.map((exception) => exception.what));
}

export function exceptionKey(button: Pick<ButtonValues, 'size' | 'variant'>, field: string): string {
  return `button:${buttonKey(button)}.${field}`;
}

export function formatNumber(value: number, digits: number): string {
  return String(Number(value.toFixed(digits)));
}
