import type { ItemFileKind, LicenseKind } from './reference.types.ts';

export const SOURCES_FILE = 'sources.json';
export const SHARED_DIR = 'shared';
export const COMPONENT_FILE = 'component.json';
export const RULES_FILE = 'rules.json';
export const RELATIONS_FILE = 'relations.json';
export const BEHAVIOR_DIR = 'behavior';
export const BEHAVIOR_FILE_PATTERN = /\.ts$/;

// REF-02: an item is MIT, proprietary, or from a folder with no license file.
export const LICENSE_KINDS: readonly LicenseKind[] = ['MIT', '독점', '없음'];
export const ITEM_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const LINE_PATTERN = /^\d+(?:-\d+)?$/;
// A short commit must still identify the pinned commit.
export const MIN_COMMIT_LENGTH = 7;

export const COMPONENT_ITEM_KINDS = ['part', 'state', 'size', 'variant', 'layer'];

export const ITEM_FIELDS: Record<ItemFileKind, readonly string[]> = {
  component: ['kind', 'summary'],
  rules: ['rule', 'reason'],
  relations: ['name', 'formula'],
};
