import type { ButtonSize } from './button.types.ts';

// The text role of each size; the role names come from the approved baseline.
export const BUTTON_ROLE_BY_SIZE: Record<ButtonSize, string> = {
  md: 'label',
  lg: 'label-lg',
};
