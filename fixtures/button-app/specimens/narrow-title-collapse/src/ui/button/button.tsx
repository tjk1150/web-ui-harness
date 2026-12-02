import './button-appearance.css';
import { BehaviorButton } from './button-behavior.tsx';
import { BUTTON_ROLE_BY_SIZE } from './button.constants.ts';
import type { ButtonProps } from './button.types.ts';

// Product layer (D-016): joins behavior and appearance and shows the three marks of D-025 in the rendered element.
export function Button({ size, variant, ...rest }: ButtonProps) {
  return (
    <BehaviorButton
      {...rest}
      className="uih-button"
      data-uih-part="button"
      data-uih-size={size}
      data-uih-variant={variant}
      data-uih-role={BUTTON_ROLE_BY_SIZE[size]}
    />
  );
}
