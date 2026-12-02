import { OVERRIDE_STYLE_KEYS, SIZE_UTILITY_PATTERN, TEXT_SIZE_UTILITY_PATTERN } from './size-override.constants.ts';

const KEBAB_CASE_PART = /-([a-z])/g;

// "padding-left" to "paddingLeft", so both spellings of a style key match one list.
export function toCamelCase(key: string): string {
  return key.replace(KEBAB_CASE_PART, (_, letter: string) => letter.toUpperCase());
}

export function isOverrideStyleKey(key: string): boolean {
  return OVERRIDE_STYLE_KEYS.includes(toCamelCase(key));
}

// The class names in a class string that override a button's height, padding, radius, or font size.
export function findOverrideClasses(text: string): string[] {
  return text
    .split(/\s+/)
    .filter((name) => name !== '')
    .filter((name) => SIZE_UTILITY_PATTERN.test(name) || TEXT_SIZE_UTILITY_PATTERN.test(name));
}
