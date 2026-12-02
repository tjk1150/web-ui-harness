import type { Rule } from 'eslint';

import type { RuleTable } from '../lint.types.ts';
import { CLASS_ATTRIBUTES, SIZE_OVERRIDE_MESSAGE, STYLE_ATTRIBUTE } from './size-override.constants.ts';
import { findOverrideClasses, isOverrideStyleKey } from './size-override.utils.ts';
import type { AnyNode } from './uih-context.types.ts';
import { importsLayerFile, readUihSettings } from './uih-context.utils.ts';

// The string pieces of a class expression: a literal, a template, or strings inside a helper call such as cn().
function collectStrings(node: AnyNode, keys: Record<string, readonly string[]>, found: AnyNode[] = []): AnyNode[] {
  if (node.type === 'Literal' && typeof node.value === 'string') found.push(node);
  if (node.type === 'TemplateElement') found.push(node);
  for (const key of keys[node.type] ?? []) {
    const child = node[key];
    for (const item of Array.isArray(child) ? child : [child]) {
      if (item && typeof item.type === 'string') collectStrings(item, keys, found);
    }
  }
  return found;
}

function propertyKey(property: AnyNode): string | undefined {
  if (property.computed) return undefined;
  if (property.key.type === 'Identifier') return property.key.name;
  if (property.key.type === 'Literal') return String(property.key.value);
  return undefined;
}

const noSizeOverride: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: { description: '제품 층 버튼의 높이, 여백, 글자 크기, 반경을 덮어쓰지 않는다 (CHECK-02)' },
    schema: [],
    messages: { sizeOverride: SIZE_OVERRIDE_MESSAGE },
  },
  create(context) {
    const settings = readUihSettings(context);
    const productButtonNames = new Set<string>();

    function report(node: AnyNode, name: string, what: string, how: string): void {
      context.report({ node: node as never, messageId: 'sizeOverride', data: { name, what, how } });
    }

    function checkStyle(attribute: AnyNode, name: string): void {
      const expression = attribute.value?.type === 'JSXExpressionContainer' ? attribute.value.expression : undefined;
      if (expression?.type !== 'ObjectExpression') return;
      for (const property of expression.properties as AnyNode[]) {
        if (property.type !== 'Property') continue;
        const key = propertyKey(property);
        if (key !== undefined && isOverrideStyleKey(key)) report(property, name, key, 'style');
      }
    }

    function checkClasses(attribute: AnyNode, name: string): void {
      if (!attribute.value) return;
      const root = attribute.value.type === 'JSXExpressionContainer' ? attribute.value.expression : attribute.value;
      const strings = collectStrings(root, context.sourceCode.visitorKeys);
      for (const piece of strings) {
        const text = piece.type === 'TemplateElement' ? (piece.value.cooked ?? '') : String(piece.value);
        for (const className of findOverrideClasses(text)) report(piece, name, className, '클래스');
      }
    }

    return {
      Program(node: AnyNode) {
        for (const statement of node.body as AnyNode[]) {
          if (statement.type !== 'ImportDeclaration') continue;
          if (!importsLayerFile(settings, 'product', context.filename, String(statement.source.value))) continue;
          for (const specifier of statement.specifiers as AnyNode[]) productButtonNames.add(specifier.local.name);
        }
      },
      JSXOpeningElement(node: AnyNode) {
        if (node.name.type !== 'JSXIdentifier' || !productButtonNames.has(node.name.name)) return;
        for (const attribute of node.attributes as AnyNode[]) {
          if (attribute.type !== 'JSXAttribute' || attribute.name.type !== 'JSXIdentifier') continue;
          const attributeName = attribute.name.name as string;
          if (attributeName === STYLE_ATTRIBUTE) checkStyle(attribute, node.name.name);
          else if (CLASS_ATTRIBUTES.includes(attributeName)) checkClasses(attribute, node.name.name);
        }
      },
    } as Rule.RuleListener;
  },
};

export const rules: RuleTable = { 'no-size-override': noSizeOverride };
