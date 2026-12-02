import type { MouseEvent } from 'react';

import type { BehaviorButtonProps } from './button.types.ts';

// Behavior layer (D-016): activation, the two disabled modes, and keys for a non-native element.
// It holds no lengths, colors, or fonts. button-behavior.static.js does the same for the static page.
export function BehaviorButton({
  nativeElement = true,
  type = 'button',
  disabled = false,
  focusableWhenDisabled = false,
  onClick,
  ...rest
}: BehaviorButtonProps) {
  const handleClick = (event: MouseEvent<HTMLElement>) => {
    if (disabled) {
      event.preventDefault();
      return;
    }
    onClick?.(event as MouseEvent<HTMLButtonElement>);
  };

  if (nativeElement) {
    return (
      <button
        {...rest}
        type={type}
        disabled={disabled && !focusableWhenDisabled}
        aria-disabled={disabled && focusableWhenDisabled ? true : undefined}
        onClick={handleClick}
      />
    );
  }

  return <div {...(rest as object)} onClick={handleClick} />;
}
