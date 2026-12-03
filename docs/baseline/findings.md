# 참고 분석 발견 목록

참고 원본을 읽고 나온 발견이다. 원칙을 정하거나 검사를 설계할 때마다 `baseline` 스킬로 이 목록과 대조한다. 참고할 원본이 없는
프로젝트는 이 파일을 이 머리만 남긴 채 둔다.

- 원본: Ariakit (`https://github.com/ariakit/ariakit`, `main`)
- 고정한 판: 커밋 `9942001fdb274983b064f96802a367516d26072c` (2026-12-02)
- 증거 꼴: `ariakit@9942001 <경로>:<줄>`
- 라이선스: 독점 라이선스와 라이선스 파일이 없는 부분은 원문을 옮기지 않고 사실과 공식만 우리 말로 적는다(REF-02)

항목 형식은 고정이다. `tools/kb/check.mjs` 가 이 형식을 검사한다.

- `### <ID> <제목>`: ID 는 `project.config.json` 의 `findingPrefixes` 가운데 하나와 두 자리 번호다. 번호는 다시 쓰지 않는다.
- `처리`: 이 프로젝트에서 이것을 어떻게 다루는지. 아래 여섯 값 가운데 하나다.
- `사실`: 원본에서 확인한 것.
- `증거`: 원본의 위치.
- `대조`: 새 원칙이나 검사를 검토할 때 던지는 질문.

| 처리 | 뜻 |
| --- | --- |
| 가져간다 | 원본의 생각을 이 프로젝트의 원칙으로 쓴다(코드를 복사한다는 뜻은 아니다) |
| 바꾼다 | 방향은 같지만 다르게 정한다 |
| 버린다 | 이 프로젝트에 들이지 않는다 |
| 교훈 | 특정 원칙이 아니라 기억할 사실이다 |
| 지표 | 숫자로 견줄 기준값이다 |
| 미정 | 아직 정하지 않았다. `docs/open-questions.md` 에 질문이 있다 |

---

### AK-01 MIT 가 명시된 패키지

- 처리: 교훈
- 사실: packages 의 `ariakit-react`, `ariakit-react-components`, `ariakit-tailwind` 는 package.json 의 license 칸이 MIT 이고 폴더에 MIT 라이선스 파일이 있다
- 증거: `ariakit@9942001 packages/ariakit-react/package.json:14`, `ariakit@9942001 packages/ariakit-react-components/package.json:11`, `ariakit@9942001 packages/ariakit-tailwind/package.json:14`
- 대조: 정답지 항목이 이 세 패키지에서 온 코드나 수치를 쓸 때 저작권 고지와 출처를 달았는가?

### AK-02 app 폴더는 독점 라이선스다

- 처리: 교훈
- 사실: `app/license.md` 는 Ariakit.com 독점 라이선스이고, 하위 폴더에 자체 라이선스가 없으면 이 독점 라이선스가 적용된다고 적는다
- 증거: `ariakit@9942001 app/license.md:1`, `ariakit@9942001 app/license.md:7`
- 대조: 정답지 항목이 `app` 아래(레시피와 컴포넌트 문서 밖)의 글이나 코드를 그대로 담지 않는가?

### AK-03 레시피와 컴포넌트 문서는 MIT 다

- 처리: 교훈
- 사실: `app/src/recipes` 는 Plus 레시피를 빼고 MIT 이고, `app/src/docs/components` 는 MIT 라고 각 폴더의 라이선스 파일이 적는다
- 증거: `ariakit@9942001 app/src/recipes/license.md:3`, `ariakit@9942001 app/src/docs/components/license.md:3`
- 대조: 레시피에서 가져온 항목이 Plus 레시피가 아닌지 확인했는가?

### AK-04 ariakit-ui 패키지는 라이선스 파일이 없다

- 처리: 교훈
- 사실: `packages/ariakit-ui` 는 자체 라이선스 파일이 없고 `private: true` 다. 저장소 readme 의 표는 `packages` 를 MIT 로 적고, 가장 구체적인 라이선스 파일을 따르라고 적는다
- 증거: `ariakit@9942001 packages/ariakit-ui/package.json:5`, `ariakit@9942001 readme.md:51`, `ariakit@9942001 readme.md:57`
- 대조: `ariakit-ui` 에서 읽은 여백·간격 공식을 원문 없이 사실과 공식으로만 적었는가?

### AK-05 sandbox 파일에는 독점 머리말이 있다

- 처리: 교훈
- 사실: 버튼 동작 시험이 있는 `app/src/sandbox` 의 일부 파일 머리에 `SPDX-License-Identifier: UNLICENSED` 와 독점 문구가 있다
- 증거: `ariakit@9942001 app/src/sandbox/ariakit-ui-button/index.react.tsx:8`
- 대조: 동작 시험을 우리 말과 우리 코드로 다시 썼는가? 시험 코드를 옮기지 않았는가?

### AK-06 간격 한 칸은 글자 크기의 0.25배다

- 처리: 가져간다
- 사실: `ui-spacing-em` 은 `--spacing` 을 `--spacing-em`(0.25em)으로 바꾼다. 자식은 부모가 해석한 길이를 이어받는다
- 증거: `ariakit@9942001 packages/ariakit-ui/src/styles/ui.css:95`, `ariakit@9942001 packages/ariakit-ui/src/styles/ui.css:106`
- 대조: 기준의 여백과 간격을 글자 크기에 대한 계수로 계산하는가, 고정 px 로 적는가?

### AK-07 여백 단계는 1px 단위로 반올림한다

- 처리: 가져간다
- 사실: 숫자 여백은 `round(간격 × N, 1px)` 로 바뀐다. 14px 글자에서 반 픽셀이 생기는 것을 피하려는 까닭이 주석에 있다
- 증거: `ariakit@9942001 packages/ariakit-ui/src/utils/styles.ts:65`
- 대조: 계약 계산이 세로 여백에 같은 1px 반올림을 넣는가?

### AK-08 control 의 기본 여백 단계는 2, 반경은 md 다

- 처리: 가져간다
- 사실: `control` 의 기본 변형은 `$rounded: "md"`, `$p: 2` 다. AK-06 과 곱하면 버튼의 세로 여백은 `round(0.5em, 1px)` 이다(곱은 계산한 값)
- 증거: `ariakit@9942001 packages/ariakit-ui/src/styles/control.ts:62`, `ariakit@9942001 packages/ariakit-ui/src/styles/control.ts:63`
- 대조: 시안의 세로 여백이 0.5em 과 다르면 계수를 시안 값으로 맞추는가, 충돌로 내는가?

### AK-09 가로 여백은 세로 여백에 글꼴 지표를 더한다

- 처리: 가져간다
- 사실: `textFrame` 의 가로 여백은 `프레임 여백 + (1lh − 1cap) × 배율 + 둥근 끝 보정` 이다. 배율은 sm 0, md 0.5, lg 0.75, xl 1.25, 2xl 1.5 다
- 증거: `ariakit@9942001 packages/ariakit-ui/src/styles/text-frame.ts:59`, `ariakit@9942001 packages/ariakit-ui/src/styles/text-frame.ts:24`
- 대조: 계약이 `1lh`, `1cap` 을 브라우저 안에서 계산해 글꼴 지표를 반영하는가?

### AK-10 높이를 정하는 식은 코드에 따로 없다

- 처리: 가져간다
- 사실: 높이 식은 한 곳에 적혀 있지 않다. 둥근 끝 계산은 높이의 절반을 `0.5lh + 세로 여백 + 테두리` 로 둔다(조사 기록의 93줄은 94줄로 바로잡는다)
- 증거: `ariakit@9942001 packages/ariakit-ui/src/styles/slot-frame.css:94`
- 대조: `높이 = 1lh + 2·세로 여백 + 2·테두리` 는 유도한 식이다. 승인 때 사람이 확인하는가?

### AK-11 간격(gap) 공식

- 처리: 가져간다
- 사실: 간격 단계의 폭은 0.15em 이다. md 단계의 글자 간격은 `max(간격, 가로 여백 − 추가 여백 − 단계 폭)` 이고, 실제 gap 은 `글자 간격 + 추가 여백 × 2` 다
- 증거: `ariakit@9942001 packages/ariakit-ui/src/styles/slot-frame.css:73`, `ariakit@9942001 packages/ariakit-ui/src/styles/slot-frame.css:154`, `ariakit@9942001 packages/ariakit-ui/src/styles/slot-frame.css:183`
- 대조: 버튼 안 아이콘과 글자 사이 간격을 이 관계로 판정하는가?

### AK-12 ak-frame 의 여백은 선언값을 그대로 쓴다

- 처리: 가져간다
- 사실: `ak-frame` 은 `--ak-frame-padding` 에 선언한 여백을 쓰고, `ak-frame-p-N` 은 간격 N 단계에 `0em` 을 더한 값이다. 글자 크기를 직접 읽지 않는다
- 증거: `ariakit@9942001 packages/ariakit-tailwind/src/output.css:1653`, `ariakit@9942001 packages/ariakit-tailwind/src/output.css:1714`
- 대조: 글자 크기와 여백을 묶는 것이 ak-frame 이 아니라 AK-06 이라는 점을 정답지가 구분하는가?

### AK-13 반경은 부모와의 거리로 정한다(동심 규칙)

- 처리: 가져간다
- 사실: `--ak-frame-radius` 는 강제 값이 켜지면 선언 반경을 쓰고, 아니면 `max(부모 반경 − 거리, min(선언 반경, max(0.125em, 부모 반경 / 2, 보간 값)))` 꼴로 정한다. 거리는 부모 여백 + 부모 테두리 + 자기 margin 이다
- 증거: `ariakit@9942001 packages/ariakit-tailwind/src/output.css:1666`, `ariakit@9942001 packages/ariakit-tailwind/src/output.css:1696`
- 대조: 부모 프레임이 없는 독립 버튼은 선언 반경을 쓰는가?

### AK-14 글자 크기 이름과 배수

- 처리: 가져간다
- 사실: `$size` 의 이름(xs, sm, md, lg, xl)은 Tailwind 글자 크기를 따르고, 숫자는 부모 글자 크기의 배수다. 여백, 간격, 아이콘이 이 크기를 따라간다고 주석이 적는다
- 증거: `ariakit@9942001 packages/ariakit-ui/src/styles/text.ts:335`, `ariakit@9942001 packages/ariakit-ui/src/styles/text.ts:347`
- 대조: 버튼 크기 변형이 글자 크기를 바꾸고 여백이 따라가는 구조를 계약이 그대로 표현하는가?

### AK-15 ak-layer 는 한 표면의 세 색을 함께 정한다

- 처리: 교훈
- 사실: `ak-layer` 는 글자색(`--ak-text`), 테두리색(`--ak-edge`), 배경색(`--ak-layer`)을 함께 정한다
- 증거: `ariakit@9942001 packages/ariakit-tailwind/src/output.css:156`, `ariakit@9942001 packages/ariakit-tailwind/src/output.css:158`
- 대조: 버튼 색을 판정할 때 배경, 글자, 테두리 색을 한 묶음으로 보는가?

### AK-16 버튼 스타일은 여러 조각을 합친다

- 처리: 교훈
- 사실: Ariakit UI 의 `button` 은 control, hover, focusHighlight, active, selected, segment 를 확장한다. 기본 변형은 `$kind: "flat"`, `$layer: "transparent"`, `$focus: true`, `$active: true` 들이다
- 증거: `ariakit@9942001 packages/ariakit-ui/src/styles/button.ts:60`, `ariakit@9942001 packages/ariakit-ui/src/styles/button.ts:73`
- 대조: 모양 층이 상태(hover, focus, active)를 한곳에서 정하는가?

### AK-17 버튼 글자 굵기는 대비 값을 따른다

- 처리: 교훈
- 사실: 버튼 글자 굵기는 대비 값 0~100 을 굵기 500~600 에 대응시킨다
- 증거: `ariakit@9942001 packages/ariakit-ui/src/styles/button.css:23`
- 대조: 버튼 글자 굵기를 승인 기준의 값으로 판정하는가, 관계식으로 판정하는가?

### AK-18 버튼 구현은 훅을 한 줄로 감싼다

- 처리: 바꾼다
- 사실: `Button` 은 `useButton` 을, `useButton` 은 `useCommand` 를, `useCommand` 는 `useFocusable` 을 부른다
- 증거: `ariakit@9942001 packages/ariakit-react-components/src/button/button.tsx:66`, `ariakit@9942001 packages/ariakit-react-components/src/button/button.tsx:49`
- 대조: 동작 층이 Ariakit 을 쓰지 않아도 같은 동작 시험으로 판정되는가?

### AK-19 네이티브 버튼의 type 기본값은 button 이다

- 처리: 가져간다
- 사실: `render` 와 `type` 이 모두 없으면 `type="button"` 을 준다
- 증거: `ariakit@9942001 packages/ariakit-react-components/src/button/utils.ts:8`, `ariakit@9942001 packages/ariakit-react-components/src/button/utils.ts:9`
- 대조: 동작 시험 B-02 가 이 기본값을 확인하는가?

### AK-20 네이티브가 아닌 요소에는 role=button 을 단다

- 처리: 가져간다
- 사실: 네이티브 버튼도 링크도 아닌 요소에는 `role="button"` 을 붙인다
- 증거: `ariakit@9942001 packages/ariakit-react-components/src/button/button.tsx:44`
- 대조: 동작 시험 B-03 이 role 과 tabindex 를 함께 확인하는가?

### AK-21 Enter 와 Space 로 작동한다

- 처리: 가져간다
- 사실: `clickOnEnter`, `clickOnSpace` 는 기본 true 다. Enter 는 keydown 에서 클릭을 일으키고, Space 는 keydown 에서 눌림 상태를 켠 뒤 keyup 에서 클릭한다
- 증거: `ariakit@9942001 packages/ariakit-react-components/src/command/command.tsx:66`, `ariakit@9942001 packages/ariakit-react-components/src/command/command.tsx:111`, `ariakit@9942001 packages/ariakit-react-components/src/command/command.tsx:143`
- 대조: 동작 시험 B-01 이 Enter 는 한 번, Space 는 뗄 때 한 번을 확인하는가?

### AK-22 포커스 표시와 두 가지 비활성

- 처리: 가져간다
- 사실: `data-focus-visible` 로 키보드 포커스를 드러내고, 비활성이면 `aria-disabled` 를 단다. `accessibleWhenDisabled` 가 없을 때만 실제로 비활성(`disabled`)이 된다
- 증거: `ariakit@9942001 packages/ariakit-react-components/src/focusable/focusable.tsx:482`, `ariakit@9942001 packages/ariakit-react-components/src/focusable/focusable.tsx:484`, `ariakit@9942001 packages/ariakit-react-components/src/focusable/focusable.tsx:255`
- 대조: 동작 시험 B-04, B-05, B-06 이 두 비활성 방식과 포커스 표시를 나누어 확인하는가?

### AK-23 네이티브 클릭이면 눌림 속성을 붙이지 않는다

- 처리: 가져간다
- 사실: Space 가 네이티브 클릭이면 `data-active` 를 켜지 않는다. 그래서 스타일은 `:active` 와 `[data-active]` 를 함께 써야 한다
- 증거: `ariakit@9942001 packages/ariakit-react-components/src/command/command.tsx:141`, `ariakit@9942001 packages/ariakit-react-components/src/command/command.tsx:143`
- 대조: 동작 시험 B-07 이 네이티브 버튼과 아닌 버튼의 눌림 표시를 함께 보는가?

### AK-24 버튼 자체 동작을 확인하는 시험들

- 처리: 교훈
- 사실: sandbox 시험은 Tab 순서의 command, Enter·Space 작동, Space 를 누른 채 포커스가 떠날 때 눌림 해제, 네이티브 type 선언, 포커스 가능한 비활성 버튼의 Tab 순서, 수정자 키의 포커스 표시를 확인한다
- 증거: `ariakit@9942001 app/src/sandbox/command-activation/test.ts:4`, `ariakit@9942001 app/src/sandbox/command-activation/test.ts:12`, `ariakit@9942001 app/src/sandbox/command-press-state/test.ts:35`, `ariakit@9942001 app/src/sandbox/native-button-semantics/test.ts:42`, `ariakit@9942001 app/src/sandbox/ariakit-ui-button/test-chrome.ts:49`, `ariakit@9942001 app/src/sandbox/focusable-click-focus/test.ts:7`
- 대조: B-01~B-07 이 이 시험들이 확인하는 동작을 모두 덮는가?

### AK-25 다른 컴포넌트나 환경에 기대는 버튼 시험

- 처리: 교훈
- 사실: 비활성 버튼 위의 툴팁, React 폼 대기 상태, 강제 색상 모드의 경계 유지를 확인하는 시험이 따로 있다
- 증거: `ariakit@9942001 app/src/sandbox/tooltip-button-disabled/test.ts:5`, `ariakit@9942001 app/src/sandbox/button-form-status-4540/test-browser.ts:4`, `ariakit@9942001 app/src/sandbox/ariakit-ui-button/test-chrome-firefox.ts:56`
- 대조: 첫 판 동작 시험이 이 시험들을 미루고 그 사실을 적었는가?

### AK-26 변형을 고르는 표는 없다

- 처리: 교훈
- 사실: 버튼 변형은 정의만 있고(`flat` 은 레이어만 칠하고 `bevel` 은 그라디언트와 안쪽 그림자를 더한다), 언제 무엇을 쓰라는 기계적 표는 없다. 표면을 고르는 기준은 독점 문서에 서술로 있다
- 증거: `ariakit@9942001 packages/ariakit-ui/src/styles/button.ts:64`, `ariakit@9942001 app/src/docs/styles/guides/mental-model/index.mdx:51`, `ariakit@9942001 app/src/docs/styles/guides/mental-model/index.mdx:70`
- 대조: 정답지의 고르는 기준을 서술에서 우리 말로 뽑았는가? 독점 문서의 문장을 옮기지 않았는가?

### AK-27 예제 버튼은 고정 값을 쓴다

- 처리: 버린다
- 사실: `examples/button` 의 버튼은 높이 `h-10`, 가로 여백 `px-4` 같은 고정 Tailwind 값을 쓴다. 이 폴더에는 라이선스 파일이 없다
- 증거: `ariakit@9942001 examples/button/style.css:42`, `ariakit@9942001 examples/button/style.css:48`
- 대조: 글자 크기를 따라가지 않는 고정 값을 정답지의 관계식 근거로 쓰지 않는가?
