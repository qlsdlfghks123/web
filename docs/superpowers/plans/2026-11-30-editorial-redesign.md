# 데이터 기사형 리디자인 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 기능과 `script.js`는 그대로 두고, 화면을 "자료를 모아 쓴 기사 + 계산 도구" 모양으로 바꿔 AI가 만든 사이트처럼 보이지 않게 한다.

**Architecture:**
- `index.html`에서 스킬 키트(`assets/`)와의 연결을 끊고, 섹션 안의 마크업을 기사형으로 정리한다.
- `style.css`를 혼자서 완결되는 파일로 새로 쓴다. 토큰은 shadcn 변수 이름을 쓰고, 컴포넌트는 shadcn 규칙을 순수 CSS로 옮긴 것이며, uiverse 요소는 2~3개만 쓴다.
- 글꼴은 로컬 서브셋 woff로 둔다.

**Tech Stack:**
- 순수 HTML/CSS/JS (빌드 없음)
- Node 24: 검사 스크립트와 정적 서버
- Python fontTools 4.63: 서브셋

**Spec:** `docs/superpowers/specs/2026-11-30-editorial-redesign-design.md`

## Global Constraints

- `script.js`, `data/*.js` 수정 금지.
- `script.js`가 찾는 id, `name`, `data-*` 속성, `.gu-btn`, `.gu-map__area`, `.gu-map__label`, `.history-bar__fill`은 HTML에 그대로 남긴다.
- 외부 URL 금지: 글꼴과 리소스는 모두 프로젝트 안의 로컬 파일로 둔다.
- 사용 도구는 shadcn(규칙을 CSS로 옮김)과 uiverse(CSS 요소 2~3개)뿐이다. 21st, Tailwind, React는 쓰지 않는다.
- 토큰: bg `#f6f3ec`, surface `#fbfaf6`, fg `#1c1b18`, muted-fg `#625d52`, border `#d8d1c3`, primary(벽돌) `#a8361c`, data2 `#46596e`, radius 4px. 그림자 없음.
- 제목과 큰 숫자는 MaruBuri, 본문은 Pretendard. 숫자는 `tabular-nums`.
- h1은 40~48px, 섹션 간격은 80~96px.
- 금지: 그라데이션, 글로우, 네온, 그림자 카드, 알약 배지, 번호 단계, 큰 숫자 띠, 전면 CTA 띠, 3D 이미지, 이모지, 장식용 진입 애니메이션.
- 접근성: label 연결, `aria-live`, `role="status"`, 건너뛰기 링크, `:focus-visible` 링, `prefers-reduced-motion`, 본문 대비 AA를 지킨다.
- 반응형: 320, 390, 768, 1024, 1440px 폭에서 가로 넘침이 없어야 한다.
- `assets/`와 `images/` 파일은 지우지 않는다. 연결만 끊는다.

## Review Focus

1. **결과 세 상태**("0년", "약 N년", "50년 초과")와 입력 오류 상태가 새 스타일에서도 읽히는지. 명조 큰 글씨가 320px 폭에서 줄바꿈으로 깨지지 않아야 한다. → Task 5의 수동 시나리오
2. **JS가 넣는 상태 클래스**(`is-selected`, `is-dimmed`, `is-goal`, `is-overall`, `is-amount`, `is-missing`, `is-down`, `is-ongoing`)와 `data-step` 0~4가 CSS에서 빠지면 지도와 그래프가 말없이 밋밋해진다. → Task 1 검사 스크립트의 클래스 대조
3. **서브셋 글꼴에 없는 글자**(JS가 넣는 문구, `×`, `㎡`, `·`, `–`)가 시스템 글꼴로 섞여 보이는 문제. → Task 3의 글자 누락 검사
4. **키트 JS를 끊은 뒤 숨김으로 남는 요소.** 키트 CSS가 보이게 하던 `data-enter` 같은 요소가 opacity 0으로 남을 수 있다. → Task 5 콘솔 검사와 스크린샷 비교
5. **휴대폰 가로 넘침.** 지도 SVG, 연도별 표, 머리 띠 링크 줄. → Task 1 검사(`scrollWidth`)를 Task 5에서 실행

---

### Task 1: 검사 스크립트

**Files:**
- Create: `<scratchpad>/check.mjs` (프로젝트 밖)

**Interfaces:**
- Produces: `node check.mjs <projectDir>`
  - 모든 항목을 `PASS`/`FAIL` 줄로 출력한다.
  - FAIL이 하나라도 있으면 exit 1.

- [ ] **Step 1: 검사 항목 작성**
  - (a) `script.js`의 `getElementById('x')` 대상 id가 모두 `index.html`에 있다.
  - (b) `index.html`의 class 이름과 `script.js`가 만드는 클래스 이름이 모두 `style.css`에 `.name`으로 있다. `script.js`가 만드는 클래스는 `className`, `class:`, `classList.*`, `'chart__…'` 문자열에서 뽑는다. 예외는 `sr-only`가 아닌 순수 JS 훅뿐이며, 예외 목록은 스크립트 상단에 적는다.
  - (c) `index.html`에 `assets/`, `images/`, `ChatGPT`, `m-enter`, `mo-js`가 없다.
  - (d) `style.css`에 `gradient`, `box-shadow:`(값이 `none` 또는 focus 링 제외), `@import`, `http`가 없다.
  - (e) `style.css`의 `url(...)` 글꼴 파일이 모두 존재한다.
  - (f) `data-step="0"`부터 `"4"`까지의 선택자가 `style.css`에 있다.
- [ ] **Step 2: 지금 상태로 실행 → 실패 확인**
  - 실행: `node check.mjs "C:/기말웹프로젝트"`
  - 기대: (c) FAIL (`assets/` 링크), exit 1

### Task 2: index.html 기사형 마크업

**Files:**
- Modify: `index.html` (전체)

**Interfaces:**
- Consumes: Global Constraints의 보존 목록
- Produces: Task 4가 스타일할 새 클래스
  - `.masthead` (머리 띠)
  - `.article-head`, `.article-head__dek`, `.byline`
  - `.toolbox` (계산 도구 상자, 기존 `.calc-form` + `#resultCard`를 감쌈)
  - `.figure-caption`
  - `.method-prose`, `.formula`
  - `.colophon` (꼬리말)

- [ ] **Step 1: `<head>` 정리**
  - 키트 CSS 6개, 인라인 `<style>` 팔레트, 모션 인라인 스크립트 2개, `backgrounds.js`, 모먼트 preload 3개를 지운다.
  - `<html>`의 `data-type`, `data-radius`, `data-buttons`, `data-motion`과 `site-kind`, `page-type` meta를 지운다.
  - `theme-color`는 `#f6f3ec`로 바꾼다.
  - 글꼴 preload는 Task 3 파일명(`MaruBuri-SemiBold.subset.woff`)으로 바꾼다.
- [ ] **Step 2: 머리 띠**
  - `<header class="masthead">`로 바꾼다. 안에는 건너뛰기 링크, 제목 링크, 섹션 링크 5개를 둔다.
  - `.mark`, `.nav__actions`, `.nav__toggle`은 지운다.
- [ ] **Step 3: 기사 머리 + 도구 상자**
  - 히어로를 다음 순서로 바꾼다.
    - `<header class="article-head">`: h1, 리드 문단(`.article-head__dek`), `.byline`
    - 바이라인 문구: `기말 웹 프로젝트 · 자료: 국토교통부 실거래가, 한국부동산원 R-ONE · 기준일 2026-11-26`
    - 그 아래 `<div class="toolbox">` 하나에 `#calcForm`과 `#resultCard`를 넣는다.
  - 결과 카드의 `.result-card__art` 블록(`data-state-art` 슬롯 4개와 img)을 지운다.
  - `result-card__eyebrow`는 그대로 둔다. 알약 모양은 CSS에서 없앤다.
  - 폼과 결과 내부의 id와 구조는 그대로 둔다.
- [ ] **Step 4: 구별, 연도별, 임기별 섹션**
  - 마크업은 유지한다.
  - `#guSource`는 `.gu-map` 안의 `#guLegend` 바로 뒤로 옮기고 `figure-caption` 클래스를 더한다(id 유지).
  - `#chart` figure 뒤에 `<p class="figure-caption">`을 둔다. 문구: `계산 결과로 그린 추정치이며 실제 가격 전망이 아닙니다.`
- [ ] **Step 5: 계산 방식**
  - `.method-steps`와 `.method-stats`(`data-moment` 포함)를 지운다.
  - `<div class="method-prose">`에 문단 2~3개와 `<p class="formula">` 두 줄을 넣는다.
    - `다음 해 집값 = 올해 집값 × (1 + 상승률)`
    - `다음 해 자산 = 올해 자산 × (1 + 수익률) + 월 저축액 × 12`
  - 문단 내용은 기존 4단계와 숫자 3개(최대 50년, 12개월, 기본 상승률 3%)를 빠짐없이 문장으로 옮긴다.
  - `.disclaimer`는 유지한다.
- [ ] **Step 6: 꼬리말**
  - `footer.closing`을 `<footer class="colophon">`로 바꾼다.
  - 내용: 제목, 만든 사람 줄 `기말 웹 프로젝트, 2026`, 출처 두 줄(국토부 실거래가, 한국부동산원 R-ONE), 면책 한 줄, `<a href="#top">맨 위로</a>`
  - `#close-h` 띠와 버튼은 지운다.
- [ ] **Step 7: 검사 실행**
  - 실행: `node check.mjs "C:/기말웹프로젝트"`
  - 기대: (a) PASS, (c) PASS. (b)와 (e)는 Task 4 전이라 FAIL이어도 된다.

### Task 3: 글꼴 받기와 서브셋

**Files:**
- Create: `fonts/MaruBuri-Regular.subset.woff`, `fonts/MaruBuri-SemiBold.subset.woff`, `fonts/Pretendard-Regular.subset.woff`, `fonts/Pretendard-Medium.subset.woff`
- Create: `<scratchpad>/fonts-src/` (원본 4개), `<scratchpad>/subset.mjs`
- Modify: `fonts/LICENSE.txt` (MaruBuri OFL 고지 추가)

**Interfaces:**
- Produces: 위 4개 파일명. Task 4의 `@font-face`가 이 이름을 쓴다.
  - font-family `"MaruBuri"`: 400, 600
  - font-family `"Pretendard"`: 400, 500

- [ ] **Step 1: 원본 받기** (사용자 승인 완료)
  - `https://hangeul.pstatic.net/hangeul_static/webfont/MaruBuri/MaruBuri-Regular.woff2`
  - `https://hangeul.pstatic.net/hangeul_static/webfont/MaruBuri/MaruBuri-SemiBold.woff2`
  - `https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/woff2/Pretendard-Regular.woff2`
  - `https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/woff2/Pretendard-Medium.woff2`
  - 위 4개를 `fonts-src/`에 받는다.
  - 기대 크기: 433776, 466108, 765892, 778432 바이트
- [ ] **Step 2: 글자 목록 만들기**
  - `subset.mjs`가 `index.html`, `script.js`, `data/*.js`의 모든 문자를 모은다.
  - 여기에 ASCII 0x20–0x7E와 `×·–—…㎡%₩'"`를 더해 `chars.txt`로 쓴다.
- [ ] **Step 3: 서브셋**
  - 원본마다 `python -m fontTools.subset <src> --text-file=chars.txt --flavor=woff --layout-features='*' --output-file=fonts/<name>.subset.woff`
- [ ] **Step 4: 누락 검사**
  - `python -I`로 실행하는 fontTools 스크립트로 각 출력 파일의 cmap에 `chars.txt`의 모든 글자가 있는지 확인한다.
  - 기대: 누락 0. 원본에 없는 글자는 목록으로 출력한다.
- [ ] **Step 5: 라이선스**
  - `fonts/LICENSE.txt`에 MaruBuri 저작권 줄과 SIL OFL 1.1 고지를 덧붙인다.
  - 기존 `Pretendard-*.subset.woff2` 파일은 지우지 않는다. 참조만 끊는다.

### Task 4: style.css 새로 쓰기

**Files:**
- Modify: `style.css` (전체 교체)

**Interfaces:**
- Consumes: Task 2의 클래스, Task 3의 글꼴 파일, 기존 `style.css`의 섹션별 규칙. 지도, 그래프, 표, 시뮬레이션 레이아웃은 기존 규칙을 출발점으로 하고 색과 글꼴만 새 토큰으로 바꾼다.

파일 안의 순서는 다음과 같다.

- [ ] **Step 1: 기초**
  - `@font-face` 4개 (`font-display: swap`)
  - `:root` 토큰
    - 색: `--background`, `--card`, `--foreground`, `--muted-foreground`, `--border`, `--input`, `--ring`, `--primary`, `--primary-foreground`, `--data-2`
    - 지도: `--map-0`~`--map-4` (종이색에서 벽돌색 순차)
    - 모양과 글꼴: `--radius: 4px`, `--font-serif`, `--font-sans`
  - reset, `body`(배경 종이색, `word-break: keep-all`)
  - `.sr-only`, `.skip-link`
  - `.wrap` (max 1120px, 좌우 24px, 1024px 이상에서 40px)
  - `.grid`와 HTML에 남은 `span-*` / `start-*`만 정의
- [ ] **Step 2: shadcn 컴포넌트를 CSS로 옮기기**
  - `.btn`: 높이 40, 패딩 0 16, radius, 500, `:focus-visible` = `outline 2px var(--ring) offset 2px`
  - `.btn--primary`: 먹색 바탕
  - `.btn--secondary`: 테두리
  - `.link`
  - 폼 요소: `input[type=text|search]`, `select`, radio, `input[type=range]` (높이 40, 1px `--input` 테두리, `aria-invalid="true"`일 때 벽돌색 테두리)
  - `.field__*`
  - 표: `table`, `th`, `td` (가는 가로선만, 숫자 열 오른쪽 정렬)
  - uiverse에서 고른 2~3개(버튼 누름, 슬라이더 손잡이, `.gu-basis` 세그먼트 라디오)는 이 절에 넣고 원본 URL과 작성자를 주석으로 남긴다.
- [ ] **Step 3: 머리 띠, 기사 머리, 도구 상자, 결과 카드**
  - `.masthead`: sticky, 종이색, 아래 1px 선. 767px 이하에서는 링크 줄을 `overflow-x: auto`.
  - `.article-head h1`: serif 600, `clamp(32px, 2.4vw + 14px, 46px)`
  - `.byline`: 14px, 보조색, 위아래 가는 선
  - `.toolbox`: 1px 테두리, `--card` 바탕, 1024px 이상에서 2열(폼 | 결과)이고 가운데 세로선
  - `#resultTitle`, `#resultYear`: serif, `result-card__num` / `__unit` / `__pre` 포함, `#resultCard[data-state]`별 색
  - `.result-card__eyebrow`: 작은 라벨, 알약 모양 없음
- [ ] **Step 4: 구별, 연도별, 임기별, 계산 방식, 꼬리말**
  - 기존 규칙을 옮기면서 색은 토큰으로 바꾼다.
  - `data-step` 0~4는 `--map-*`
  - 그래프 선 색은 Spec 5.2를 따른다.
  - `.history-bar__fill.is-down`는 `--data-2`
  - `.formula`는 serif, 왼쪽 2px 벽돌색 선
  - `.figure-caption`은 14px 보조색 (기존 커밋에서 정한 "작은 글자는 14px" 유지)
  - `.colophon`은 위 1px 선, 작은 글씨 2열(768px 이상)
  - 마지막에 `prefers-reduced-motion` 블록
- [ ] **Step 5: 검사 실행**
  - 실행: `node check.mjs "C:/기말웹프로젝트"`
  - 기대: 모든 항목 PASS, exit 0

### Task 5: 브라우저 확인

**Files:** 없음 (확인만)

- [ ] **Step 1: 서버 열기**
  - `.claude/launch.json`의 `home-calc`로 미리보기를 연다(포트 5173).
  - 기대: 콘솔 오류 0, 404 요청 0
- [ ] **Step 2: 흐름 확인** (각 단계 후 화면 텍스트로 확인)
  - 자산 30000 / 월 150 / 목표 90000: "약 N년"과 연도 표시, 표와 그래프 채워짐
  - 자산 100000 / 목표 90000: "0년" 상태
  - 월 1 / 목표 9999999: "50년 초과" 상태
  - 빈 칸으로 계산: 오류 문구 표시, 벽돌색 테두리
  - 초기화
  - 구 검색 "마포", 정렬 3종, 가격 기준 전환, 지도 클릭, 상세 표시, 목표 가격 적용
  - 슬라이더 이동, 비교 문구 표시, 되돌리기
  - 임기별 상승률 적용
- [ ] **Step 3: 넘침과 키보드**
  - 390, 768, 1440 폭에서 `document.documentElement.scrollWidth <= innerWidth`
  - Tab으로 폼, 구 목록, 슬라이더, 적용 버튼에 닿을 때 포커스 링이 보인다.
- [ ] **Step 4: 화면 비교**
  - 390, 768, 1440 스크린샷을 찍어 `shots/`의 이전 화면과 비교한다.
  - Global Constraints의 금지 목록이 남아 있지 않은지 눈으로 확인한다.
- [ ] **Step 5: 커밋**
  - 사용자에게 확인한 뒤에만 커밋한다.
  - 현재 `main`이므로 `redesign/editorial` 브랜치를 먼저 만든다.
  - 커밋 대상: spec, plan, `index.html`, `style.css`, `fonts/`
