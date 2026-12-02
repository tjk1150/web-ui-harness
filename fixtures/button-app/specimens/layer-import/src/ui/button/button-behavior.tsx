import type { KeyboardEvent, MouseEvent } from 'react';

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

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (disabled || event.repeat) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      event.currentTarget.click();
    } else if (event.key === ' ') {
      event.preventDefault();
      event.currentTarget.dataset.pressed = '';
    }
  };
  const handleKeyUp = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== ' ' || !('pressed' in event.currentTarget.dataset)) return;
    delete event.currentTarget.dataset.pressed;
    event.currentTarget.click();
  };
  const handleBlur = (event: { currentTarget: HTMLElement }) => {
    delete event.currentTarget.dataset.pressed;
  };

  return (
    <div
      {...(rest as object)}
      role="button"
      tabIndex={disabled && !focusableWhenDisabled ? -1 : 0}
      aria-disabled={disabled ? true : undefined}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={handleBlur}
    />
  );
}
