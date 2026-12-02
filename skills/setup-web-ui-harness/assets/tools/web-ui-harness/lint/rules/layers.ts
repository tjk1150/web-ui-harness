import type { Rule } from 'eslint';

import type { RuleTable } from '../lint.types.ts';
import type { LooseAstNode } from './layers.types.ts';
import { ALLOWED_IMPORT_LAYERS, POLICY, RAW_BUTTON_ROLE, RAW_BUTTON_TAG } from './layers.constants.ts';
import {
  buildLayerIndex,
  findAppearanceValue,
  isColorFunction,
  isLengthUnit,
  layerOfFile,
  projectPathOf,
  readSettings,
  reportAt,
  resolveLayerImport,
  toListener,
} from './layers.utils.ts';


const SOURCE_PARENTS = new Set(['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration', 'ImportExpression']);

function stringOf(node: LooseAstNode | null | undefined): string | undefined {
  if (!node) return undefined;
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'JSXExpressionContainer') return stringOf(node.expression);
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) return node.quasis[0].value.cooked ?? undefined;
  return undefined;
}

// no-raw-button: only a behavior-layer file may draw a button element or role (CHECK-04, D-025).
const noRawButton: Rule.RuleModule = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      rawButton: `${POLICY}: 동작 층 파일 밖에서 <button> 을 직접 쓸 수 없습니다. 제품 층 버튼({{product}})을 가져와 쓰세요.`,
      rawRole: `${POLICY}: 동작 층 파일 밖에서 role="button" 요소를 직접 만들 수 없습니다. 제품 층 버튼({{product}})을 가져와 쓰세요.`,
    },
  },
  create(context) {
    const settings = readSettings(context);
    const index = buildLayerIndex(settings);
    if (layerOfFile(index, projectPathOf(settings, context.filename)) === 'behavior') return toListener({});
    const product = [...index.entries()].find(([, owner]) => owner.layer === 'product')?.[0] ?? '제품 층 파일';
    return toListener({
      JSXOpeningElement(node: LooseAstNode) {
        if (node.name.type === 'JSXIdentifier' && node.name.name === RAW_BUTTON_TAG) {
          reportAt(context, node, 'rawButton', { product });
        }
      },
      JSXAttribute(node: LooseAstNode) {
        if (node.name.type === 'JSXIdentifier' && node.name.name === 'role' && stringOf(node.value) === RAW_BUTTON_ROLE) {
          reportAt(context, node, 'rawRole', { product });
        }
      },
      CallExpression(node: LooseAstNode) {
        const callee = node.callee;
        const name = callee.type === 'MemberExpression' ? callee.property?.name : callee.name;
        if (name === 'createElement' && stringOf(node.arguments[0]) === RAW_BUTTON_TAG) {
          reportAt(context, node, 'rawButton', { product });
        }
      },
    });
  },
};

// layer-imports: import direction between layers (CHECK-04, D-016).
const layerImports: Rule.RuleModule = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      appImportsLayer: `${POLICY}: 앱 코드는 {{layer}} 층 파일({{source}})을 직접 가져올 수 없습니다. 제품 층만 가져오세요. 모양은 제품 층이 가져옵니다.`,
      wrongDirection: `${POLICY}: {{from}} 층 파일은 {{layer}} 층 파일({{source}})을 가져올 수 없습니다. 제품 층이 모양·동작 층을 가져오고, 모양 층과 동작 층은 서로 가져오지 않습니다.`,
    },
  },
  create(context) {
    const settings = readSettings(context);
    const index = buildLayerIndex(settings);
    const importerPath = projectPathOf(settings, context.filename);
    const importerLayer = layerOfFile(index, importerPath);

    function check(node: LooseAstNode, source: string | undefined): void {
      if (source === undefined) return;
      const target = resolveLayerImport(index, importerPath, source);
      if (!target || ALLOWED_IMPORT_LAYERS[importerLayer].includes(target.layer)) return;
      reportAt(context, node, importerLayer === 'app' ? 'appImportsLayer' : 'wrongDirection', {
        from: importerLayer,
        layer: target.layer,
        source,
      });
    }

    return toListener({
      ImportDeclaration: (node: LooseAstNode) => check(node, stringOf(node.source)),
      ExportNamedDeclaration: (node: LooseAstNode) => node.source && check(node, stringOf(node.source)),
      ExportAllDeclaration: (node: LooseAstNode) => check(node, stringOf(node.source)),
      ImportExpression: (node: LooseAstNode) => check(node, stringOf(node.source)),
    });
  },
};

// layer-values: a behavior file holds no appearance values; a product file holds no lengths or colors (CHECK-04).
// Judgement: an appearance value is a nonzero length with a unit, a hex color, or a color function, found in a
// string, a template, a numeric `style` property, or (in CSS files) a dimension, hash, or color function.
const layerValues: Rule.RuleModule = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      behaviorValue: `${POLICY}: 동작 층 파일에 모양 값 {{value}} 이 있습니다. 길이·색·글꼴은 모양 층에 토큰으로 두세요.`,
      productValue: `${POLICY}: 제품 층 파일에 길이·색 값 {{value}} 이 있습니다. 값은 모양 층(토큰)에 두고 제품 층은 크기·변형 표시만 드러내세요.`,
    },
  },
  create(context) {
    const settings = readSettings(context);
    const layer = layerOfFile(buildLayerIndex(settings), projectPathOf(settings, context.filename));
    if (layer !== 'behavior' && layer !== 'product') return toListener({});
    const messageId = layer === 'behavior' ? 'behaviorValue' : 'productValue';

    const report = (node: LooseAstNode, value: string) => reportAt(context, node, messageId, { value });
    const checkText = (node: LooseAstNode, text: string | undefined) => {
      const value = text === undefined ? undefined : findAppearanceValue(text);
      if (value !== undefined) report(node, value);
    };
    const isNonzeroNumber = (node: LooseAstNode | undefined) => node?.type === 'Literal' && typeof node.value === 'number' && node.value !== 0;
    const isStyleTarget = (node: LooseAstNode) =>
      node.type === 'MemberExpression' && node.object.type === 'MemberExpression' && node.object.property?.name === 'style';

    return toListener({
      Literal(node: LooseAstNode) {
        if (typeof node.value === 'string' && !SOURCE_PARENTS.has(node.parent.type)) checkText(node, node.value);
      },
      TemplateElement: (node: LooseAstNode) => checkText(node, node.value.cooked ?? node.value.raw),
      JSXAttribute(node: LooseAstNode) {
        const style = node.name.name === 'style' ? node.value?.expression : undefined;
        if (style?.type !== 'ObjectExpression') return;
        for (const property of style.properties) {
          if (isNonzeroNumber(property.value)) report(property, String(property.value.value));
        }
      },
      AssignmentExpression(node: LooseAstNode) {
        if (isStyleTarget(node.left) && isNonzeroNumber(node.right)) report(node, String(node.right.value));
      },
      // CSS files in a behavior or product layer.
      Dimension(node: LooseAstNode) {
        if (isLengthUnit(node.unit) && Number(node.value) !== 0) report(node, `${node.value}${node.unit}`);
      },
      Hash: (node: LooseAstNode) => report(node, `#${node.value}`),
      Function(node: LooseAstNode) {
        if (isColorFunction(node.name)) report(node, `${node.name}()`);
      },
    });
  },
};

export const rules: RuleTable = {
  'no-raw-button': noRawButton,
  'layer-imports': layerImports,
  'layer-values': layerValues,
};
