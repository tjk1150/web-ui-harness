## web-ui-harness

이 프로젝트는 web-ui-harness 로 UI 를 지킨다. 하네스는 AI 가 만든 UI 가 사람이 승인한 시안 값과 Ariakit 에서 배운 구조 원칙을
지키는지 검사한다. 엔진은 `tools/web-ui-harness/` 에 있고 명령은 아래 꼴로 돌린다.

```bash
node tools/web-ui-harness/cli/index.mjs <capture|validate|approve|check>
```

### 단계와 스킬

| 단계 | 누가 | 스킬 | 명령 |
| --- | --- | --- | --- |
| 시안 재기와 기준 제안 | AI | `capture-design` | `capture`, `validate` |
| 승인 | 사람 | `approve-baseline` | `approve` |
| 검사와 고치기 | AI | `check-ui` | `check` |

### 지킬 것

- 보호 경로는 고치지 않는다(CHECK-03). AI 는 검사를 통과하려고 승인된 기준이나 설정을 바꿀 수 없다. 바꿀 것이 있으면 변경을 제안하고 사람이 승인한다.

  | 보호 경로 | 무엇 |
  | --- | --- |
  | `tools/web-ui-harness/` | 엔진과 정답지 |
  | `ui-harness/config.json` | 시안 주소, 검사할 화면, 견본 주소, 버튼 층 파일 표 |
  | `ui-harness/baseline.approved.json` | 승인한 기준 |
  | `ui-harness/approval.json` | 승인 기록과 해시 |
  | 도구별 훅 파일 | 보호 경로 쓰기를 막는 훅 |

- `approve` 명령은 실행하지 않는다. 사람이 자기 터미널에서 돌린다(CHECK-03).
- 하네스 규칙을 끄는 `eslint-disable` 주석을 달지 않는다. 검사는 그 주석을 무시한다(CHECK-03).
- 버튼은 제품 층 버튼만 쓴다. `<button>` 이나 `role="button"` 을 직접 쓰지 않고, 높이, 여백, 글자 크기, 반경은 `size` 와 `variant` 로 고른다(CHECK-04, CHECK-02).
- 글자에는 역할을 드러낸다. 글자 크기를 값으로 쓰지 않고 역할(`data-uih-role` 이나 역할 컴포넌트)로 정한다(CHECK-01, CHECK-05).
- UI 코드를 만들거나 고친 뒤에는 `check-ui` 스킬로 검사를 돌리고, 오류가 있으면 코드를 고친다.
