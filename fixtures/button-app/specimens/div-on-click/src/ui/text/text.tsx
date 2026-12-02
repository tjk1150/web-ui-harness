import './text.css';
import type { TextProps } from './text.types.ts';

// Text always has a role; the rendered element carries it as data-uih-role (CHECK-05).
export function Text({ role, as: Tag, children }: TextProps) {
  return <Tag data-uih-role={role}>{children}</Tag>;
}
