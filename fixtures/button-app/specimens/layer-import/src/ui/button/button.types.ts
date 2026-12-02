export type ButtonSize = 'md' | 'lg';
export type ButtonVariant = 'primary' | 'secondary';

// The props a button passes through to its element. Typed by hand so this file needs no React types in the harness repository.
export interface BehaviorButtonProps {
  id?: string;
  type?: 'button' | 'submit' | 'reset';
  className?: string;
  style?: Record<string, string | number>;
  disabled?: boolean;
  children?: unknown;
  onClick?: (event: unknown) => void;
  // false renders a non-native element that gets the button role, tab stop, and keys itself.
  nativeElement?: boolean;
  // true keeps a disabled button in the tab order (aria-disabled) instead of the native disabled attribute.
  focusableWhenDisabled?: boolean;
}

export interface ButtonProps extends Omit<BehaviorButtonProps, 'className'> {
  size: ButtonSize;
  variant: ButtonVariant;
}
