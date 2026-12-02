// Name the harness plugin registers under, and the prefix of every rule id (`uih/no-raw-font-size`).
export const PLUGIN_NAME = 'web-ui-harness';
export const RULE_NAMESPACE = 'uih';

// The folder of rule files, relative to the plugin entry. Every file in it registers its rules, except the support
// files named here, so a new rule is a new file.
export const RULES_FOLDER = 'rules';
export const NON_RULE_FILE_PATTERN = /\.(test|types|constants|utils)\.ts$/;
export const RULE_FILE_PATTERN = /\.ts$/;

// What the harness lints inside a project (architecture 5.5, step 3).
export const CODE_FILE_EXTENSIONS = ['ts', 'tsx', 'js', 'jsx'];
export const CSS_FILE_EXTENSIONS = ['css'];
export const LINT_FILE_PATTERNS = ['src/**/*.{ts,tsx,js,jsx,css}'];

// TypeScript 7 has no JS API for typescript-eslint, so Babel reads TS and JSX.
export const BABEL_PARSER_OPTIONS = {
  requireConfigFile: false,
  babelOptions: { babelrc: false, configFile: false, parserOpts: { plugins: ['jsx', 'typescript'] } },
};
export const CSS_LANGUAGE = 'css/css';

export const RULE_SEVERITY = 'error';
