import type { Rule } from 'eslint';

import type { RuleTable } from '../lint.types.ts';
import { FONT_SIZE_CSS_PROPERTY, FONT_SIZE_MESSAGES, FONT_SIZE_STYLE_KEYS } from './font-size.constants.ts';
import { findArbitraryFontSizes, judgeFontSize, roleTokensOf } from './font-size.utils.ts';
import type { FontSizeContext, FontSizeVerdict } from './font-size.utils.ts';
import type { AnyNode, ReportTarget } from './uih-context.types.ts';
import { isLayerFile, readUihSettings } from './uih-context.utils.ts';

function keyName(property: AnyNode): string | undefined {
  if (property.computed) return undefined;
  if (property.key.type === 'Identifier') return property.key.name;
  if (property.key.type === 'Literal') return String(property.key.value);
  return undefined;
}

// The value of a `style` property as text: a literal as written, anything else as its source, which is never a var().
function styleValueText(valueNode: AnyNode, context: Rule.RuleContext): string {
  if (valueNode.type === 'Literal') return String(valueNode.value);
  if (valueNode.type === 'TemplateLiteral' && valueNode.expressions.length === 0) return valueNode.quasis[0].value.cooked ?? '';
  return context.sourceCode.getText(valueNode as never);
}

const noRawFontSize: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: { description: '글자 크기를 값으로 직접 쓰지 않는다 (CHECK-01)' },
    schema: [],
    messages: FONT_SIZE_MESSAGES,
  },
  create(context) {
    const settings = readUihSettings(context);
    const fontSizeContext: FontSizeContext = {
      inAppearance: isLayerFile(settings, 'appearance', context.filename),
      roleTokens: roleTokensOf(settings.baseline),
    };

    function reportVerdict(verdict: FontSizeVerdict, value: string, target: ReportTarget): void {
      if (verdict === 'ok') return;
      context.report({ ...target, messageId: verdict, data: { value } } as unknown as Rule.ReportDescriptor);
    }

    function checkClassText(text: string, node: AnyNode): void {
      for (const size of findArbitraryFontSizes(text)) {
        const verdict = judgeFontSize(size.value, fontSizeContext);
        reportVerdict(verdict, size.value, { node });
      }
    }

    return {
      JSXAttribute(node: AnyNode) {
        if (node.name.type !== 'JSXIdentifier' || node.name.name !== 'style') return;
        const expression = node.value?.type === 'JSXExpressionContainer' ? node.value.expression : undefined;
        if (expression?.type !== 'ObjectExpression') return;
        for (const property of expression.properties as AnyNode[]) {
          if (property.type !== 'Property') continue;
          const name = keyName(property);
          if (name === undefined || !FONT_SIZE_STYLE_KEYS.includes(name)) continue;
          const text = styleValueText(property.value, context);
          reportVerdict(judgeFontSize(text, fontSizeContext), text, { node: property });
        }
      },
      Literal(node: AnyNode) {
        if (typeof node.value === 'string') checkClassText(node.value, node);
      },
      TemplateElement(node: AnyNode) {
        checkClassText(node.value.cooked ?? '', node);
      },
      Declaration(node: AnyNode) {
        if (String(node.property).toLowerCase() !== FONT_SIZE_CSS_PROPERTY) return;
        const text = context.sourceCode.getText(node.value as never).trim();
        reportVerdict(judgeFontSize(text, fontSizeContext), text, { loc: node.loc });
      },
      Atrule(node: AnyNode) {
        if (String(node.name).toLowerCase() !== 'apply' || !node.prelude) return;
        checkClassText(` ${context.sourceCode.getText(node.prelude as never)}`, node);
      },
    } as Rule.RuleListener;
  },
};

export const rules: RuleTable = { 'no-raw-font-size': noRawFontSize };
