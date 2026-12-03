import { listUnjudgedReasons } from '../baseline/baseline.utils.ts';
import type { Baseline } from '../baseline/baseline.types.ts';
import type { ReferenceBundle, SourcedItem } from '../reference/reference.types.ts';
import { CALCULATORS, expectedHeight, measureLineCapGaps } from './calculators.utils.ts';
import {
  COMPONENT_BUTTON,
  RELATION_HEIGHT,
  RELATION_PADDING_BLOCK,
  RELATION_PADDING_INLINE,
  SHARED_REFERENCE_DIR,
  PADDING_ROUND_STEP_PX,
} from './contract.constants.ts';
import type {
  ButtonSample,
  CalcEvaluator,
  Conflict,
  Contract,
  ContractWarning,
  ContractInput,
  ExpectedButtonValues,
  FittedCoefficient,
  SizeSpec,
} from './contract.types.ts';
import { roundToStep } from './interval.utils.ts';
import { refsOf, checkRule, rulesFromReasons } from './rule.utils.ts';
import { buildValueMap, buttonKey, exceptionValues } from './values.utils.ts';

// "button/padding-block" is the relation in the button folder; "shared/radius" is one in shared/ (architecture 7).
function findRelation(reference: ReferenceBundle, ref: string): { id: string; item: SourcedItem } | undefined {
  const [folder, id] = ref.split('/');
  if (id === undefined) return undefined;
  const items = folder === SHARED_REFERENCE_DIR ? reference.shared.relations : reference.components.find((entry) => entry.name === folder)?.relations ?? [];
  const item = items.find((candidate) => candidate.id === id);
  return item ? { id, item } : undefined;
}

function readSamples(baseline: Baseline): { samples: ButtonSample[]; conflicts: Conflict[] } {
  const roles = new Map(baseline.roles.map((role) => [role.name, role]));
  const samples: ButtonSample[] = [];
  const conflicts: Conflict[] = [];
  for (const values of baseline.buttons) {
    const role = roles.get(values.role);
    if (!role) {
      conflicts.push({
        kind: 'missing-role',
        relation: values.role,
        subjects: [buttonKey(values)],
        message: `${buttonKey(values)} 가 쓰는 글자 역할 "${values.role}" 이 기준에 없어 글자 크기를 알 수 없습니다`,
        policy: 'REF-01',
      });
      continue;
    }
    samples.push({ key: buttonKey(values), values, fontSize: role.fontSize, lineHeight: role.lineHeight });
  }
  return { samples, conflicts };
}

// Merges the approved baseline's values with the answer key's relations: fits the coefficients, turns approved reasons
// into rules, and lists every conflict a person must settle before approving (REF-01, CHECK-01, CHECK-02).
export async function computeContract(input: ContractInput): Promise<Contract> {
  const { baseline, approvedReasons, reference, evaluate } = input;
  const { samples, conflicts: roleConflicts } = readSamples(baseline);
  const conflicts: Conflict[] = [...roleConflicts];
  const warnings: ContractWarning[] = [];
  const coefficients: Record<string, FittedCoefficient> = {};
  const appliedRelations: string[] = [];
  const unsupportedRelations: string[] = [];
  const excluded = exceptionValues(baseline);

  for (const { ref } of baseline.relations) {
    const found = findRelation(reference, ref);
    if (!found) {
      conflicts.push({ kind: 'unknown-relation', relation: ref, subjects: [ref], message: `정답지에 없는 관계입니다: ${ref}`, policy: 'REF-01' });
      continue;
    }
    const calculator = CALCULATORS.find((candidate) => candidate.id === found.id);
    if (!calculator || !ref.startsWith(`${COMPONENT_BUTTON}/`)) {
      unsupportedRelations.push(ref);
      continue;
    }
    appliedRelations.push(ref);
    const outcome = await calculator.fit({ buttons: samples, excluded, evaluate });
    Object.assign(coefficients, outcome.coefficients);
    conflicts.push(...outcome.conflicts);
    warnings.push(...outcome.warnings);
  }

  const rules = rulesFromReasons(approvedReasons);
  const values = buildValueMap(baseline);
  for (const rule of rules) {
    const violation = checkRule(rule, values);
    if (violation) {
      conflicts.push({ kind: 'reason', relation: rule.reasonId, subjects: refsOf(rule.relation), message: violation.message, policy: 'CHECK-01' });
    }
  }

  return {
    roles: baseline.roles,
    buttons: baseline.buttons,
    coefficients,
    appliedRelations,
    unsupportedRelations,
    rules,
    unjudgedReasons: listUnjudgedReasons({ reasons: [...approvedReasons] }),
    conflicts,
    warnings,
  };
}

// The values the contract expects for a button of any size (architecture 5.3). Only the relations the baseline applied
// and fitted give a value; the browser measures the line-cap gap with the button's font.
export async function expectButtonValues(contract: Contract, spec: SizeSpec, evaluate: CalcEvaluator): Promise<ExpectedButtonValues> {
  const expected: { -readonly [Field in keyof ExpectedButtonValues]: number } = {};
  const kPy = contract.coefficients[RELATION_PADDING_BLOCK];
  if (kPy) expected.paddingBlock = roundToStep(kPy.value * spec.fontSize, PADDING_ROUND_STEP_PX);
  const inlineScale = contract.coefficients[RELATION_PADDING_INLINE];
  if (inlineScale && expected.paddingBlock !== undefined) {
    const sample = { key: 'expected', fontSize: spec.fontSize, lineHeight: spec.lineHeight, values: { fontFamily: spec.fontFamily } } as ButtonSample;
    const [gap] = await measureLineCapGaps([sample], evaluate);
    expected.paddingInline = expected.paddingBlock + gap * inlineScale.value;
  }
  if (contract.appliedRelations.some((ref) => ref === `${COMPONENT_BUTTON}/${RELATION_HEIGHT}`) && expected.paddingBlock !== undefined) {
    expected.height = expectedHeight(spec.lineHeight, expected.paddingBlock, spec.borderWidth);
  }
  return expected;
}
