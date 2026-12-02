import { createCodeTester, createCssTester, createTestSettings, testFile } from './rule-test.utils.ts';
import { rules } from './font-size.ts';

const settings = createTestSettings();
const noBaselineSettings = createTestSettings({ baseline: undefined });
const appFile = testFile('src/app/home-screen.tsx');
const appCss = testFile('src/app/app.css');
const appearanceCss = testFile('src/ui/button/button-appearance.css');
const rule = rules['no-raw-font-size'];

const rawMessage = [{ messageId: 'rawValue' as const }];

createCodeTester().run('no-raw-font-size(CHECK-01) code', rule, {
  valid: [
    { name: 'style with a role token var', code: '<p style={{ fontSize: "var(--text-label)" }} />', filename: appFile, settings },
    { name: 'style without font size', code: '<p style={{ color: "red" }} />', filename: appFile, settings },
    { name: 'css-wide keyword', code: '<p style={{ fontSize: "inherit" }} />', filename: appFile, settings },
    { name: 'other utility classes', code: '<p className="text-red-500 text-center p-4" />', filename: appFile, settings },
    { name: 'arbitrary color value', code: '<p className="text-[#ff0000]" />', filename: appFile, settings },
    { name: 'length hint with a role token', code: '<p className="text-[length:var(--text-label)]" />', filename: appFile, settings },
    { name: 'appearance code with a role token', code: 'const s = <p style={{ fontSize: "var(--text-title)" }} />;', filename: testFile('src/ui/button/button-appearance.css'), settings },
    { name: 'no baseline accepts var()', code: '<p style={{ fontSize: "var(--anything)" }} />', filename: appFile, settings: noBaselineSettings },
    { name: 'a font size key outside style is not a style value', code: 'const role = { fontSize: 20 };', filename: appFile, settings },
  ],
  invalid: [
    { name: 'style number', code: '<p style={{ fontSize: 15 }} />', filename: appFile, settings, errors: rawMessage },
    { name: 'style string', code: '<p style={{ fontSize: "15px" }} />', filename: appFile, settings, errors: rawMessage },
    { name: 'style em', code: '<p style={{ fontSize: "1.2em" }} />', filename: appFile, settings, errors: rawMessage },
    { name: 'style quoted key', code: '<p style={{ "font-size": "15px" }} />', filename: appFile, settings, errors: rawMessage },
    { name: 'style non-literal', code: '<p style={{ fontSize: size }} />', filename: appFile, settings, errors: rawMessage },
    { name: 'tailwind arbitrary value', code: '<p className="mt-2 text-[15px]" />', filename: appFile, settings, errors: rawMessage },
    { name: 'tailwind arbitrary value with variant', code: '<p className="md:text-[1.5rem]" />', filename: appFile, settings, errors: rawMessage },
    { name: 'tailwind in a template literal', code: 'const c = `flex text-[15px]`;', filename: appFile, settings, errors: rawMessage },
    { name: 'tailwind length hint with a literal', code: '<p className="text-[length:15px]" />', filename: appFile, settings, errors: rawMessage },
    { name: 'raw value inside the appearance layer', code: '<p style={{ fontSize: 15 }} />', filename: appearanceCss, settings, errors: rawMessage },
    {
      name: 'non-role token inside the appearance layer',
      code: '<p style={{ fontSize: "var(--other-size)" }} />',
      filename: appearanceCss,
      settings,
      errors: [{ messageId: 'notRoleToken' }],
    },
  ],
});

createCssTester().run('no-raw-font-size(CHECK-01) css', rule, {
  valid: [
    { name: 'role token outside the appearance layer', code: '.a { font-size: var(--text-title); }', filename: appCss, settings },
    { name: 'role token inside the appearance layer', code: '.a { font-size: var(--text-label); }', filename: appearanceCss, settings },
    { name: 'token definition is not a font-size property', code: ':root { --text-label: 15px; }', filename: appCss, settings },
    { name: 'inherit', code: '.a { font-size: inherit; }', filename: appCss, settings },
    { name: 'other properties', code: '.a { height: 40px; }', filename: appCss, settings },
  ],
  invalid: [
    { name: 'px outside the appearance layer', code: '.a { font-size: 15px; }', filename: appCss, settings, errors: rawMessage },
    { name: 'em outside the appearance layer', code: '.a { font-size: 1.2em; }', filename: appCss, settings, errors: rawMessage },
    { name: 'keyword size', code: '.a { font-size: large; }', filename: appCss, settings, errors: rawMessage },
    { name: 'raw value inside the appearance layer', code: '.a { font-size: 15px; }', filename: appearanceCss, settings, errors: rawMessage },
    {
      name: 'non-role token inside the appearance layer',
      code: '.a { font-size: var(--other-size); }',
      filename: appearanceCss,
      settings,
      errors: [{ messageId: 'notRoleToken' }],
    },
    {
      name: 'var with a raw fallback',
      code: '.a { font-size: var(--text-label, 15px); }',
      filename: appearanceCss,
      settings,
      errors: rawMessage,
    },
    { name: 'tailwind @apply', code: '.a { @apply text-[15px]; }', filename: appCss, settings, errors: rawMessage },
  ],
});
