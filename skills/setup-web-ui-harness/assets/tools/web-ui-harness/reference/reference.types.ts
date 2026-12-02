// The answer-key bundle (architecture 7). One folder per component; every item names its source and license (REF-02).
export type LicenseKind = 'MIT' | '독점' | '없음';

export interface SourceRef {
  path: string;
  line?: string;
  commit: string;
}

export interface SourcedItem {
  id: string;
  source: SourceRef | SourceRef[];
  license: LicenseKind;
  [field: string]: unknown;
}

export interface LicenseRow {
  path: string;
  license: LicenseKind;
}

export interface SourcesFile {
  name: string;
  repository: string;
  commit: string;
  licenses: LicenseRow[];
}

export interface ComponentFile {
  component: string;
  summary: string;
  source: SourceRef | SourceRef[];
  license: LicenseKind;
  items: SourcedItem[];
}

export interface ComponentEntry {
  name: string;
  component: ComponentFile;
  rules: SourcedItem[];
  relations: SourcedItem[];
  // Paths relative to the bundle root, sorted.
  behaviorFiles: string[];
}

export interface ReferenceBundle {
  root: string;
  sources: SourcesFile;
  shared: { relations: SourcedItem[] };
  components: ComponentEntry[];
}

// Which fields an item in each kind of file must have, besides id, source and license.
export type ItemFileKind = 'component' | 'rules' | 'relations';
