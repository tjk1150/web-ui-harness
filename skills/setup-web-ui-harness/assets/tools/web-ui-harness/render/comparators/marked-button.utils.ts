import type { ButtonValues } from '../../baseline/baseline.types.ts';
import { BUTTON_PART } from '../render.constants.ts';
import type { MeasuredButton, RenderContext } from '../render.types.ts';

// A button with all its marks: the only kind that has approved values to be judged against (CHECK-04 judges the rest).
export function markedButtons(context: RenderContext): MeasuredButton[] {
  return context.measurement.buttons.filter((button) => button.part === BUTTON_PART && button.size && button.variant);
}

export function approvedValuesOf(context: RenderContext, button: MeasuredButton): ButtonValues | undefined {
  return context.contract.buttons.find((approved) => approved.size === button.size && approved.variant === button.variant);
}
