---
name: setup-web-ui-harness
description: 이 프로젝트에 web-ui-harness 를 설치하거나 새 판으로 갱신한다. 검사 엔진과 Ariakit 정답지, 설정 틀, AI 도구(Claude Code, Codex CLI, Gemini CLI, Cursor)별 보호 훅, 지침 절, 검사 명령을 깐다. 프로젝트마다 한 번 돌리고, 갱신할 때 다시 돌린다.
disable-model-invocation: true
---

# web-ui-harness 설치

이 스킬은 단계 스킬(`capture-design`, `approve-baseline`, `check-ui`)이 기대는 것을 프로젝트에 깐다. 검사 엔진과 정답지
(`tools/web-ui-harness/`), 검사 설정 틀(`ui-harness/config.json`), 보호 훅, 지침 절이다. 질문은 대화로 하고, 파일 쓰기는 이 스킬
폴더의 `scripts/install.mjs` 가 한다. 그래야 누가 돌려도 같은 결과가 나온다. 스크립트는 Node 22.18 이상에서 빌드 없이 돈다.

## 순서

1. **살핀다.** 있는 것을 읽고 추측하지 않는다.
   - `CLAUDE.md`, `AGENTS.md`: 어느 쪽이 있는가. `<!-- web-ui-harness:start -->` 표시가 이미 있으면 갱신이다
   - `.claude/settings.json`, `.codex/hooks.json`, `.gemini/settings.json`: 합칠 대상. `tools/web-ui-harness/guard/hook.mjs` 가
     있으면 그 도구는 이미 깔린 것이다
   - `package.json`: React 프로젝트인지, 이미 `uih:` 스크립트가 있는지
   - `node --version`: 22.18 이상이어야 한다
2. **찾은 것을 보이고, 정할 것만 하나씩 묻는다.** 질문마다 추천 답을 먼저 둔다. 이미 정해진 항목은 묻지 않는다.
   - AI 도구: 이 프로젝트에서 쓸 도구. 여러 개를 고를 수 있다. 추천은 지금 이 스킬을 돌리는 도구다. 이미 깔린 도구는 묻지 않고
     그대로 둔다.

     | 도구 | `--tool` | 보호 훅 | 스킬 |
     | --- | --- | --- | --- |
     | Claude Code | `claude` | `.claude/settings.json` | 플러그인으로 받는다. 복사하지 않는다 |
     | Codex CLI | `codex` | `.codex/hooks.json`. 처음 한 번 Codex 의 `/hooks` 에서 훅을 신뢰해야 돈다 | `.agents/skills/` 로 복사 |
     | Gemini CLI | `gemini` | `.gemini/settings.json` | `.agents/skills/` 로 복사 |
     | Cursor | `cursor` | 없음. 쓰기 전 훅이 없어 해시 대조와 승인 명령에 기댄다 | `.agents/skills/` 로 복사 |

   - 지침 파일: `CLAUDE.md` 와 `AGENTS.md` 가 둘 다 없을 때만 묻는다. Claude Code 만 쓰면 추천은 `CLAUDE.md`, 다른 도구도 쓰면
     `AGENTS.md` 다. 하나가 있으면 그 파일에 쓴다. 둘 다 만들지 않는다. 지침 절이 `CLAUDE.md` 에 있으면 Codex 와 Gemini CLI 가 그
     파일을 읽도록 하는 설정을 스크립트가 깐다.
3. **미리 보인다.** 바뀔 파일 목록을 보이고 확인받는다. `<이 스킬 폴더>` 는 이 `SKILL.md` 가 있는 폴더다.

   ```bash
   node <이 스킬 폴더>/scripts/install.mjs <프로젝트> --dry-run --tool <도구> --instructions CLAUDE.md
   ```

   `warn` 줄은 소유자에게 그대로 전한다. 종료 코드 2 는 지침 파일이 없고 `--instructions` 도 없다는 뜻이다. 어느 쪽을 만들지 묻는다.
   종료 코드 3 은 지침 파일에 시작이나 끝 표시 하나만 남았다는 뜻이다. 알려 준 줄을 소유자와 함께 고친 뒤 다시 돌린다. 종료 코드 4
   는 합칠 설정 파일이 올바른 JSON 이 아니라는 뜻이다. 종료 코드 2~4 에서는 아무것도 쓰지 않았다.
4. **설치한다.** 같은 명령을 `--dry-run` 없이 돌린다. 끝에 설치 결과 설명이 나온다.
5. **확인한다.** 엔진이 프로젝트에서 도는지 본다.

   ```bash
   node tools/web-ui-harness/cli/index.mjs --help
   ```

6. **설명한다.** 5번의 결과를 한 줄로 말하고, 스크립트가 낸 "설치 결과" 설명(표 하나와 그림 둘, 다음 할 일)을 소유자에게 그대로
   보인다. 표와 그림은 줄글로 풀지 않는다. 소유자가 무엇이 어디에 깔렸고 어떻게 맞물리는지 알아야 하기 때문이다. 다음 할 일은
   소유자가 직접 한다: `npm install`, `npx playwright install chromium`, AI 도구 다시 열기, `ui-harness/config.json` 의 시안 주소
   채우기. 스크립트는 `npm install` 을 돌리지 않는다.

## 설치 스크립트가 하는 일

| 대상 | 처음 | 다시 돌릴 때 |
| --- | --- | --- |
| `tools/web-ui-harness/` | 엔진과 정답지를 복사한다. 시험 파일, `testdata/`, `fixtures/` 는 빼고 깐다 | 새 판으로 덮는다. 새 판에서 없어진 옛 파일은 지우지 않는다 |
| `ui-harness/config.json` | 없을 때만 복사한다 | 그대로 둔다. 승인 기준과 승인 기록(`baseline.approved.json`, `approval.json`)은 건드리지 않는다 |
| `CLAUDE.md` 또는 `AGENTS.md` | 표시로 감싼 지침 절을 더한다 | 표시 안만 새 판으로 바꾼다. 표시 밖의 글은 고치지 않는다 |
| 고른 도구의 훅 파일 | 훅을 더한다 | 우리 훅만 새 판으로 바꾼다. 다른 설정과 훅은 그대로 둔다 |
| `.codex/config.toml`, `.gemini/settings.json` 의 `context.fileName` | 지침 파일이 그 도구의 기본 이름이 아니면 읽도록 한 줄을 더한다 | 이미 있으면 그대로 둔다 |
| `.agents/skills/` | Claude Code 가 아닌 도구를 골랐을 때 단계 스킬 셋을 복사한다 | 새 판으로 덮는다 |
| `package.json` | `uih:` 스크립트와 개발 의존성을 더한다. `npm install` 은 돌리지 않는다 | 이미 있는 스크립트와 의존성은 덮지 않는다 |
| `.gitignore` | `ui-harness/capture/` 줄을 더한다 | 빠진 줄만 더한다 |

## 하지 않는 것

- 승인한 기준, 승인 기록, 이미 있는 `ui-harness/config.json` 을 고치지 않는다.
- 표시 밖에 소유자가 쓴 지침을 묻지 않고 고치지 않는다.
- 스크립트 대신 손으로 파일을 복사하거나 합치지 않는다.
- 이 설치가 깐 훅과 엔진은 보호 경로다. 설치 뒤 AI 가 고치려 하면 훅이 막는다. 갱신은 소유자가 이 스킬을 다시 돌려 한다.
