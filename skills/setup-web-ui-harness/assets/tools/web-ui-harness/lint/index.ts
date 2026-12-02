import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { ESLint } from 'eslint';

import { NON_RULE_FILE_PATTERN, PLUGIN_NAME, RULE_FILE_PATTERN, RULES_FOLDER } from './lint.constants.ts';
import type { RuleTable } from './lint.types.ts';

const rulesFolder = new URL(`./${RULES_FOLDER}/`, import.meta.url);

const ruleFiles = readdirSync(fileURLToPath(rulesFolder))
  .filter((name) => RULE_FILE_PATTERN.test(name) && !NON_RULE_FILE_PATTERN.test(name))
  .sort();

const ruleTables = await Promise.all(
  ruleFiles.map(async (name) => {
    const loaded = (await import(new URL(name, rulesFolder).href)) as { rules?: RuleTable };
    if (!loaded.rules) throw new Error(`${RULES_FOLDER}/${name} 에 export const rules 가 없습니다. 규칙 파일은 rules: RuleTable 을 내보냅니다.`);
    return loaded.rules;
  }),
);

const plugin: ESLint.Plugin = {
  meta: { name: PLUGIN_NAME },
  rules: Object.assign({}, ...ruleTables) as RuleTable,
};

export default plugin;
