# web-ui-harness

AI 가 만든 웹 UI 가 사람이 승인한 시안 값과 Ariakit 에서 배운 구조 원칙을 지키는지 검사하는 하네스다. 검사 엔진과 스킬 묶음으로
이루어져 있고, Claude Code, Codex CLI, Gemini CLI, Cursor 에서 쓴다.

기능을 더할수록 시안이 무너지는 일을 막는 것이 목적이다. 핵심 원칙은 둘이다.

- **글자 크기는 값이 아니라 역할이 정한다.** 코드는 "화면 제목"처럼 역할만 고르고, 크기는 승인한 기준이 정한다.
- **기준과 그 이유를 기록하고, 구현이 이유를 충족하는지 본다.** 값이 같은지만 보지 않는다. "보조 버튼은 주 버튼과 같은 높이"처럼
  이유에 담긴 관계가 화면 너비마다 지켜지는지도 본다.

첫 판은 버튼 하나로 이 판정을 증명한다. 정답지 형식은 모든 컴포넌트를 받게 만들었고, 다른 컴포넌트는 다음 판에서 더한다.

## 흐름

```text
 시안 (HTML 주소)
   |  capture                엔진이 화면 영역의 값과 토큰을 잰다
   v
 제안  ui-harness/baseline.proposed.json
   |  capture-design 스킬    AI 가 잰 값, Ariakit 정답지, 기획 기록을 합쳐 쓴다
   v
 사람 승인  approve          사람이 자기 터미널에서 승인한다. AI 는 돌릴 수 없다
   |
   v
 승인 기준  ui-harness/baseline.approved.json + approval.json (해시)
   |  AI 가 기능을 더한다
   v
 check                       승인 해시 > 계약 > 정적 검사 > 렌더 값 검사 > 동작 시험
   |
   +-- 통과
   +-- 린트 꼴 오류 (규칙, 정책 번호, 이유, 고치는 법) --> AI 가 코드를 고친다
```

| 단계 | 누가 | 스킬 | 명령 |
| --- | --- | --- | --- |
| 시안 재기와 기준 제안 | AI | `capture-design` | `capture`, `validate` |
| 승인 | 사람 | `approve-baseline` | `approve` |
| 검사와 고치기 | AI | `check-ui` | `check` |
| 설치와 갱신 | 사람 | `setup-web-ui-harness` | 설치 스크립트 |

## 요구 사항

- Node 22.18 이상. 엔진은 TypeScript 원본을 빌드 없이 Node 로 돌린다.
- 검사할 프로젝트는 React 웹 프로젝트다. 앱(Flutter, 네이티브)은 검사하지 않는다.
- 렌더 검사와 시안 재기에 브라우저가 필요하다. 둘 중 하나를 쓴다.
  - Playwright Chromium: `npx playwright install chromium` 으로 받는다. CI 에서는 이쪽이 기본이다.
  - ego-browser: 로컬에 있으면 기본으로 쓴다. `--browser ego|playwright` 로 고를 수 있다.
- 시안은 HTML 코드를 담은 주소여야 한다. 이미지 시안과 Figma 파일은 받지 않는다.
- 프로젝트의 `package.json` 은 그대로 둔다. 엔진 폴더(`tools/web-ui-harness/`)가 자기 `package.json` 으로 모듈 종류를 밝힌다.

## 설치

설치는 두 단계다. 먼저 쓰는 AI 도구에 스킬을 받고, 프로젝트마다 설치 스킬을 한 번 돌린다. 설치 스킬은 엔진과 정답지
(`tools/web-ui-harness/`), 검사 설정(`ui-harness/config.json`), 보호 훅, 지침 절을 프로젝트에 깐다.

설치 스크립트는 AI 도구 없이도 돌릴 수 있다. 이 저장소를 받아 두면 아래 어느 도구에서든 같은 명령이 된다.

```bash
git clone https://github.com/tjk1150/web-ui-harness.git
```

스크립트 사용법은 아래와 같다.

```text
node <저장소>/skills/setup-web-ui-harness/scripts/install.mjs <프로젝트> [--tool claude|codex|gemini|cursor ...] [--instructions CLAUDE.md|AGENTS.md] [--dry-run]
```

- `--tool` 은 여러 번 쓸 수 있다. 없으면 이미 깔린 도구, 그것도 없으면 `claude` 다.
- `--instructions` 는 프로젝트에 `CLAUDE.md` 와 `AGENTS.md` 가 둘 다 없을 때만 필요하다. 하나가 있으면 그 파일에 쓴다.
- `--dry-run` 은 바뀔 파일 목록만 보이고 아무것도 쓰지 않는다. 처음에는 먼저 돌려 본다.
- 스크립트는 `npm install` 을 돌리지 않는다. 끝에 나오는 "다음 할 일"을 직접 한다.
- 다시 돌리면 엔진과 정답지, 훅, 지침 절의 표시 안만 새 판으로 바뀐다. 승인 기준, 승인 기록, 이미 있는 `ui-harness/config.json` 은 건드리지 않는다.

설치가 끝나면 프로젝트 루트에서 엔진이 도는지 본다.

```bash
node tools/web-ui-harness/cli/index.mjs --help
```

### Claude Code

스킬을 플러그인으로 받는다. 스스로 갱신된다.

```bash
claude plugin marketplace add tjk1150/web-ui-harness
```

```bash
claude plugin install web-ui-harness@web-ui-harness
```

프로젝트에서 설치 스킬을 부른다. 이 스킬은 사람이 직접 불러야 한다.

```text
/web-ui-harness:setup-web-ui-harness
```

스킬 없이 스크립트로 깔려면 아래처럼 한다.

```bash
node <저장소>/skills/setup-web-ui-harness/scripts/install.mjs . --tool claude --instructions CLAUDE.md
```

- 훅: `.claude/settings.json` 의 `PreToolUse` 에 `tools/web-ui-harness/guard/hook.mjs` 를 건다. 파일 쓰기와 셸 명령 앞에서 돌아, 보호 경로 쓰기와 `approve` 실행을 막는다.
- 단계 스킬은 플러그인으로 받으므로 프로젝트에 복사하지 않는다.
- 훅은 Claude Code 를 새로 열 때 읽힌다. 설치 뒤에 다시 연다.

### Codex CLI

스킬을 폴더로 받는다. 갱신은 손으로 한다. `-g` 를 빼면 지금 프로젝트에만 깔린다.

```bash
npx skills@latest add tjk1150/web-ui-harness -g -a codex
```

어떤 스킬을 받을지 물으면 `setup-web-ui-harness`, `capture-design`, `approve-baseline`, `check-ui` 네 개를 고른다. 프로젝트에서
설치 스킬을 부른다.

```text
$setup-web-ui-harness
```

스크립트로 깔려면 아래처럼 한다.

```bash
node <저장소>/skills/setup-web-ui-harness/scripts/install.mjs . --tool codex --instructions AGENTS.md
```

- 훅: `.codex/hooks.json` 의 `PreToolUse` 에 같은 훅을 건다. 명령이 `git rev-parse --show-toplevel` 로 프로젝트 루트를 찾으므로 프로젝트가 git 저장소여야 한다.
- 처음 한 번 Codex 의 `/hooks` 에서 새 훅을 신뢰해야 돈다.
- 지침 절이 `CLAUDE.md` 에 있으면 `.codex/config.toml` 에 그 파일을 읽게 하는 한 줄이 더해진다.
- 단계 스킬은 `.agents/skills/` 로 복사된다.

### Gemini CLI

```bash
npx skills@latest add tjk1150/web-ui-harness -g -a gemini-cli
```

설치 스킬은 "setup-web-ui-harness 스킬로 설치해 줘"라고 말해 부른다. 스크립트로 깔려면 아래처럼 한다.

```bash
node <저장소>/skills/setup-web-ui-harness/scripts/install.mjs . --tool gemini --instructions AGENTS.md
```

- 훅: `.gemini/settings.json` 의 `BeforeTool` 에 같은 훅을 건다. `GEMINI.md` 와 지침 파일(`AGENTS.md` 나 `CLAUDE.md`)을 함께 읽도록 `context.fileName` 도 더한다.
- 단계 스킬은 `.agents/skills/` 로 복사된다.

### Cursor

```bash
npx skills@latest add tjk1150/web-ui-harness -g -a cursor
```

설치 스킬은 "setup-web-ui-harness 스킬로 설치해 줘"라고 말해 부른다. 스크립트로 깔려면 아래처럼 한다.

```bash
node <저장소>/skills/setup-web-ui-harness/scripts/install.mjs . --tool cursor --instructions AGENTS.md
```

- 지침 파일은 `AGENTS.md` 로 한다. Cursor 는 `AGENTS.md` 를 읽는다.
- **보호 훅이 없다.** Cursor 는 도구를 실행하기 전에 도는 훅이 문서로 확인되지 않아, 설치 스크립트도 훅을 깔지 않고 경고를 낸다. 대신 보호의 나머지 두 겹에 기댄다. `check` 가 승인 기준의 해시를 승인 기록과 대조하고, 승인 명령은 사람의 대화형 터미널에서만 돈다.
- 그래서 Cursor 에서는 승인 기준이나 `ui-harness/config.json` 을 AI 가 고쳐도 쓰는 순간에는 막히지 않는다. 승인 기준은 `check` 가 해시로 잡고, `config.json` 은 커밋 차이로만 드러난다. 변경을 커밋 전에 사람이 살핀다.

여러 도구를 함께 쓰려면 `--tool` 을 여러 번 쓴다. 나중에 도구를 더할 때도 같은 스크립트를 다시 돌린다.

## 처음 쓰기

1. **설정을 채운다.** `ui-harness/config.json` 은 보호 경로라 AI 는 고칠 수 없다. 사람이 직접 고친다.

   | 칸 | 뜻 |
   | --- | --- |
   | `design.url` | 시안 HTML 주소 |
   | `design.states` | 선택. 숨겨진 화면(펼친 메뉴, 대화 상자 같은 것)을 따로 잴 상태 목록. 상태마다 `name` 과 `actions` 를 적는다. 동작은 `{ "click": "<선택자>" }`, `{ "addClass": "<선택자>", "class": "<이름>" }`, `{ "setAttribute": "<선택자>", "name": "<속성>", "value": "<값>" }` 세 가지다. `capture` 는 상태마다 `<시안>.<상태>.json` 을 따로 쓰고, 하나라도 실패하면 아무 기록도 바꾸지 않는다. 설정에서 뺀 상태의 옛 기록은 지운다 |
   | `design.waitMs` | 선택. 시안을 열고 상태 동작을 한 뒤 재기 전에 기다릴 시간(밀리초, 0 이상의 정수, 기본 0). 스크립트가 늦게 시작하는 움직임이 있을 때 적는다 |
   | `screens` | 검사할 앱 화면. 화면마다 `name`, `url`, 볼 너비 목록 `widths` |
   | `specimen.url` | 동작 시험을 돌릴 견본 화면 주소. 앱 화면과 따로 둔다 |
   | `layers.button` | 버튼의 세 층 파일 표: `behavior`(동작), `appearance`(모양), `product`(제품) |

   ```json
   {
     "design": { "url": "http://localhost:4173/design.html" },
     "screens": [{ "name": "home", "url": "http://localhost:5173/", "widths": [375, 1280] }],
     "specimen": { "url": "http://localhost:5173/uih-specimen" },
     "layers": {
       "button": {
         "behavior": ["src/ui/button/button-behavior.tsx"],
         "appearance": ["src/ui/button/button-appearance.css"],
         "product": ["src/ui/button/button.tsx"]
       }
     }
   }
   ```

   견본 화면에는 버튼 크기와 변형마다, 그리고 사용 가능, 네이티브 비활성, 포커스 가능한 비활성, 네이티브가 아닌 요소의 상태마다 버튼이 하나씩 있어야 한다. 빠지면 `견본 부족` 오류가 난다.

2. **시안을 재고 기준을 제안한다.** 시안 서버와 개발 서버를 띄운 뒤 AI 에게 `capture-design` 스킬을 시킨다.

   | 도구 | 부르는 법 |
   | --- | --- |
   | Claude Code | `/web-ui-harness:capture-design` |
   | Codex CLI | `$capture-design` |
   | Gemini CLI, Cursor | "capture-design 스킬로 시안을 재고 기준을 제안해 줘" |

   AI 는 `capture` 로 잰 뒤 `ui-harness/baseline.proposed.json` 을 쓰고 `validate` 가 통과할 때까지 고친다. 잴 수 없는 이미지 영역의 값은 짐작하지 않는다. 사람이 승인하기 전의 제안은 판정에 쓰이지 않는다.

3. **사람이 터미널에서 승인한다.** 프로젝트 루트에서 사람이 자기 터미널로 돌린다.

   ```bash
   node tools/web-ui-harness/cli/index.mjs approve
   ```

   - 대화형 터미널이 아니면 아무것도 쓰지 않고 끝난다. 입력이나 출력을 파이프로 이어도 같다.
   - 제안과 지난 승인 기준의 차이, 계약 계산 결과, 관계 충돌, 판정 없는 이유가 나온다. 관계 충돌이 하나라도 남아 있으면 승인되지 않는다.
   - 화면에 나온 확인 문구를 그대로 입력하면 `baseline.approved.json` 과 `approval.json`(승인한 날, 기준의 해시)이 쓰인다.
   - 기준을 바꾸고 싶을 때도 같은 절차로 사람이 다시 승인한다.

4. **AI 가 기능을 더하고 검사를 돌린다.** 설치가 지침 파일(`CLAUDE.md` 나 `AGENTS.md`)에 넣은 절이 AI 에게 `check-ui` 스킬로 검사하고 오류가 나면 코드를 고치라고 알린다. 사람이나 CI 도 같은 명령을 돌린다.

   ```bash
   npm run uih:check
   ```

   `npm run uih:capture`, `npm run uih:validate` 도 설치가 더한다. 종료 코드 0 이 통과, 1 이 오류다. 오류는 한 번에 모아 보고된다.

## 견본 앱으로 해 보기

`fixtures/button-app/` 는 버튼 견본 앱이다. 좋은 견본 하나와, 좋은 견본에서 한 군데만 바꾼 나쁜 견본 열하나(`specimens/`)가 있다. 시안은
`fixtures/sample-design/` 에 있다. 아래 절차는 설치부터 통과와 오류까지 한 바퀴를 돈다.

견본 앱은 정적 HTML 이라 정적 서버가 필요하다. 아래는 `python3` 의 서버를 쓴다. 서버 둘을 각자 터미널에서 계속 띄워 둔다.

1. 하네스 저장소를 받고, 견본 앱을 담을 빈 프로젝트를 만든다. 저장소와 프로젝트는 같은 폴더 안에 나란히 둔다.

   ```bash
   git clone https://github.com/tjk1150/web-ui-harness.git
   ```

   ```bash
   mkdir demo-app && cd demo-app
   ```

   ```bash
   echo '{"name":"demo-app","private":true,"type":"module"}' > package.json
   ```

2. 하네스를 깐다. 처음에는 미리 보기를 본다.

   ```bash
   node ../web-ui-harness/skills/setup-web-ui-harness/scripts/install.mjs . --dry-run --tool claude --instructions CLAUDE.md
   ```

   ```bash
   node ../web-ui-harness/skills/setup-web-ui-harness/scripts/install.mjs . --tool claude --instructions CLAUDE.md
   ```

3. 견본 앱의 파일을 프로젝트에 복사한다. 좋은 견본의 화면과 층 파일, 그리고 설정이다.

   ```bash
   cp -R ../web-ui-harness/fixtures/button-app/specimens/good/. .
   ```

   ```bash
   cp ../web-ui-harness/fixtures/button-app/config.json ui-harness/config.json
   ```

   설정(`ui-harness/config.json`)은 보호 경로라, 실제 프로젝트에서는 사람이 직접 채운다. 견본에서는 시안 주소가 `localhost:4173`, 앱 화면이 `localhost:5173` 이다.

4. 개발 의존성과 브라우저를 받는다.

   ```bash
   npm install
   ```

   ```bash
   npx playwright install chromium
   ```

5. 서버 둘을 띄운다. 터미널 둘에서 각각 돌리고, 둘 다 `demo-app` 안에서 연다. 앞의 것은 시안을, 뒤의 것은 `demo-app` 의 화면을 낸다.

   ```bash
   python3 -m http.server 4173 --directory ../web-ui-harness/fixtures/sample-design
   ```

   ```bash
   python3 -m http.server 5173
   ```

   `python3` 가 없으면 `npx serve -l 5173 .` 처럼 다른 정적 서버를 쓴다. `serve` 는 `.html` 주소를 확장자 없는 주소로 돌려보내지만 주소가 열리면 같다.

6. 시안을 잰다. 브라우저는 Playwright 로 고른다.

   ```bash
   node tools/web-ui-harness/cli/index.mjs capture http://localhost:4173/design.html --browser playwright
   ```

   출력에 화면 영역(`#screen`), 잰 요소 수, 토큰 수가 나오고 `ui-harness/capture/design.json` 이 쓰인다.

7. 기준 제안을 놓고 형식을 검사한다. 실제 프로젝트에서는 AI 가 `capture-design` 스킬로 쓰는 파일이다. 견본에서는 만들어 둔 것을 복사한다.

   ```bash
   cp ../web-ui-harness/fixtures/button-app/baseline.proposed.json ui-harness/baseline.proposed.json
   ```

   ```bash
   node tools/web-ui-harness/cli/index.mjs validate
   ```

   `기준 제안의 형식과 근거가 맞습니다` 가 나오면 된다.

8. 사람이 승인한다. **대화형 터미널에서 직접** 돌린다.

   ```bash
   node tools/web-ui-harness/cli/index.mjs approve
   ```

   - 계약 계산 결과에 세로 여백 계수 `k_py` 와 판정할 이유가 나오고, 관계 충돌은 없다고 나온다.
   - 판정 없는 이유 하나가 따로 보인다. 관계로 바꿀 수 없어 기록만 되는 이유다.
   - `확인 문구: 승인 xxxxxxxx` 가 나오면 그 문구를 그대로 입력한다. 그러면 `ui-harness/approval.json` 이 생긴다.

9. 검사를 돌린다. 좋은 견본이라 통과한다.

   ```bash
   node tools/web-ui-harness/cli/index.mjs check --browser playwright
   ```

   `검사 통과: 오류 0개` 가 나오고 종료 코드는 0 이다.

10. 나쁜 견본을 덮어 써서 오류를 본다. `size-override` 견본은 버튼 높이를 `style` 로 덮어쓴 것이다.

    ```bash
    cp ../web-ui-harness/fixtures/button-app/specimens/size-override/src/app/home-screen.tsx src/app/home-screen.tsx
    ```

    ```bash
    cp ../web-ui-harness/fixtures/button-app/specimens/size-override/index.html index.html
    ```

    ```bash
    node tools/web-ui-harness/cli/index.mjs check --browser playwright
    ```

    정적 검사가 `uih/no-size-override [CHECK-02]` 를, 렌더 검사가 `버튼 값` 과 `이유의 관계` 를 낸다. 종료 코드는 1 이고, 오류마다 고치는 법이 붙는다. 좋은 견본으로 되돌리면 다시 통과한다.

    ```bash
    cp ../web-ui-harness/fixtures/button-app/specimens/good/src/app/home-screen.tsx src/app/home-screen.tsx
    ```

    ```bash
    cp ../web-ui-harness/fixtures/button-app/specimens/good/index.html index.html
    ```

다른 나쁜 견본으로 다른 규칙도 볼 수 있다. 견본마다 바꾼 파일과 기대하는 규칙은 `fixtures/button-app/specimens.json` 에 적혀 있다.

## 검사가 잡는 것

`check` 는 아래 순서로 돈다. 1, 2단계가 실패하면 뒤 단계는 돌지 않는다. 3~5단계는 서로 막지 않고 모두 돌아 한 번에 보고한다. 오류는
위치, 규칙, 정책 번호, 메시지, 고치는 법을 가진 린트 꼴로 나온다.

1. 승인 해시 대조
2. 계약 계산
3. 정적 검사
4. 렌더 값 검사
5. 동작 시험

### 정적 검사 (ESLint 규칙)

| 규칙 | 잡는 것 | 정책 |
| --- | --- | --- |
| `uih/no-raw-font-size` | 글자 크기를 값(`style`, CSS, `text-[15px]` 같은 임의 값)으로 쓴 곳. 모양 층에서는 승인 기준의 역할 토큰이 아닌 값 | CHECK-01 |
| `uih/no-size-override` | 제품 층 버튼에서 높이, 여백, 글자 크기, 반경을 `style` 이나 클래스로 덮어쓴 것 | CHECK-02 |
| `uih/no-raw-button` | 동작 층 파일 밖의 `<button>`, `role="button"` | CHECK-04 |
| `uih/layer-imports` | 층 사이 import 방향 위반. 앱 코드는 제품 층만, 제품 층은 모양 층과 동작 층만 가져온다 | CHECK-04 |
| `uih/layer-values` | 동작 층의 모양 값, 제품 층의 길이와 색 값 | CHECK-04 |

### 렌더 값 검사

`config.json` 의 화면마다, 화면마다 적은 볼 너비마다 돈다. 길이는 0.5px 안이면 같고, 색은 정확히 같아야 한다.

| 검사 | 잡는 것 | 정책 |
| --- | --- | --- |
| `화면 찾기` | 검사할 화면의 영역 요소를 찾지 못함 | CHECK-05 |
| `역할 있음` | 글자에 가장 가까운 조상의 `data-uih-role` 이 없음 | CHECK-01, CHECK-05 |
| `역할 크기` | 글자 크기나 줄 높이가 그 역할의 승인 값과 다름 | CHECK-01 |
| `이유의 관계` | 승인한 이유의 관계(순서, 단계, 비율, 같음)가 어떤 볼 너비에서 깨짐 | CHECK-01, CHECK-02 |
| `버튼 표시` | 버튼에 `data-uih-part`, `data-uih-size`, `data-uih-variant` 표시가 없음 | CHECK-04 |
| `버튼 값` | 높이, 여백, 반경, 글자, 색이 계약과 다름 | CHECK-02, CHECK-06 |
| `글꼴` | 버튼 글꼴이 승인 기준과 다름 | CHECK-02 |
| `크기 사이 관계` | 크기 변형끼리 관계식이 어긋남 | CHECK-02, REF-01 |

### 동작 시험 (견본 화면)

버튼 자체의 동작을 `config.json` 의 견본 주소에서 시험한다. 시험은 Ariakit 시험을 다시 쓴 것이다(REF-02, REF-03). 빠진 상태가 있으면 `견본 부족` 오류다.

| 번호 | 확인 | 정책 |
| --- | --- | --- |
| B-01 | Enter 로 클릭 처리기가 한 번, Space 는 뗄 때 한 번 불린다 | REF-03 |
| B-02 | 네이티브 버튼의 `type` 기본값이 `button` 이다 | REF-03 |
| B-03 | 네이티브가 아닌 버튼은 `role="button"`, `tabindex="0"` 이고 Tab 으로 닿는다 | REF-03 |
| B-04 | 네이티브 비활성 버튼은 Tab 이 건너뛰고 클릭에 반응이 없다 | REF-03 |
| B-05 | 포커스 가능한 비활성 버튼은 `aria-disabled="true"` 이고 Tab 은 멈추며 Enter, Space, 클릭에 반응이 없다 | REF-03 |
| B-06 | 키보드로 포커스하면 보이는 외곽선이 생긴다 | REF-03 |
| B-07 | Space 를 누른 채 포커스가 떠나면 눌린 표시가 풀린다 | REF-03 |

동작 층은 네이티브 `button` 으로 만들든 `@ariakit/react` 로 만들든 상관없다. 시험을 통과하고 층 규칙을 지키면 된다. 특정 라이브러리를 썼는지는 판정하지 않는다(CHECK-04).

## 보호 (CHECK-03)

AI 가 검사를 통과하려고 승인한 기준을 고치지 못하게 세 겹으로 지킨다.

| 겹 | 막는 것 | 도구별 자리 |
| --- | --- | --- |
| 도구 훅 | 쓰기 도구로 보호 경로에 쓰는 것, 흔한 셸 쓰기(`>`, `tee`, `cp`, `mv`, `rm`, `sed -i`, `dd`, 같은 줄의 `cd` 뒤 쓰기, 링크를 거친 쓰기), `approve` 실행 | Claude Code `PreToolUse`, Codex CLI `PreToolUse`, Gemini CLI `BeforeTool`. Cursor 는 없다 |
| 사람 터미널 승인 | AI 가 승인 기록을 만드는 것 | `approve` 는 대화형 터미널에서만 돈다 |
| 해시 대조와 끄기 주석 무시 | 훅이 없는 도구에서 고친 기준, `eslint-disable` 주석 | `check` 가 승인 기준의 해시를 승인 기록과 견주고, 코드 안의 끄기 주석을 하네스 규칙에 적용하지 않는다 |

보호 경로는 `tools/web-ui-harness/`, `ui-harness/config.json`, `ui-harness/baseline.approved.json`, `ui-harness/approval.json`, 도구별 훅 파일이다.

### 알려진 한계

- 렌더 검사는 `config.json` 에 적힌 화면만 본다. 적지 않은 화면의 어긋남은 정적 검사만 잡는다.
- 대화형 터미널을 흉내 내는 AI 셸에서 훅이 없는 도구(Cursor)를 쓰면 AI 가 승인 명령을 돌릴 수 있다. 이때는 승인 기록의 변경이 커밋 차이로 드러나는 것에 기댄다.
- AI 가 `package.json` 의 검사 명령이나 CI 설정을 고치는 것은 막지 않는다.
- 도구 훅은 셸 글을 읽어 판정한다. 변수(`$F`), 스크립트와 다른 인터프리터(`python -c`, `node -e`), `git checkout`·`git restore`·`patch`, `curl -o`, 압축 풀기, 이름을 바꾼 패키지 스크립트로 하는 쓰기와 승인은 보지 못한다. 이 경우는 해시 대조와 커밋 차이에 기댄다.
- `approve` 의 대화형 터미널 확인은 가짜 터미널(`script`, Python `pty`)로 넘을 수 있다. 훅이 `approve` 를 놓치면 승인 기록의 변경이 커밋 차이로 드러나는 것에 기댄다.
- 승인 해시는 승인 기준만 덮는다. `config.json` 은 도구 훅으로만 지킨다. 훅이 없는 Cursor 에서는 커밋 차이로만 드러난다.
- ego-browser 와 Playwright 의 Chromium 판이 다르면 글꼴 렌더링이 달라질 수 있다.

## 하지 않는 것

- 컴포넌트 묶음. 하네스는 검사만 하고 컴포넌트는 AI 가 만든다.
- 앱(Flutter, 네이티브) 검사. 웹(React, TypeScript)만 검사한다.
- 이미지 시안과 Figma 에서 값 뽑기. 시안은 HTML 주소로 받는다.
- LLM 이 매번 의미를 판정하는 검토. 이유는 관계식으로 바꿔 검사하고, 바꿀 수 없는 이유는 기록만 한다.
- 디자인 개선안 제안과 기준 판 올리기. 기준은 사람이 승인한다.
- 접근성 전체 검사(axe).
- 첫 판에서 버튼 밖 컴포넌트의 동작 시험과 정답지 옮기기. 형식과 엔진은 모든 컴포넌트를 받게 만들었고, 다음 판에서 옮긴다.
- MCP 서버, 대시보드, 스크린샷 비교.

## 라이선스와 Ariakit 출처

Ariakit 정답지는 `ariakit/ariakit` 저장소의 커밋 `9942001` 을 읽고 만들었다. 정답지의 항목마다 출처와 라이선스 칸이 있고,
경로별 라이선스는 `skills/setup-web-ui-harness/assets/tools/web-ui-harness/reference/ariakit/sources.json` 에 있다(REF-02).

- `@ariakit/react` 와 `@ariakit/tailwind` 는 MIT 라이선스다.
- 라이선스 파일이 없거나 독점인 부분(`packages/ariakit-ui`, `examples`, `app` 의 문서와 시험)은 글과 코드를 옮기지 않고, 읽은 사실과 공식을 우리 말과 우리 코드로 다시 썼다. 버튼 동작 시험도 다시 쓴 것이다.

이 저장소는 [MIT 라이선스](LICENSE)다(D-044). Ariakit 의 MIT 부분에서 가져온 것의 저작권 고지는
`skills/setup-web-ui-harness/assets/tools/web-ui-harness/reference/ariakit/LICENSE-ariakit` 에 있다.

## 이 저장소를 고치는 사람용

이 저장소는 하네스 본체와 기획 도구를 함께 담는다.

| 자리 | 담는 것 |
| --- | --- |
| `skills/` | 설치 스킬과 단계 스킬 셋. 엔진 원본은 `skills/setup-web-ui-harness/assets/tools/web-ui-harness/`, 설치 스크립트는 `skills/setup-web-ui-harness/scripts/install.mjs` |
| `.claude-plugin/` | Claude Code 플러그인과 마켓플레이스 정의 |
| `fixtures/` | 합성 시안(`sample-design/`)과 버튼 견본 앱(`button-app/`) |
| `tests/` | 저장소 전체를 보는 시험(`tests/repo/`) |
| `docs/`, `rag/`, `tools/kb/` | 기획 문서, 대화 저장 도구, 문서 검사. 기획 도구이며 프로젝트에 깔리지 않는다 |

```bash
npm test
```

```bash
npm run kb:gate
```

- `npm test` 는 문서 검사 시험, 대화 저장 도구 시험, 엔진과 견본 시험을 차례로 돈다. 엔진 시험은 Playwright Chromium 이 필요하다.
- `npm run kb:gate` 는 정책, 결정, 발견 목록, 스킬 형식을 검사한다. 정책을 확정하기 전에 모두 통과해야 한다.
- 기획 문서는 모두 [docs/README.md](docs/README.md) 목차에 있다. 문서를 새로 만들거나 옮기면 그 목차에 한 줄을 더한다.
- 설계는 [docs/architecture.md](docs/architecture.md), 첫 판 계획은 [docs/plan/first-release.md](docs/plan/first-release.md), 규칙의 근거는 [docs/policy/README.md](docs/policy/README.md) 에 있다.
- 하네스를 적용할 특정 프로젝트의 이름과 시안의 파일 이름, 토큰 이름, 값, 화면 문구는 이 저장소에 적지 않는다. 예시는 일반 이름과 일반 값으로 쓴다.
