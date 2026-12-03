---
name: capture-design
description: 승인한 시안이 아직 없거나 시안이 바뀌었을 때, 시안 HTML 주소를 재고(capture) 잰 값과 정답지와 기획 기록으로 ui-harness/baseline.proposed.json 을 써서 validate 를 통과시킨다. "시안 재기", "기준 제안", "baseline 제안", "시안에서 기준 만들기" 요청에도 쓴다. 승인은 하지 않는다.
---

# 시안 재고 기준 제안 쓰기

시안의 값을 재고, 그 값으로 기준 제안 파일을 쓴다. 제안은 사람이 승인하기 전까지 판정에 쓰이지 않는다. 승인은 사람이 한다
(`approve-baseline` 스킬). 정책은 BASE-01(시안은 HTML 로 받고 브라우저에서 잰다), BASE-02(의도와 이유는 근거를 밝혀 추정하고
사람이 승인한다)다. 설계는 `docs/architecture.md` 5.1절과 5.2절에 있다.

엔진은 프로젝트의 `tools/web-ui-harness/` 에 깔려 있다. 명령은 아래 꼴로 돌린다.

```bash
node tools/web-ui-harness/cli/index.mjs <명령> [인자]
```

## 순서

1. `ui-harness/config.json` 의 `design.url` 에 시안 주소가 있는지 본다. 없으면 사람에게 주소를 묻는다. 시안은 HTML 코드를 담은 주소여야 한다.
   이미지 시안과 Figma 파일은 첫 판에서 받지 않는다(BASE-01).
2. 시안을 잰다.

   ```bash
   node tools/web-ui-harness/cli/index.mjs capture <시안 주소>
   ```

   - 브라우저는 `--browser ego|playwright` 로 고른다. 고르지 않으면 엔진이 정한다.
   - `ui-harness/config.json` 의 `design.states` 에 상태가 있고 주소가 설정과 같으면, 기본 상태와 상태마다 기록이 따로 생긴다(`<시안 이름>.<상태>.json`). 상태는 사람만 설정에 적는다. 상태 하나라도 실패하면 기록을 하나도 바꾸지 않는다. 주소가 설정과 다르면 상태를 재지 않았다는 `경고:` 줄이 나온다. 설정에서 빠진 상태의 옛 기록은, 기본 기록의 `stateRecords` 목록에 있던 것만 capture 가 지우고 출력에 적는다. 지난 실행이 남긴 임시 파일(`*.tmp-<pid>`)도 지우고 출력에 적는다.
   - 화면 영역 선택자를 이미 알면 `--screen <선택자>` 로 준다. 주지 않으면 엔진이 후보 1순위를 고르고, 출력에 "승인 필요"로 적는다.
   - 기록은 `ui-harness/capture/<시안 이름>.json` 에 쓰인다. 기계가 만든 파일이라 고치지 않는다.
3. 출력의 마지막 줄들을 읽는다.
   - `status` 가 `unmeasurable` 이면 화면이 그림뿐이다. 값을 짐작하지 않는다(BASE-01). 같은 서버의 실제 HTML 시안을 사람에게 묻고 2번부터 다시 한다.
   - 화면 영역의 후보와 근거(글자 밀도, 그림 면적, 토큰 사용, 조작 요소 수)가 맞는지 `regions` 로 확인한다. 선택자가 틀린 듯하면 `--screen` 으로 다시 잰다.
   - `inside` 칸이 있는 후보는 설명 글과 화면이 섞인 블록의 안쪽 블록이다. "섞여 있습니다" 경고가 나오면 경고가 알려 준 안쪽 후보 가운데 화면을 골라 `--screen` 으로 다시 잰다.
   - `경고:` 줄을 모두 읽는다. 배율 경고는 4번의 `box` 와 `rendered` 를, 토큰 경고는 4번의 `tokenValues` 를 보라는 뜻이다. 애니메이션 경고는 움직이던 요소를 멈춰 쟀다는 뜻이다. 끝이 있는 것은 끝난 모습, 끝없이 도는 것은 시작 모습이 기록에 담긴다. 스크립트가 늦게 시작하는 움직임이 기록에 덜 자란 모습으로 남았으면, 사람에게 `design.waitMs` 를 설정에 적어 달라고 한다. `@container` 경고는 컨테이너 조건을 판정하지 않고 그 안의 규칙이 적용된다고 보고 토큰 쓰임을 적었다는 뜻이다.
4. 잰 기록(`ui-harness/capture/*.json`)의 `elements`, `tokens`, `textStyles` 를 읽고 `ui-harness/baseline.proposed.json` 을 쓴다. 칸의 뜻은 아래 "잰 기록 읽기"와 "제안 파일"에 있다.
5. 검사한다.

   ```bash
   node tools/web-ui-harness/cli/index.mjs validate
   ```

   - 파일 이름을 주면 그 파일을 본다. 주지 않으면 `ui-harness/baseline.proposed.json` 을 본다.
   - 실패하면 보고된 문제(파일, 칸, 정책 번호, 메시지)를 모두 고치고 다시 돌린다. 통과할 때까지 5번을 되풀이한다.
6. 사람에게 알린다: 제안을 썼고 `validate` 를 통과했다, 판정 없는 이유와 AI 추정 이유가 몇 개인지, 승인은 `approve-baseline` 스킬의 안내대로 사람이 한다.

## 잰 기록 읽기

| 칸 | 담는 것 | 쓰는 법 |
| --- | --- | --- |
| `elements[].box` | 배율 전 크기. 글자 크기, 여백, 반경과 같은 기준이다 | 버튼 높이는 이 값을 옮긴다 |
| `elements[].rendered` | transform 이나 zoom 으로 그려진 크기. 다를 때만 있다 | 기준 값으로 옮기지 않는다 |
| `elements[].classes` | 요소의 클래스 이름 | 버튼과 역할 후보를 사람에게 보일 때 이름으로 쓴다 |
| `elements[].buttonSignals` | 버튼일 수 있는 까닭: `tag`(button 요소), `role`, `class`(btn, button 꼴 이름), `pointer`(손가락 커서가 시작하는 요소) | 비어 있지 않은 요소가 버튼 후보다. span 으로 만든 제품 버튼도 여기서 찾는다 |
| `elements[].tokenRefs` | 기본 상태에서 요소의 CSS 속성이 읽는 토큰 | 요소가 쓰는 토큰을 고를 때 본다 |
| `elements[].stateTokenRefs` | `:hover`, `:focus`, `:focus-visible`, `:active` 상태에서만 읽는 토큰. 상태 이름(`hover`, `active+hover`)마다 따로 적고, 있을 때만 있다 | 상태별 모양을 제안할 때 쓴다. 기본 쓰임과 섞지 않는다 |
| `elements[].tokenValues` | 요소가 읽는 토큰의 그 요소에서의 값 | `tokens[].resolved` 와 다르면 요소 값이 화면에 보이는 값이다 |
| `tokens[].declarations` | 토큰의 모든 선언(선택자와 값) | 범위마다 덮는 값이 있는지 본다 |
| `textStyles` | 글자 크기, 줄 높이, 굵기 조합마다 횟수, 위치, 쓴 토큰 | 글자 역할을 제안하기 전에 조합 수와 쓰임을 본다 |

## 제안 파일

`ui-harness/baseline.proposed.json` 은 아래 칸으로 이루어진다. 모양의 실례는 `fixtures/button-app/baseline.proposed.json` 에 있고,
타입은 `tools/web-ui-harness/baseline/baseline.types.ts` 에 있다.

| 칸 | 담는 것 | 근거 |
| --- | --- | --- |
| `design` | 시안 주소, 잰 기록 파일 | |
| `screen` | 화면 영역 선택자 | 잰 기록의 `regions` 위치 |
| `intent` | 시안이 무엇을 위한 화면인가 | 기획 기록 위치, 없으면 `ai-guess` |
| `roles` | 글자 역할마다 이름, 크기, 줄 높이, 토큰 이름, 이 크기인 이유 번호 | 잰 값 위치 |
| `reasons` | 이유마다 번호, 글, 출처, 관계식 | 출처(`origin`) |
| `buttons` | 크기와 변형마다 글자 역할, 높이, 여백, 반경, 테두리, 색, 글꼴 | 잰 값 위치 |
| `relations` | 정답지 관계식 가운데 이 프로젝트가 따를 것 | 정답지 항목 위치 |
| `exceptions` | 시안 값이 관계식과 어긋날 때 시안 값을 지키는 까닭 | 잰 값 위치 |

- 값은 잰 기록의 값을 그대로 옮긴다. 짐작한 값을 넣지 않는다. 잴 수 없는 값은 비워 두지 말고 사람에게 묻는다.
- 역할 이름은 `capture` 가 토큰에서 낸 후보(`roleCandidate`, 예: `--text-title` 의 `title`, 화면 글자가 읽는 `--fs-heading` 의 `heading`)를 먼저 쓴다. 후보가 없으면 역할의 쓰임을 보고 일반 이름을 짓고 `evidence` 에 이유를 적는다.
- 모든 항목에 `evidence` 를 단다(BASE-02). 잰 값은 `capture:<선택자>` 꼴(상태의 기록에서 잰 값은 `capture@<상태>:<선택자>` 꼴. 상태 이름이 설정에 없거나 꼴이 틀리거나 설정 파일을 읽을 수 없으면 `validate` 가 거부한다), 정답지 항목은 `ariakit:button/relations.json#<번호>` 꼴로 쓴다.

## 의도와 이유의 근거 밝히기

- 의도는 기획 기록(`docs/` 의 의도 문서, 결정 기록, 정책서)에서 찾는다. 있으면 `origin: "planning"` 으로 쓰고 `ref` 에 기록 위치를 적는다.
  `planning` 인데 `ref` 가 없으면 `validate` 가 거부한다.
- 기획 기록이 없으면 `origin: "ai-guess"` 로 쓴다. 기록에 있다고 지어 쓰지 않는다.
- 디자인 이유(역할마다 크기가 왜 그 값인지)는 기록이 있어도 AI 가 추정한 것이므로, 기획 기록에 같은 말이 있을 때만 `planning` 으로 쓴다. 그 밖에는 `ai-guess` 다.
- 사람이 승인하지 않은 이유는 판정에 쓰이지 않는다(BASE-02). 이유를 승인된 것처럼 말하지 않는다.

## 관계를 담은 이유에는 관계식을 단다

관계를 담은 이유는 `relation` 칸에 관계식 하나를 반드시 둔다. 없으면 `validate` 가 제안을 거부한다(BASE-02).

| 꼴 | 뜻 | 칸 |
| --- | --- | --- |
| `order` | A 가 B 보다 크다 | `greater`, `lesser` |
| `step` | A 가 승인한 글자 단계에서 B 보다 n 단계 위다 | `upper`, `lower`(둘 다 `role:<역할>`), `steps`(1 이상의 정수) |
| `ratio` | A / B 가 정해진 값이다 | `numerator`, `denominator`, `value`(0 보다 큰 수) |
| `equal` | A 와 B 가 같다 | `a`, `b` |

- 값을 가리키는 말은 `role:<역할>.<fontSize 또는 lineHeight>` 와 `button:<크기>/<변형>.<height, paddingBlock, paddingInline, radius, borderWidth>` 둘이다. `step` 만 `role:<역할>` 로 역할 자체를 가리킨다.
- 가리킨 역할과 버튼은 같은 제안 안에 있어야 한다.
- 관계가 둘 이상이면 이유를 나눈다. 이유 하나에 관계식 하나다.

## 관계로 바꿀 수 없는 이유는 "판정 없음"

"사용자가 빠르게 찾는다" 같은 이유는 값 사이의 관계가 아니다. 억지로 관계식을 만들지 않는다. `relation` 을 `{ "kind": "none" }` 으로 두고 이유 글은 그대로 적는다(BASE-02).
이 이유는 기록만 되고 검사에 쓰이지 않는다. 승인 명령은 이런 이유를 "판정 없는 이유"로 따로 보여 준다.

## 하지 않는 것

- `approve` 를 돌리지 않는다. 승인은 사람의 터미널에서만 된다(CHECK-03).
- `ui-harness/baseline.approved.json`, `ui-harness/approval.json`, `ui-harness/config.json`, `tools/web-ui-harness/` 를 고치지 않는다(CHECK-03).
- 잰 기록(`ui-harness/capture/*.json`)을 손으로 고치지 않는다.
- 잴 수 없는 이미지 영역의 값을 짐작하지 않는다(BASE-01).
- 근거 없는 이유를 지어 `planning` 으로 쓰지 않는다.
