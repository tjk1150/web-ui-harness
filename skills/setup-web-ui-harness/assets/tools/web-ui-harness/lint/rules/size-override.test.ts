import { createCodeTester, createTestSettings, testFile } from './rule-test.utils.ts';
import { rules } from './size-override.ts';

const settings = createTestSettings();
const appFile = testFile('src/app/home-screen.tsx');
const rule = rules['no-size-override'];
const importButton = "import { Button } from '../ui/button/button.tsx';\n";
const overrideMessage = [{ messageId: 'sizeOverride' as const }];

createCodeTester().run('no-size-override(CHECK-02)', rule, {
  valid: [
    { name: 'product button without overrides', code: `${importButton}<Button size="md" variant="primary">a</Button>;`, filename: appFile, settings },
    { name: 'color style on a product button', code: `${importButton}<Button size="md" style={{ color: 'red' }} />;`, filename: appFile, settings },
    { name: 'layout margin class', code: `${importButton}<Button size="md" className="mt-2 text-center" />;`, filename: appFile, settings },
    { name: 'text color class', code: `${importButton}<Button size="md" className="text-red-500" />;`, filename: appFile, settings },
    { name: 'height on a component that is not a product button', code: "import { Card } from '../ui/card.tsx';\n<Card style={{ height: 44 }} />;", filename: appFile, settings },
    { name: 'height on a plain element', code: '<div style={{ height: 44 }} />;', filename: appFile, settings },
    { name: 'extensionless import resolves to the product file', code: "import { Button } from '../ui/button/button';\n<Button size=\"md\" />;", filename: appFile, settings },
  ],
  invalid: [
    { name: 'style height', code: `${importButton}<Button size="md" style={{ height: 44 }} />;`, filename: appFile, settings, errors: overrideMessage },
    { name: 'style min height', code: `${importButton}<Button size="md" style={{ minHeight: '44px' }} />;`, filename: appFile, settings, errors: overrideMessage },
    { name: 'style padding', code: `${importButton}<Button size="md" style={{ paddingInline: 24 }} />;`, filename: appFile, settings, errors: overrideMessage },
    { name: 'style font size', code: `${importButton}<Button size="md" style={{ fontSize: '18px' }} />;`, filename: appFile, settings, errors: overrideMessage },
    { name: 'style radius', code: `${importButton}<Button size="md" style={{ borderRadius: 0 }} />;`, filename: appFile, settings, errors: overrideMessage },
    { name: 'style quoted kebab key', code: `${importButton}<Button size="md" style={{ 'padding-left': 3 }} />;`, filename: appFile, settings, errors: overrideMessage },
    {
      name: 'two overrides report two errors',
      code: `${importButton}<Button size="md" style={{ height: 44, borderRadius: 0 }} />;`,
      filename: appFile,
      settings,
      errors: [{ messageId: 'sizeOverride' }, { messageId: 'sizeOverride' }],
    },
    { name: 'tailwind height', code: `${importButton}<Button size="md" className="h-12" />;`, filename: appFile, settings, errors: overrideMessage },
    { name: 'tailwind padding with variant', code: `${importButton}<Button size="md" className="mt-2 md:px-6" />;`, filename: appFile, settings, errors: overrideMessage },
    { name: 'tailwind arbitrary height', code: `${importButton}<Button size="md" className="h-[44px]" />;`, filename: appFile, settings, errors: overrideMessage },
    { name: 'tailwind text size', code: `${importButton}<Button size="md" className="text-lg" />;`, filename: appFile, settings, errors: overrideMessage },
    { name: 'tailwind radius', code: `${importButton}<Button size="md" className="rounded-full" />;`, filename: appFile, settings, errors: overrideMessage },
    { name: 'tailwind important modifier', code: `${importButton}<Button size="md" className="!h-12" />;`, filename: appFile, settings, errors: overrideMessage },
    { name: 'class inside a helper call', code: `${importButton}<Button size="md" className={cn('a', on && 'p-4')} />;`, filename: appFile, settings, errors: overrideMessage },
    { name: 'renamed import', code: "import { Button as Action } from '../ui/button/button.tsx';\n<Action size=\"md\" style={{ height: 44 }} />;", filename: appFile, settings, errors: overrideMessage },
  ],
});
