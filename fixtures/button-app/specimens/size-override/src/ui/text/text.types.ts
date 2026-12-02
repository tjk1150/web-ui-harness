export type TextRole = 'title' | 'head';

export interface TextProps {
  role: TextRole;
  as: 'h1' | 'h2' | 'p';
  // React node. Typed loosely so this file needs no React types in the harness repository.
  children: unknown;
}
