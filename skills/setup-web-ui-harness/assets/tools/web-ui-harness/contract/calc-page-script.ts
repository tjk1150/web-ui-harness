import type { CalcRequest } from './contract.types.ts';

// Runs inside a page through a browser adapter, so it reads nothing from this module (D-026).
// Each expression is set as a margin on a probe element inside a box with the requested font, and the browser's
// resolved px value is read back. `1lh` and `1cap` therefore come from the font the browser really uses.
export function evaluateCalcInPage(requests: CalcRequest[]): number[] {
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;visibility:hidden;left:-9999px;top:0;width:0;height:0;overflow:hidden';
  document.body.appendChild(host);
  try {
    return requests.map((request) => {
      const box = document.createElement('div');
      box.style.fontFamily = request.fontFamily;
      box.style.fontSize = `${request.fontSize}px`;
      box.style.lineHeight = `${request.lineHeight}px`;
      const probe = document.createElement('div');
      probe.style.marginLeft = request.expression;
      if (probe.style.marginLeft === '') throw new Error(`브라우저가 식을 받아들이지 않았습니다: ${request.expression}`);
      box.appendChild(probe);
      host.appendChild(box);
      const resolved = parseFloat(getComputedStyle(probe).marginLeft);
      if (!Number.isFinite(resolved)) throw new Error(`식의 값을 px 로 읽을 수 없습니다: ${request.expression}`);
      return resolved;
    });
  } finally {
    host.remove();
  }
}
