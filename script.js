/*
  내 집 마련 기간 계산기 - 핵심 기능 (직접 작성)
  계산, 검증, 렌더링, 저장은 모두 이 파일의 함수가 처리합니다.
  assets/ 폴더의 스킬 키트 스크립트는 화면 연출(호버, 진입 모션)에만 쓰입니다.
*/
'use strict';

// ===== 상수 =====
const MAX_YEARS = 50;                          // 최대 계산 기간(년)
const STORAGE_KEY = 'homeCalc.lastInput';      // localStorage 저장 키
const BASE_YEAR = new Date().getFullYear();    // 계산 기준 연도(올해). 1년차 = 내년
let lastCalcRaw = null;                        // 마지막으로 계산한 입력값(글자 그대로). 바뀌었는지 비교용

// 입력 칸 정보: id, 오류 문구에 쓸 이름(을/은 조사 포함), 필수 여부
const FIELDS = [
  { id: 'currentAsset', obj: '현재 보유 자산을', subj: '현재 보유 자산은', required: true },
  { id: 'monthlySaving', obj: '월 저축액을', subj: '월 저축액은', required: true },
  { id: 'targetPrice', obj: '목표 주택 가격을', subj: '목표 주택 가격은', required: true },
  { id: 'loanAmount', obj: '대출 가능 금액을', subj: '대출 가능 금액은', required: false },
  { id: 'riseRate', obj: '연 주택 가격 상승률을', subj: '연 주택 가격 상승률은', required: true, max: 100 },
  { id: 'returnRate', obj: '연 저축 수익률을', subj: '연 저축 수익률은', required: true, max: 100 }
];

// ===== 1. 입력 검증 =====

// 입력 문자열을 숫자로 바꿉니다. 빈 값이면 null, 숫자가 아니면 NaN을 돌려줍니다.
function parseNumber(text) {
  const cleaned = text.trim().replace(/,/g, '');   // 앞뒤 공백과 천 단위 쉼표 제거
  if (cleaned === '') return null;                 // 분기: 빈 값
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return NaN; // 분기: 숫자 형식이 아님
  return Number(cleaned);
}

// 한 칸의 값을 검사해 오류 문구를 돌려줍니다. 문제가 없으면 빈 문자열입니다.
function getFieldError(field, value) {
  if (value === null) {
    return field.required ? field.obj + ' 입력하세요.' : '';   // 선택 항목은 빈 값 허용
  }
  if (Number.isNaN(value)) return field.subj + ' 숫자로 입력하세요. 예: 5,000';
  if (value < 0) return field.subj + ' 0 이상으로 입력하세요.';
  if (field.max !== undefined && value > field.max) return field.subj + ' ' + field.max + ' 이하로 입력하세요. 예: 3';
  if (field.id === 'targetPrice' && value <= 0) return '목표 주택 가격은 0보다 크게 입력하세요.';
  return '';
}

// 칸 아래에 오류 문구를 보이고 aria-invalid로 칸과 오류를 연결합니다.
function showFieldError(input, message) {
  const error = document.getElementById(input.id + '-err');
  input.setAttribute('aria-invalid', 'true');
  error.textContent = message;
  error.hidden = false;
}

// 칸의 오류 표시를 지웁니다.
function clearFieldError(input) {
  const error = document.getElementById(input.id + '-err');
  input.removeAttribute('aria-invalid');
  error.textContent = '';
  error.hidden = true;
}

// 모든 입력을 검사합니다. 결과: { isValid, values, raw, errorCount, firstInvalid }
function validateInputs() {
  const values = {};
  const raw = {};
  let errorCount = 0;
  let firstInvalid = null;

  FIELDS.forEach(function (field) {
    const input = document.getElementById(field.id);
    const value = parseNumber(input.value);
    const message = getFieldError(field, value);
    raw[field.id] = input.value.trim();
    clearFieldError(input);

    if (message) {                       // 분기: 오류가 있는 칸
      showFieldError(input, message);
      errorCount += 1;
      if (!firstInvalid) firstInvalid = input;
    } else {                             // 분기: 통과한 칸 (선택 항목 빈 값은 0)
      values[field.id] = value === null ? 0 : value;
    }
  });

  return { isValid: errorCount === 0, values: values, raw: raw, errorCount: errorCount, firstInvalid: firstInvalid };
}

// ===== 1-2. 입력 보조: 천 단위 콤마, 한글 단위 안내 =====

// 금액 입력 칸 id 목록 (만원 단위)
const MONEY_FIELDS = ['currentAsset', 'monthlySaving', 'targetPrice', 'loanAmount'];

// 숫자 글자에 천 단위 콤마를 넣습니다. 예: "1234567.5" → "1,234,567.5"
function addCommas(text) {
  const parts = text.split('.');
  const sign = parts[0].startsWith('-') ? '-' : '';
  const digits = parts[0].replace('-', '');
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return sign + grouped + (parts.length > 1 ? '.' + parts[1] : '');
}

// 입력 중인 금액 칸에 콤마를 넣고, 커서가 같은 숫자 뒤에 머물도록 위치를 되돌립니다.
function formatAmountInput(input) {
  const raw = input.value;
  if (!/^-?[\d,]*(\.\d*)?$/.test(raw)) return;        // 분기: 숫자가 아닌 글자가 섞이면 그대로 둠(검증에서 안내)
  const caret = input.selectionStart;
  const digitsBefore = raw.slice(0, caret).replace(/,/g, '').length;
  const formatted = addCommas(raw.replace(/,/g, ''));
  input.value = formatted;

  let pos = 0;
  let count = 0;
  while (pos < formatted.length && count < digitsBefore) {
    if (formatted[pos] !== ',') count += 1;             // 콤마를 뺀 글자 수로 커서 위치를 셉니다
    pos += 1;
  }
  input.setSelectionRange(pos, pos);
}

// 금액 칸 아래에 "3억 2,000만원"처럼 한글 단위를 보여 줍니다. 비어 있으면 기본 안내로 되돌립니다.
function updateAmountHint(input) {
  const hint = document.getElementById(input.id + '-hint');
  const value = parseNumber(input.value);
  if (value === null || Number.isNaN(value) || value < 0) {
    hint.textContent = hint.dataset.default;            // 분기: 빈 값이나 잘못된 값
    hint.classList.remove('is-amount');
    return;
  }
  hint.textContent = formatMoney(value);
  hint.classList.add('is-amount');
}

// 코드에서 칸 값을 바꿀 때 사용합니다. 금액이면 콤마와 한글 단위까지 함께 갱신합니다.
function setFieldValue(id, value) {
  const input = document.getElementById(id);
  const text = String(value);
  input.value = MONEY_FIELDS.includes(id) ? addCommas(text.replace(/,/g, '')) : text;
  if (MONEY_FIELDS.includes(id)) updateAmountHint(input);
}

// 모든 금액 칸의 한글 단위 안내를 다시 그립니다. (복원, 초기화 뒤)
function refreshAmountHints() {
  MONEY_FIELDS.forEach(function (id) {
    updateAmountHint(document.getElementById(id));
  });
}

// 칸에 입력할 때마다: 금액 칸은 콤마와 한글 단위를 갱신하고, 오류가 고쳐졌으면 바로 지웁니다.
function handleFieldInput(event) {
  const input = event.target;
  const field = FIELDS.find(function (f) { return f.id === input.id; });
  if (!field) return;
  if (MONEY_FIELDS.includes(input.id)) {
    formatAmountInput(input);
    updateAmountHint(input);
  }
  if (input.getAttribute('aria-invalid') === 'true' && getFieldError(field, parseNumber(input.value)) === '') {
    clearFieldError(input);                             // 분기: 오류였던 칸이 올바른 값이 됨
  }
  if (lastCalcRaw) markResultFresh(isSameAsLastCalc()); // 분기: 이미 결과가 있으면 최신 여부 표시
}

// ===== 2. 계산 =====

// 연 단위로 반복하며 목표 달성 연도를 찾습니다. 결과: { status, years, price, asset, loan, rows }
function calculateYears(values) {
  const rise = values.riseRate / 100;
  const rate = values.returnRate / 100;
  const loan = values.loanAmount;
  let price = values.targetPrice;
  let asset = values.currentAsset;
  const rows = [];

  // 분기: 시작 시점에 이미 달성
  if (asset + loan >= price) {
    return { status: 'already', years: 0, price: price, asset: asset, loan: loan, rows: rows };
  }

  for (let year = 1; year <= MAX_YEARS; year++) {
    price = price * (1 + rise);                              // 주택 가격 상승
    asset = asset * (1 + rate) + values.monthlySaving * 12;   // 수익률 적용 후 1년치 저축 더하기
    const shortage = Math.max(0, price - (asset + loan));
    rows.push({ year: year, price: price, asset: asset, shortage: shortage });

    // 분기: 자산 + 대출 가능 금액이 주택 가격 이상이면 그 해로 확정
    if (asset + loan >= price) {
      return { status: 'achieved', years: year, price: price, asset: asset, loan: loan, rows: rows };
    }
  }
  // 분기: 50년 안에 달성하지 못함
  return { status: 'impossible', years: null, price: price, asset: asset, loan: loan, rows: rows };
}

// 만원 단위 금액을 "3억 2,000만원" 형태의 글자로 바꿉니다.
function formatMoney(manwon) {
  const total = Math.round(manwon);
  const eok = Math.floor(total / 10000);
  const man = total % 10000;
  if (total === 0) return '0원';
  if (eok === 0) return man.toLocaleString('ko-KR') + '만원';   // 1억 미만
  if (man === 0) return eok.toLocaleString('ko-KR') + '억원';    // 딱 떨어지는 억
  return eok.toLocaleString('ko-KR') + '억 ' + man.toLocaleString('ko-KR') + '만원';
}

// ===== 3. 결과 표시 =====

// 결과 상태별 안내 문구를 만듭니다. (status: 위 한 줄, when: 달성 연도 줄, basis: 명세 기준 시점)
function getResultMessage(result) {
  if (result.status === 'already') {
    return { status: '이미 목표 금액을 보유하고 있습니다', when: BASE_YEAR + '년 현재 바로 구매 가능',
      basis: BASE_YEAR + '년 현재 기준',
      text: '지금 자산과 대출 가능 금액만으로 목표 주택을 살 수 있습니다. 소요 기간은 0년입니다.' };
  }
  if (result.status === 'achieved') {
    const goalYear = BASE_YEAR + result.years;
    return { status: '목표까지 예상 소요 기간', when: goalYear + '년 목표 달성 예상',
      basis: goalYear + '년 기준 (' + result.years + '년 뒤)',
      text: '' };                                      // 달성 연도 줄과 같은 내용이라 설명 문장은 생략
  }
  const gap = result.price - (result.asset + result.loan);
  return { status: MAX_YEARS + '년 안에 달성하기 어렵습니다', when: (BASE_YEAR + MAX_YEARS) + '년까지 달성하지 못함',
    basis: (BASE_YEAR + MAX_YEARS) + '년 기준 (' + MAX_YEARS + '년 뒤)',
    text: MAX_YEARS + '년 뒤에도 ' + formatMoney(gap) + '이 부족합니다. 월 저축액을 늘리거나 목표 주택 가격을 조정해 다시 계산해 보세요.' };
}

// 소요 기간을 "약 18년"처럼 숫자를 크게 그립니다. 글자만 넣으므로 HTML 삽입 위험이 없습니다.
function renderYearsFigure(result) {
  const el = document.getElementById('resultTitle');
  const parts = { already: ['', '0', '년'], achieved: ['약 ', String(result.years), '년'], impossible: ['', String(MAX_YEARS), '년 초과'] };
  const texts = parts[result.status];
  const classes = ['result-card__pre', 'result-card__num', 'result-card__unit'];
  el.replaceChildren();
  texts.forEach(function (text, i) {
    if (!text) return;                                 // 분기: "약"이 없는 상태
    const span = document.createElement('span');
    span.className = classes[i];
    span.textContent = text;
    el.appendChild(span);
  });
  el.hidden = false;
}

// 목표 시점의 금액 명세(주택 가격, 자산, 대출, 구매 가능 금액, 여유 또는 부족)를 채웁니다.
function renderStatement(result, basisText) {
  const budget = result.asset + result.loan;
  const gap = budget - result.price;
  document.getElementById('resultBasis').textContent = basisText;
  document.getElementById('factPrice').textContent = formatMoney(result.price);
  document.getElementById('factAsset').textContent = formatMoney(result.asset);
  document.getElementById('factLoan').textContent = formatMoney(result.loan);
  document.getElementById('factBudget').textContent = formatMoney(budget);
  document.getElementById('factGapLabel').textContent = gap >= 0 ? '여유 금액' : '부족 금액';
  document.getElementById('factGap').textContent = (gap >= 0 ? '+' : '−') + formatMoney(Math.abs(gap));
  document.getElementById('resultFacts').hidden = false;
}

// 결과 상태에 맞는 그림 하나만 보이게 합니다. (empty, already, achieved, impossible)
function showStateArt(state) {
  document.querySelectorAll('[data-state-art]').forEach(function (slot) {
    slot.hidden = slot.dataset.stateArt !== state;
  });
}

// 계산 결과를 결과 카드에 표시합니다. live가 false면(슬라이더를 끄는 중) 읽어 주기와 모션을 잠시 멈춥니다.
function renderResult(result, live) {
  const card = document.getElementById('resultCard');
  const message = getResultMessage(result);

  document.getElementById('resultBody').setAttribute('aria-live', live === false ? 'off' : 'polite');
  card.dataset.state = result.status;
  showStateArt(result.status);
  document.getElementById('resultLabel').textContent = message.status;
  renderYearsFigure(result);
  document.getElementById('resultYear').textContent = message.when;
  document.getElementById('resultYear').hidden = false;
  document.getElementById('resultText').textContent = message.text;
  document.getElementById('resultText').hidden = message.text === '';
  renderStatement(result, message.basis);
  document.getElementById('resultActions').hidden = false;

  if (live !== false) playResultUpdate();
}

// 결과가 바뀔 때 결과 글자를 한 번 부드럽게 나타냅니다. 모션 감소 설정이면 건너뜁니다.
function playResultUpdate() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;                                  // 분기: 사용자가 움직임 줄이기를 켬
  document.getElementById('resultBody').animate(
    [{ opacity: 0.35, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
    { duration: 320, easing: 'cubic-bezier(.22, 1, .36, 1)' }
  );
}

// 지금(올해) 기준 달성률과 부족 금액을 보여 줍니다. 달성률 = (현재 자산 + 대출 가능 금액) ÷ 목표 주택 가격
function renderProgress(values) {
  const budget = values.currentAsset + values.loanAmount;
  const ratio = Math.min(1, budget / values.targetPrice);
  const percent = ratio * 100;
  const text = percent >= 100 ? '100%' : percent < 1 ? percent.toFixed(1) + '%' : Math.floor(percent) + '%';
  const gap = values.targetPrice - budget;
  document.getElementById('progressRate').textContent = text;
  document.getElementById('progressFill').style.width = (ratio * 100).toFixed(1) + '%';
  document.getElementById('progressGap').textContent = gap > 0
    ? '지금 부족한 금액 ' + formatMoney(gap) + ' (목표 ' + formatMoney(values.targetPrice) + ' 중 ' + formatMoney(budget) + ' 확보)'
    : '지금 자산과 대출 가능 금액으로 목표 가격을 모두 마련했습니다.';
  document.getElementById('resultProgress').hidden = false;
}

// 결과가 지금 입력값 기준인지(최신) 이전 입력값 기준인지 알려 줍니다.
function markResultFresh(isFresh) {
  const card = document.getElementById('resultCard');
  const note = document.getElementById('resultFreshness');
  card.dataset.stale = String(!isFresh);
  note.textContent = isFresh ? '지금 입력값 기준의 결과입니다' : '입력값이 바뀌었습니다. 계산하기를 누르면 결과가 갱신됩니다';
  note.hidden = false;
}

// 입력칸의 지금 값이 마지막으로 계산한 값과 같은지 확인합니다.
function isSameAsLastCalc() {
  if (!lastCalcRaw) return true;
  return FIELDS.every(function (field) {
    return document.getElementById(field.id).value.trim() === lastCalcRaw[field.id];
  });
}

// 결과 카드를 처음 상태로 되돌립니다.
function renderEmptyResult() {
  const card = document.getElementById('resultCard');
  card.dataset.state = 'empty';
  showStateArt('empty');
  document.getElementById('resultLabel').textContent = '값을 입력하면 목표까지 걸리는 기간을 보여 드립니다';
  document.getElementById('resultTitle').hidden = true;
  document.getElementById('resultYear').hidden = true;
  document.getElementById('resultText').textContent = '현재 자산, 월 저축액, 목표 주택 가격을 넣고 계산하기를 누르세요.';
  document.getElementById('resultText').hidden = false;
  document.getElementById('resultFacts').hidden = true;
  document.getElementById('resultProgress').hidden = true;
  document.getElementById('resultFreshness').hidden = true;
  card.dataset.stale = 'false';
  lastCalcRaw = null;
  document.getElementById('resultActions').hidden = true;
}

// 표에 안내 문구 한 줄만 넣습니다. (계산 전, 이미 달성)
function renderTableMessage(text) {
  const body = document.getElementById('yearTableBody');
  const row = document.createElement('tr');
  const cell = document.createElement('td');
  row.className = 'year-table__empty';
  cell.colSpan = 5;
  cell.textContent = text;
  row.appendChild(cell);
  body.replaceChildren(row);
}

// 연도별 표를 그립니다. 달성 연도까지만(달성 불가면 50년 전체) 보여 줍니다.
function renderYearTable(result) {
  const body = document.getElementById('yearTableBody');
  if (result.rows.length === 0) {                     // 분기: 시작 시점에 이미 달성
    renderTableMessage('시작 시점에 이미 목표 금액을 보유하고 있어 0년입니다. 표로 보여 줄 연도가 없습니다.');
    return;
  }
  const lastYear = result.rows[result.rows.length - 1].year;
  const fragment = document.createDocumentFragment();

  result.rows.forEach(function (row) {
    const tr = document.createElement('tr');
    const isGoal = result.status === 'achieved' && row.year === lastYear;
    const cells = [formatMoney(row.price), formatMoney(row.asset), formatMoney(row.asset + result.loan),
      isGoal ? '없음 (달성)' : formatMoney(row.shortage)];
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = row.year + '년차 (' + (BASE_YEAR + row.year) + ')';
    tr.appendChild(th);
    cells.forEach(function (text) {
      const td = document.createElement('td');
      td.textContent = text;
      tr.appendChild(td);
    });
    if (isGoal) tr.className = 'is-goal';               // 달성한 해 강조 (글자로도 "달성" 표시)
    fragment.appendChild(tr);
  });
  body.replaceChildren(fragment);
}

// ===== 3-2. 연도별 추이 선 그래프 (SVG를 직접 그림, 라이브러리 없음) =====

const SVG_NS = 'http://www.w3.org/2000/svg';
let lastChart = null;                                  // 창 크기가 바뀌면 다시 그리기 위해 마지막 데이터 보관

// 그래프에 쓸 점 목록을 만듭니다. 0년차(현재) + 계산된 연도들
function buildChartSeries(result, values) {
  const start = { year: 0, price: values.targetPrice, asset: values.currentAsset };
  return [start].concat(result.rows).map(function (row) {
    return { year: row.year, price: row.price, asset: row.asset, budget: row.asset + result.loan };
  });
}

// 축 눈금 간격을 1, 2, 5 × 10ⁿ 형태의 보기 좋은 값으로 고릅니다.
function getNiceStep(max, count) {
  const rough = max / count;
  const power = Math.pow(10, Math.floor(Math.log10(rough)));
  const steps = [1, 2, 5, 10].map(function (k) { return k * power; });
  return steps.find(function (s) { return s >= rough; });
}

// 축 글자: 1억 이상은 "12억", 미만은 "5,000만"
function formatAxisMoney(manwon) {
  if (manwon >= 10000) return (Math.round(manwon / 1000) / 10).toLocaleString('ko-KR') + '억';
  return Math.round(manwon).toLocaleString('ko-KR') + '만';
}

// SVG 요소 하나를 속성과 함께 만듭니다.
function createSvgEl(tag, attrs, text) {
  const el = document.createElementNS(SVG_NS, tag);
  Object.keys(attrs).forEach(function (key) { el.setAttribute(key, attrs[key]); });
  if (text !== undefined) el.textContent = text;
  return el;
}

// 그래프 크기와 좌표 변환 함수를 만듭니다. 목표 지점이 오른쪽 끝에 붙지 않도록 x축 끝에 여유를 둡니다.
function getChartFrame(seriesList, width) {
  const height = width < 520 ? 260 : 340;
  const pad = { left: 56, right: 24, top: 20, bottom: 52 };
  const lastYear = Math.max(1, Math.max.apply(null, seriesList.map(function (s) { return s[s.length - 1].year; })));
  const endYear = lastYear + Math.max(1, Math.round(lastYear * 0.1));
  const all = [].concat.apply([], seriesList);
  const maxValue = Math.max.apply(null, all.map(function (p) { return Math.max(p.price, p.budget); }));
  const step = getNiceStep(maxValue, 4);
  const top = Math.ceil((maxValue * 1.08) / step) * step;   // 위쪽에도 글자 자리를 조금 남김
  return {
    width: width, height: height, pad: pad, step: step, top: top, lastYear: lastYear, endYear: endYear,
    x: function (year) { return pad.left + (year / endYear) * (width - pad.left - pad.right); },
    y: function (value) { return pad.top + (1 - value / top) * (height - pad.top - pad.bottom); }
  };
}

// 가로 눈금선·금액, 아래쪽 "10년 / 2036" 두 줄 연도 글자를 그립니다.
function drawChartAxes(svg, f) {
  for (let v = 0; v <= f.top; v += f.step) {
    svg.appendChild(createSvgEl('line', { class: 'chart__grid', x1: f.pad.left, x2: f.width - f.pad.right, y1: f.y(v), y2: f.y(v) }));
    svg.appendChild(createSvgEl('text', { class: 'chart__tick', x: f.pad.left - 10, y: f.y(v), 'text-anchor': 'end', 'dominant-baseline': 'middle' }, v === 0 ? '0' : formatAxisMoney(v)));
  }
  const every = f.lastYear <= 10 ? (f.width < 520 ? 2 : 1) : f.lastYear <= 25 ? 5 : 10;
  for (let year = 0; year <= f.lastYear; year += every) {
    const label = createSvgEl('text', { class: 'chart__tick', x: f.x(year), y: f.height - 30, 'text-anchor': 'middle' });
    label.appendChild(createSvgEl('tspan', { x: f.x(year) }, year === 0 ? '현재' : year + '년'));
    label.appendChild(createSvgEl('tspan', { class: 'chart__tick-sub', x: f.x(year), dy: 17 }, String(BASE_YEAR + year)));
    svg.appendChild(label);
  }
}

// 점 목록의 한 값(price, budget, asset)을 선으로 그립니다.
function drawChartLine(svg, f, series, key, className) {
  const d = series.map(function (p, i) {
    return (i === 0 ? 'M' : 'L') + f.x(p.year).toFixed(1) + ' ' + f.y(p[key]).toFixed(1);
  }).join('');
  svg.appendChild(createSvgEl('path', { class: 'chart__line ' + className, d: d }));
}

// 주택 가격 선과 구매 가능 금액 선 사이(부족 구간)를 옅게 칠합니다.
function drawShortfallArea(svg, f, series) {
  const top = series.map(function (p) { return f.x(p.year).toFixed(1) + ',' + f.y(p.price).toFixed(1); });
  const bottom = series.slice().reverse().map(function (p) { return f.x(p.year).toFixed(1) + ',' + f.y(Math.min(p.budget, p.price)).toFixed(1); });
  svg.appendChild(createSvgEl('polygon', { class: 'chart__gap', points: top.concat(bottom).join(' ') }));
}

// 글자 폭을 대략 계산합니다. (한글 약 14px, 숫자·기호 약 8px)
function estimateTextWidth(text) {
  return [...text].reduce(function (sum, ch) { return sum + (/[가-힣]/.test(ch) ? 14 : 8); }, 0);
}

// 목표 달성 지점: 수직선 + 링 마커 + 연도·기간·가격 글자. variant 'base'는 기준 조건(회색 점선)
function drawGoalMarker(svg, f, point, variant) {
  const x = f.x(point.year);
  const y = f.y(point.budget);
  const isBase = variant === 'base';
  const lines = isBase ? ['기준 ' + (BASE_YEAR + point.year) + '년']
    : [(BASE_YEAR + point.year) + '년 달성', point.year + '년 뒤 · ' + formatMoney(point.price)];
  const toLeft = x > f.width * 0.6;
  const tx = toLeft ? x - 12 : x + 12;
  const ty = isBase ? f.height - f.pad.bottom - 12 : f.pad.top + 16;
  svg.appendChild(createSvgEl('line', { class: isBase ? 'chart__goal-line chart__goal-line--base' : 'chart__goal-line', x1: x, x2: x, y1: f.pad.top, y2: f.height - f.pad.bottom }));
  if (!isBase) {
    svg.appendChild(createSvgEl('circle', { class: 'chart__goal-ring', cx: x, cy: y, r: 9 }));
    svg.appendChild(createSvgEl('circle', { class: 'chart__goal-dot', cx: x, cy: y, r: 4 }));
  }
  const width = Math.max.apply(null, lines.map(estimateTextWidth)) + 12;
  const rectX = Math.max(f.pad.left, toLeft ? tx - width + 6 : tx - 6);   // 축 글자를 가리지 않게 그래프 안쪽으로
  svg.appendChild(createSvgEl('rect', { class: 'chart__goal-bg', x: rectX, y: ty - 15, width: width, height: lines.length * 20 + 6 }));
  lines.forEach(function (text, i) {
    svg.appendChild(createSvgEl('text', { class: i === 0 && !isBase ? 'chart__goal-text' : 'chart__goal-sub', x: tx, y: ty + i * 20, 'text-anchor': toLeft ? 'end' : 'start' }, text));
  });
}

// 그래프 대신 안내 문구만 보여 줍니다. (계산 전, 이미 달성)
function renderChartMessage(text) {
  const empty = document.createElement('p');
  empty.className = 'chart__empty';
  empty.textContent = text;
  document.getElementById('chartCanvas').replaceChildren(empty);
  document.getElementById('chartReadout').hidden = true;
  document.getElementById('chartKeyBase').hidden = true;
  lastChart = null;
}

// 기준 조건과 지금 조건이 다르면 기준 조건의 점 목록을 돌려줍니다. (같으면 null)
function getBaselineSeries(values) {
  if (!baseline || baseline.result.rows.length === 0) return null;
  const same = FIELDS.every(function (field) { return baseline.values[field.id] === values[field.id]; });
  return same ? null : buildChartSeries(baseline.result, baseline.values);
}

// 스크린리더용 그래프 요약 문장
function getChartSummary(result, series) {
  const last = series[series.length - 1];
  const head = result.status === 'achieved' ? (BASE_YEAR + last.year) + '년에 두 선이 만나 목표를 달성합니다. '
    : MAX_YEARS + '년 동안 구매 가능 금액이 주택 가격에 닿지 않습니다. ';
  return '연도별 예상 그래프. ' + head + '현재 주택 가격 ' + formatMoney(series[0].price) + ', 현재 구매 가능 금액 '
    + formatMoney(series[0].budget) + '. 연도별 숫자는 아래 표에 있습니다.';
}

// 연도별 추이 그래프를 그립니다. 표와 같은 계산 결과(result.rows)만 사용합니다.
function renderProjectionChart(result, values) {
  if (result.rows.length === 0) {                      // 분기: 시작 시점에 이미 달성
    renderChartMessage('이미 목표 금액을 보유하고 있어 그래프로 보여 줄 기간이 없습니다.');
    return;
  }
  const canvas = document.getElementById('chartCanvas');
  const series = buildChartSeries(result, values);
  const baseSeries = getBaselineSeries(values);
  const f = getChartFrame(baseSeries ? [series, baseSeries] : [series], canvas.clientWidth || 640);
  const svg = createSvgEl('svg', { class: 'chart__svg', viewBox: '0 0 ' + f.width + ' ' + f.height, width: f.width, height: f.height, role: 'img', 'aria-label': getChartSummary(result, series) });

  drawChartAxes(svg, f);
  drawShortfallArea(svg, f, series);
  if (baseSeries) drawChartLine(svg, f, baseSeries, 'budget', 'chart__line--base');
  if (result.loan > 0) drawChartLine(svg, f, series, 'asset', 'chart__line--asset');
  drawChartLine(svg, f, series, 'price', 'chart__line--price');
  drawChartLine(svg, f, series, 'budget', 'chart__line--budget');
  if (baseSeries && baseline.result.status === 'achieved') drawGoalMarker(svg, f, baseSeries[baseSeries.length - 1], 'base');
  if (result.status === 'achieved') drawGoalMarker(svg, f, series[series.length - 1], 'current');
  svg.appendChild(createSvgEl('line', { class: 'chart__cursor', id: 'chartCursor', x1: 0, x2: 0, y1: f.pad.top, y2: f.height - f.pad.bottom, visibility: 'hidden' }));

  document.getElementById('chartKeyAsset').hidden = result.loan <= 0;
  document.getElementById('chartKeyBase').hidden = !baseSeries;
  canvas.replaceChildren(svg);
  lastChart = { result: result, values: values, series: series, frame: f };
}

// 마우스를 그래프 위에서 움직이면 가장 가까운 해의 값을 보여 줍니다. (키보드 사용자는 아래 표로 같은 값 확인)
function handleChartPointer(event) {
  if (!lastChart) return;
  const f = lastChart.frame;
  const box = event.currentTarget.getBoundingClientRect();
  const ratio = (event.clientX - box.left - f.pad.left) / (f.width - f.pad.left - f.pad.right);
  const year = Math.max(0, Math.min(lastChart.series[lastChart.series.length - 1].year, Math.round(ratio * f.endYear)));
  const point = lastChart.series.find(function (p) { return p.year === year; });
  const cursor = document.getElementById('chartCursor');
  const readout = document.getElementById('chartReadout');
  if (!point || !cursor) return;
  cursor.setAttribute('x1', f.x(year));
  cursor.setAttribute('x2', f.x(year));
  cursor.setAttribute('visibility', 'visible');
  readout.textContent = (year === 0 ? '현재 (' + BASE_YEAR + ')' : year + '년차 (' + (BASE_YEAR + year) + ')')
    + '  ·  주택 가격 ' + formatMoney(point.price) + '  ·  구매 가능 금액 ' + formatMoney(point.budget);
  readout.hidden = false;
}

// 마우스가 그래프를 벗어나면 안내 줄과 세로선을 숨깁니다.
function hideChartPointer() {
  const cursor = document.getElementById('chartCursor');
  if (cursor) cursor.setAttribute('visibility', 'hidden');
  document.getElementById('chartReadout').hidden = true;
}

// 창 크기가 바뀌면 같은 데이터로 그래프를 다시 그립니다.
function redrawChartOnResize() {
  if (lastChart) renderProjectionChart(lastChart.result, lastChart.values);
}

// ===== 3-3. 실시간 시뮬레이션 (슬라이더) =====
// 슬라이더는 계산기 입력칸 값을 직접 바꾸고 같은 runCalculation()으로 다시 계산합니다.

const SIM_CONTROLS = [
  { id: 'simMonthly', field: 'monthlySaving', max: 1000, step: 10 },
  { id: 'simRise', field: 'riseRate', max: 10, step: 0.1, limit: 100 },
  { id: 'simReturn', field: 'returnRate', max: 10, step: 0.1, limit: 100 }
];
let baseline = null;                                   // 마지막으로 직접 계산한 결과와 조건

// 슬라이더 값을 화면용 글자로 바꿉니다. 월 저축액은 "300만원", 비율은 "3.0%"
function formatSimValue(control, value) {
  return control.field === 'monthlySaving' ? formatMoney(value) : Number(value).toFixed(1) + '%';
}

// 슬라이더 옆 값 글자와 보조 기술용 설명(aria-valuetext)을 갱신합니다.
function updateSliderLabel(control, value) {
  const text = formatSimValue(control, value);
  document.getElementById(control.id + 'Out').textContent = text;
  document.getElementById(control.id).setAttribute('aria-valuetext', text);
}

// 계산기 값에 맞춰 슬라이더 위치와 최대값을 맞추고 켭니다. 입력값이 기본 최대보다 크면 범위를 늘립니다.
function syncSliders(values) {
  SIM_CONTROLS.forEach(function (control) {
    const slider = document.getElementById(control.id);
    const value = values[control.field];
    const wanted = Math.max(control.max, Math.ceil((value * 1.5) / (control.step * 10)) * control.step * 10);
    const max = control.limit ? Math.min(control.limit, wanted) : wanted;   // 비율은 검증 상한(100%)을 넘지 않게
    slider.max = String(max);
    slider.value = String(value);
    slider.disabled = false;
    updateSliderLabel(control, value);
    document.getElementById(control.id + 'Min').textContent = formatSimValue(control, 0);
    document.getElementById(control.id + 'Max').textContent = formatSimValue(control, max);
  });
  document.getElementById('simIntro').textContent = '슬라이더를 움직이면 위 결과와 그래프, 표가 바로 바뀝니다.';
}

// 직접 계산한 조건을 비교 기준으로 저장하고 슬라이더를 그 값에 맞춥니다.
function setBaseline(result, values) {
  baseline = { result: result, values: Object.assign({}, values) };
  syncSliders(values);
}

// 기준 대비 바뀐 기간을 문장으로 만듭니다. tone: 'better'(단축) / 'worse'(증가) / 'same'
function getYearsDiffText(base, current) {
  const baseOk = base.status !== 'impossible';
  const currentOk = current.status !== 'impossible';
  if (baseOk && currentOk) {
    const diff = current.years - base.years;
    if (diff < 0) return { text: (-diff) + '년 단축', tone: 'better' };
    if (diff > 0) return { text: diff + '년 증가', tone: 'worse' };
    return { text: '변화 없음', tone: 'same' };
  }
  if (!baseOk && currentOk) return { text: '50년 안에 달성 가능해짐', tone: 'better' };
  if (baseOk && !currentOk) return { text: '50년 안에 달성하기 어려워짐', tone: 'worse' };
  return { text: '여전히 50년 초과', tone: 'same' };
}

// 소요 기간을 짧은 글자로: "약 18년", "0년", "50년 초과"
function getYearsLabel(result) {
  if (result.status === 'impossible') return MAX_YEARS + '년 초과';
  return result.status === 'already' ? '0년' : '약 ' + result.years + '년';
}

// 달성 연도를 괄호 글자로: " (2056년)", 달성 불가면 빈 글자
function getGoalYearText(result) {
  return result.status === 'impossible' ? '' : ' (' + (BASE_YEAR + result.years) + '년)';
}

// 계산기 칸 값이 기준 조건과 모두 같은지 확인합니다.
function isAtBaseline() {
  return FIELDS.every(function (field) {
    const value = parseNumber(document.getElementById(field.id).value);
    return (value === null ? 0 : value) === baseline.values[field.id];
  });
}

// 비교 영역(기준 대비 단축·증가)을 그립니다.
function renderSimCompare(current) {
  if (!baseline) return;
  if (isAtBaseline()) {                                // 분기: 아직 조건을 바꾸지 않음 → 비교 숨김
    document.getElementById('simCompare').hidden = true;
    return;
  }
  const diff = getYearsDiffText(baseline.result, current);
  const delta = document.getElementById('simDelta');
  delta.textContent = diff.text;
  delta.dataset.tone = diff.tone;
  document.getElementById('simBase').textContent = '기준 ' + getYearsLabel(baseline.result) + getGoalYearText(baseline.result)
    + ' → 현재 ' + getYearsLabel(current) + getGoalYearText(current);
  document.getElementById('simCompare').hidden = false;
}

// 슬라이더를 움직이는 동안: 계산기 칸 값을 바꾸고 조용히(읽기·포커스 이동 없이) 다시 계산합니다.
function handleSliderInput(event) {
  const control = SIM_CONTROLS.find(function (c) { return c.id === event.target.id; });
  if (!control) return;
  const value = Number(event.target.value);
  setFieldValue(control.field, control.step < 1 ? value.toFixed(1).replace(/\.0$/, '') : value);
  updateSliderLabel(control, value);
  runCalculation({ moveFocus: false, live: false, baseline: false });
}

// 슬라이더를 놓으면 바뀐 결과를 한 번만 읽어 줍니다.
function handleSliderChange() {
  const delta = document.getElementById('simDelta').textContent;
  const years = document.getElementById('resultTitle').textContent;
  document.getElementById('simStatus').textContent = '예상 소요 기간 ' + years + ', 기준 대비 ' + delta;
  document.getElementById('resultBody').setAttribute('aria-live', 'polite');   // 다음 계산부터 다시 읽어 줌
}

// "기준 조건으로 되돌리기": 마지막으로 계산한 값으로 칸과 슬라이더를 돌려놓습니다.
function handleSimReset() {
  if (!baseline) return;
  SIM_CONTROLS.forEach(function (control) {
    setFieldValue(control.field, baseline.values[control.field]);
  });
  runCalculation({ moveFocus: false, baseline: true });
  document.getElementById('simStatus').textContent = '기준 조건으로 되돌렸습니다. 예상 소요 기간 ' + getYearsLabel(baseline.result);
}

// 초기화 버튼: 기준과 슬라이더를 처음 상태로 되돌립니다.
function clearSimulation() {
  baseline = null;
  SIM_CONTROLS.forEach(function (control) {
    document.getElementById(control.id).disabled = true;
  });
  document.getElementById('simCompare').hidden = true;
  document.getElementById('simIntro').textContent = '먼저 위 계산기에서 계산하면 슬라이더로 조건을 바꿔 볼 수 있습니다.';
}

// ===== 4. 저장과 복원 =====

// 마지막 입력값을 localStorage에 저장합니다. 저장소를 쓸 수 없으면 조용히 넘어갑니다.
function saveLastInput(raw) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(raw));
  } catch (error) {
    // 분기: 사생활 보호 모드 등으로 저장 실패 - 기능에는 영향 없음
  }
}

// 저장된 입력값을 칸에 채웁니다. 채웠으면 true, 저장값이 없거나 읽기 실패면 false.
function loadLastInput() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved) return false;                          // 분기: 저장된 값 없음
    FIELDS.forEach(function (field) {
      if (typeof saved[field.id] === 'string') {
        setFieldValue(field.id, saved[field.id]);       // 콤마와 한글 단위까지 함께 복원
      }
    });
    return true;
  } catch (error) {
    return false;                                      // 분기: 저장소 접근 실패 또는 잘못된 값
  }
}

// 저장된 입력값을 지웁니다.
function clearLastInput() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    // 저장소 접근 실패는 무시
  }
}

// ===== 5. 실행 흐름 =====

// 검증 → 계산 → 결과·표·그래프 표시 → 저장 순서로 실행합니다. 계산 결과(오류면 null)를 돌려줍니다.
// options: moveFocus(오류 칸으로 포커스), live(스크린리더에 바로 읽힘), baseline(시뮬레이션 기준으로 삼음)
function runCalculation(options) {
  const opts = Object.assign({ moveFocus: true, live: true, baseline: true }, options);
  const status = document.getElementById('formStatus');
  const check = validateInputs();

  if (!check.isValid) {                                // 분기: 입력 오류 - 계산하지 않음
    status.textContent = '입력값 ' + check.errorCount + '곳을 확인하세요.';
    if (opts.moveFocus) check.firstInvalid.focus();
    return null;
  }
  const result = calculateYears(check.values);
  renderResult(result, opts.live);
  renderProgress(check.values);
  lastCalcRaw = check.raw;
  markResultFresh(true);
  if (opts.baseline) setBaseline(result, check.values); // 분기: 사용자가 직접 계산한 조건 = 비교 기준 (그래프보다 먼저)
  renderYearTable(result);
  renderProjectionChart(result, check.values);
  renderSimCompare(result);
  refreshGuEstimates();
  saveLastInput(check.raw);
  status.textContent = '';
  return result;
}

// "계산하기" 버튼(폼 제출) 처리
function handleSubmit(event) {
  event.preventDefault();                              // 페이지 새로고침 막기
  runCalculation();
}

// "다시 계산" 버튼: 입력을 그대로 두고 다시 계산합니다.
function handleRecalc() {
  runCalculation();
}

// 입력과 결과를 비우고 첫 입력칸으로 포커스를 옮깁니다.
function resetForm() {
  const form = document.getElementById('calcForm');
  form.reset();                                        // 기본값(대출 0, 상승률 3, 수익률 0)으로 되돌림
  FIELDS.forEach(function (field) {
    clearFieldError(document.getElementById(field.id));
  });
  refreshAmountHints();
  renderEmptyResult();
  renderTableMessage('아직 계산하지 않았습니다. 위의 계산기에서 계산하기를 누르면 표가 채워집니다.');
  renderChartMessage('계산하면 연도별 추이 그래프가 여기에 그려집니다.');
  clearSimulation();
  clearLastInput();
  clearGuSelection();
  refreshGuEstimates();
  document.getElementById('formStatus').textContent = '입력과 결과를 초기화했습니다.';
  document.getElementById(FIELDS[0].id).focus();
}

// ===== 6. 서울 구별 실거래가 지도 =====
// 데이터: data/seoul-gu-prices.js 의 SEOUL_GU_DATA (구별 중간 거래가, 만원)

// 선택된 가격 기준을 돌려줍니다. 'm84'(전용 84㎡ 안팎) 또는 'all'(모든 면적)
function getPriceBasis() {
  return document.querySelector('input[name="priceBasis"]:checked').value;
}

// 구 하나의 가격을 기준에 맞게 돌려줍니다. 84㎡ 거래가 없으면 모든 면적 값을 씁니다.
function getGuPrice(district, basis) {
  if (basis === 'm84' && district.m84Median > 0) return district.m84Median;
  return district.allMedian;
}

// 이름으로 구 데이터를 찾습니다.
function findDistrict(name) {
  return SEOUL_GU_DATA.districts.find(function (d) { return d.name === name; });
}

// 25개 구 가운데 몇 번째로 비싼지에 따라 0~4단계 색 번호를 돌려줍니다.
function getColorStep(price, prices) {
  const sorted = prices.slice().sort(function (a, b) { return a - b; });
  const rank = sorted.indexOf(price);                  // 0(가장 낮음) ~ 24(가장 높음)
  return Math.min(4, Math.floor(rank * 5 / sorted.length));
}

// 구 버튼 25개를 만듭니다. (처음 한 번)
function buildGuList() {
  const list = document.getElementById('guList');
  SEOUL_GU_DATA.districts.forEach(function (district) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'gu-btn';
    button.dataset.gu = district.name;
    button.setAttribute('aria-pressed', 'false');
    button.innerHTML = '<span class="gu-btn__name"></span><span class="gu-btn__price"></span><span class="gu-btn__years"></span>';
    button.querySelector('.gu-btn__name').textContent = district.name;
    item.appendChild(button);
    list.appendChild(item);
  });
}

// 현재 기준으로 버튼의 가격·예상 기간 글자, 지도 색, 범례, 정렬을 다시 그립니다.
function renderGuMap() {
  const basis = getPriceBasis();
  const prices = SEOUL_GU_DATA.districts.map(function (d) { return getGuPrice(d, basis); });
  const values = readCalcValues();

  SEOUL_GU_DATA.districts.forEach(function (district) {
    const price = getGuPrice(district, basis);
    const step = String(getColorStep(price, prices));
    const area = document.querySelector('.gu-map__area[data-gu="' + district.name + '"]');
    const label = document.querySelector('[data-gu-label="' + district.name + '"]');
    const button = document.querySelector('.gu-btn[data-gu="' + district.name + '"]');
    button.querySelector('.gu-btn__price').textContent = formatMoney(price);
    button.querySelector('.gu-btn__years').textContent = values ? getYearsLabel(estimateGuResult(price, values)) : '';
    if (area) area.dataset.step = step;
    if (label) label.dataset.step = step;
  });
  document.getElementById('guHint').hidden = !!values;
  renderGuLegend(prices);
  sortGuList();
}

// 계산기 칸에서 목표 가격을 뺀 값을 오류 표시 없이 읽습니다. 하나라도 잘못되면 null
function readCalcValues() {
  const values = {};
  const ok = FIELDS.every(function (field) {
    if (field.id === 'targetPrice') return true;       // 목표 가격은 구 가격으로 바꿔 넣으므로 건너뜀
    const value = parseNumber(document.getElementById(field.id).value);
    if (getFieldError(field, value) !== '') return false;
    values[field.id] = value === null ? 0 : value;
    return true;
  });
  return ok ? values : null;
}

// 현재 계산 조건에서 목표 가격만 이 구 가격으로 바꿔 계산합니다. (계산기와 같은 calculateYears 사용)
function estimateGuResult(price, values) {
  return calculateYears(Object.assign({}, values, { targetPrice: price }));
}

// 범례 금액을 짧게: "6.2억", "9,500만"
function formatShortMoney(manwon) {
  if (manwon >= 10000) return (Math.round(manwon / 1000) / 10).toLocaleString('ko-KR') + '억';
  return Math.round(manwon).toLocaleString('ko-KR') + '만';
}

// 지도 색 5단계마다 실제 가격 구간(가장 낮은 값~가장 높은 값)을 범례로 보여 줍니다.
function renderGuLegend(prices) {
  const legend = document.getElementById('guLegend');
  legend.replaceChildren();
  for (let step = 0; step < 5; step++) {
    const inStep = prices.filter(function (p) { return getColorStep(p, prices) === step; });
    if (inStep.length === 0) continue;
    const item = document.createElement('li');
    const swatch = document.createElement('span');
    swatch.className = 'gu-legend__swatch';
    swatch.dataset.step = String(step);
    item.appendChild(swatch);
    item.appendChild(document.createTextNode(formatShortMoney(Math.min.apply(null, inStep)) + '–' + formatShortMoney(Math.max.apply(null, inStep))));
    legend.appendChild(item);
  }
}

// 정렬 선택(가나다순 / 빨리 달성하는 순 / 가격 낮은 순)대로 구 목록 순서를 바꿉니다.
function sortGuList() {
  const mode = document.getElementById('guSort').value;
  const basis = getPriceBasis();
  const values = readCalcValues();
  const key = function (d) {
    if (mode === 'name') return 0;
    const price = getGuPrice(d, basis);
    if (mode === 'price' || !values) return price;     // 분기: 계산 조건이 없으면 가격순으로 대신
    const r = estimateGuResult(price, values);
    return r.status === 'impossible' ? 1000 + price / 1e6 : r.years;
  };
  const list = document.getElementById('guList');
  const sorted = SEOUL_GU_DATA.districts.slice().sort(function (a, b) {
    return key(a) - key(b) || a.name.localeCompare(b.name, 'ko');
  });
  const current = [...list.querySelectorAll('.gu-btn')].map(function (b) { return b.dataset.gu; }).join();
  if (sorted.map(function (d) { return d.name; }).join() === current) return;   // 분기: 순서가 같으면 옮기지 않음(포커스 유지)
  sorted.forEach(function (d) {
    list.appendChild(document.querySelector('.gu-btn[data-gu="' + d.name + '"]').parentElement);
  });
}

// 계산 조건이 바뀐 뒤 구별 예상 기간과 상세를 새로 고칩니다.
function refreshGuEstimates() {
  if (typeof SEOUL_GU_DATA === 'undefined') return;
  renderGuMap();
  if (selectedGu) renderGuDetail(selectedGu);
}

// 선택 표시(버튼 aria-pressed, 지도 테두리)를 한 구에만 남깁니다. name이 ''이면 모두 해제
function markSelectedGu(name) {
  document.querySelectorAll('.gu-btn').forEach(function (button) {
    button.setAttribute('aria-pressed', String(button.dataset.gu === name));
  });
  document.querySelectorAll('.gu-map__area, .gu-map__label').forEach(function (el) {
    const gu = el.dataset.gu || el.dataset.guLabel;
    el.classList.toggle('is-selected', gu === name);
    // 분기: 고른 구역을 그룹의 맨 뒤로 옮겨 굵은 테두리가 이웃 구역에 가려지지 않게 함
    if (gu === name && el.classList.contains('gu-map__area')) el.parentNode.appendChild(el);
  });
}

let selectedGu = '';                                   // 지금 고른 구 이름 ('' = 없음)

// 고른 기준에서 이 구가 서울 25개 구 중 몇 번째로 비싼지 돌려줍니다. (1 = 가장 비쌈)
function getGuRank(name, basis) {
  const sorted = SEOUL_GU_DATA.districts.slice().sort(function (a, b) {
    return getGuPrice(b, basis) - getGuPrice(a, basis);
  });
  return sorted.findIndex(function (d) { return d.name === name; }) + 1;
}

// 상세의 "현재 조건 예상 기간" 글자: "약 14년 (2040년)" 또는 입력 안내
function getGuEstimateText(price) {
  const values = readCalcValues();
  if (!values) return '계산기에 자산과 월 저축액을 먼저 입력하세요';
  const result = estimateGuResult(price, values);
  return getYearsLabel(result) + getGoalYearText(result);
}

// 고른 구의 상세 정보(중간값 두 가지, 거래 건수, 순위, 현재 조건 예상 기간)를 보여 줍니다.
function renderGuDetail(name) {
  const district = findDistrict(name);
  const basis = getPriceBasis();
  document.getElementById('guDetailName').textContent = name;
  document.getElementById('guDetailM84').textContent = district.m84Median > 0 ? formatMoney(district.m84Median) : '거래 없음';
  document.getElementById('guDetailM84Count').textContent = district.m84Count > 0 ? '거래 ' + district.m84Count.toLocaleString('ko-KR') + '건' : '';
  document.getElementById('guDetailAll').textContent = formatMoney(district.allMedian);
  document.getElementById('guDetailAllCount').textContent = district.allCount > 0 ? '거래 ' + district.allCount.toLocaleString('ko-KR') + '건' : '';
  document.getElementById('guDetailYears').textContent = getGuEstimateText(getGuPrice(district, basis));
  document.getElementById('guDetailRank').textContent = getGuRank(name, basis) + '위 (' + (basis === 'm84' ? '84㎡ 기준' : '모든 면적 기준') + ')';
  document.getElementById('guApply').textContent = formatMoney(getGuPrice(district, basis)) + '을 목표 가격으로 적용';
  document.getElementById('guDetailEmpty').hidden = true;
  document.getElementById('guDetailBody').hidden = false;
}

// 구를 고릅니다: 목록·지도 선택 표시를 맞추고 상세를 보여 줍니다. (계산기에는 아직 넣지 않음)
function selectGu(name) {
  selectedGu = name;
  markSelectedGu(name);
  renderGuDetail(name);
  document.getElementById('guStatus').textContent = '';
}

// "목표 가격으로 적용": 고른 구의 중간 거래가를 목표 주택 가격에 넣고 계산합니다.
function applySelectedGu() {
  if (!selectedGu) return;
  const district = findDistrict(selectedGu);
  const basis = getPriceBasis();
  const price = getGuPrice(district, basis);
  const status = document.getElementById('guStatus');

  setFieldValue('targetPrice', price);
  const result = runCalculation({ moveFocus: false });
  if (result) {                                        // 분기: 계산 성공
    status.textContent = selectedGu + ' ' + formatMoney(price) + '을 목표 가격으로 계산했습니다. 결과: ' + getYearsLabel(result) + '. ';
    status.insertAdjacentHTML('beforeend', '<a class="link" href="#resultCard">계산 결과 보기</a>');
  } else {                                             // 분기: 다른 칸에 오류가 있어 계산 못 함
    status.textContent = '목표 가격에 ' + formatMoney(price) + '을 넣었습니다. 위 계산기의 빈 칸이나 오류를 고친 뒤 계산하기를 누르세요. ';
    status.insertAdjacentHTML('beforeend', '<a class="link" href="#currentAsset">계산기로 가기</a>');
  }
}

// 구 버튼이나 지도 영역을 눌렀을 때 (이벤트 위임: 목록과 지도에 하나씩만 연결)
function handleGuClick(event) {
  const target = event.target.closest('[data-gu]');
  if (target) selectGu(target.dataset.gu);
}

// 마우스를 올리거나 키보드로 포커스한 구를 목록과 지도에 함께 표시합니다. name이 ''이면 해제
function setHoverGu(name) {
  document.querySelectorAll('.gu-btn, .gu-map__area').forEach(function (el) {
    el.classList.toggle('is-hover', el.dataset.gu === name);
  });
}

// 목록·지도 위 마우스와 포커스 이동을 받아 setHoverGu를 부릅니다.
function handleGuHover(event) {
  const target = event.target.closest('[data-gu]');
  const leaving = event.type === 'pointerout' || event.type === 'focusout';
  setHoverGu(target && !leaving ? target.dataset.gu : '');
}

// 검색어에 맞는 구만 목록에 남기고, 지도에서는 나머지를 흐리게 합니다.
function handleGuSearch() {
  const query = document.getElementById('guSearch').value.trim().replace(/구$/, '');
  let count = 0;
  SEOUL_GU_DATA.districts.forEach(function (district) {
    const match = query === '' || district.name.includes(query);
    const button = document.querySelector('.gu-btn[data-gu="' + district.name + '"]');
    const area = document.querySelector('.gu-map__area[data-gu="' + district.name + '"]');
    button.parentElement.hidden = !match;
    if (area) area.classList.toggle('is-dimmed', !match);
    if (match) count += 1;
  });
  document.getElementById('guCount').textContent = count === 0 ? '일치하는 구가 없습니다' : count + '개 구';
}

// 검색칸에서 Enter를 누르면 보이는 첫 번째 구를 고릅니다.
function handleGuSearchKey(event) {
  if (event.key !== 'Enter') return;
  const first = document.querySelector('.gu-list li:not([hidden]) .gu-btn');
  if (!first) return;                                  // 분기: 일치하는 구 없음
  event.preventDefault();
  selectGu(first.dataset.gu);
  first.focus();
}

// 가격 기준(84㎡ / 모든 면적)을 바꾸면 목록 가격·지도 색·상세를 다시 그립니다.
function handleBasisChange() {
  renderGuMap();
  if (selectedGu) renderGuDetail(selectedGu);
}

// 구 선택과 상세, 검색을 처음 상태로 되돌립니다. (초기화 버튼)
function clearGuSelection() {
  selectedGu = '';
  markSelectedGu('');
  document.getElementById('guDetailBody').hidden = true;
  document.getElementById('guDetailEmpty').hidden = false;
  document.getElementById('guStatus').textContent = '';
}

// 지도 기능을 준비합니다. 데이터 파일이 없으면 안내만 남깁니다.
function initGuMap() {
  if (typeof SEOUL_GU_DATA === 'undefined') {          // 분기: data/seoul-gu-prices.js 를 못 불러옴
    document.getElementById('guDetailEmpty').textContent = '구별 실거래가 자료를 불러오지 못했습니다. 위 계산기는 그대로 쓸 수 있습니다.';
    return;
  }
  buildGuList();
  renderGuMap();
  ['guList', 'guMap'].forEach(function (id) {
    const el = document.getElementById(id);
    el.addEventListener('click', handleGuClick);
    ['pointerover', 'pointerout', 'focusin', 'focusout'].forEach(function (type) { el.addEventListener(type, handleGuHover); });
  });
  document.getElementById('guSearch').addEventListener('input', handleGuSearch);
  document.getElementById('guSearch').addEventListener('keydown', handleGuSearchKey);
  document.getElementById('guApply').addEventListener('click', applySelectedGu);
  document.getElementById('guSort').addEventListener('change', sortGuList);
  document.querySelectorAll('input[name="priceBasis"]').forEach(function (radio) {
    radio.addEventListener('change', handleBasisChange);
  });
}

// ===== 7. 대통령 임기별 서울 아파트 가격 변화 =====
// 데이터: data/seoul-term-prices.js 의 SEOUL_TERM_DATA (한국부동산원 월간 지수로 미리 계산한 %)

// 부호를 붙인 백분율 글자: "+4.8%", "−1.5%"
function formatSignedPercent(value) {
  if (value === 0) return '0.0%';
  return (value > 0 ? '+' : '−') + Math.abs(value).toFixed(1) + '%';
}

// 막대 길이 기준: 가장 작은 값(0 이하)과 가장 큰 값으로 0의 위치와 폭을 정합니다.
function getHistoryScale(items) {
  const values = items.map(function (t) { return t.annual; });
  const min = Math.min(0, Math.min.apply(null, values));
  const max = Math.max(0, Math.max.apply(null, values));
  return { min: min, span: max - min || 1 };
}

// 연평균 상승률 막대 하나를 만듭니다. 0 기준선 왼쪽은 하락, 오른쪽은 상승
function createHistoryBar(item, scale, overall) {
  const track = document.createElement('div');
  const bar = document.createElement('span');
  const avg = document.createElement('span');
  const zero = (-scale.min / scale.span) * 100;
  const size = (Math.abs(item.annual) / scale.span) * 100;
  track.className = 'history-bar';
  track.setAttribute('aria-hidden', 'true');
  bar.className = 'history-bar__fill' + (item.annual < 0 ? ' is-down' : '') + (item.ongoing ? ' is-ongoing' : '');
  bar.style.left = (item.annual < 0 ? zero - size : zero) + '%';
  bar.style.width = size + '%';
  avg.className = 'history-bar__avg';
  avg.style.left = (zero + (overall.annual / scale.span) * 100) + '%';
  track.append(bar, avg);
  return track;
}

// 표 한 행: 임기·기간 / 막대 + 연평균 / 누적 / 적용 버튼
function createHistoryRow(item, scale, overall) {
  const tr = document.createElement('tr');
  const th = document.createElement('th');
  th.scope = 'row';
  th.innerHTML = '<span class="history-table__name"></span><span class="history-table__period"></span>';
  th.firstChild.textContent = item.name === '전체' ? '전체 기간' : item.name;
  th.lastChild.textContent = item.period + ' · ' + item.months + '개월' + (item.ongoing ? ' 기준' : '');
  const rate = document.createElement('td');
  rate.className = 'history-table__rate';
  rate.append(createHistoryBar(item, scale, overall), document.createTextNode('연 ' + formatSignedPercent(item.annual)));
  const total = document.createElement('td');
  total.textContent = formatSignedPercent(item.cumulative);
  const action = document.createElement('td');
  action.appendChild(createHistoryButton(item));
  tr.append(th, rate, total, action);
  if (item.name === '전체') tr.className = 'is-overall';
  return tr;
}

// "연 4.8%로 계산" 버튼. 음수는 계산기 검증(0 이상)에 맞지 않아 비활성화하고 이유를 적습니다.
function createHistoryButton(item) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn--secondary history-apply';
  button.dataset.rate = String(item.annual);
  button.dataset.label = item.name === '전체' ? '전체 기간' : item.name + ' 임기';
  button.textContent = item.annual < 0 ? '하락 구간이라 적용 불가' : '연 ' + item.annual.toFixed(1) + '%로 계산';
  button.disabled = item.annual < 0;
  return button;
}

// 임기별 표 전체를 그립니다.
function renderHistory() {
  const items = SEOUL_TERM_DATA.terms.concat([SEOUL_TERM_DATA.overall]);
  const scale = getHistoryScale(items);
  const body = document.getElementById('historyBody');
  body.replaceChildren.apply(body, items.map(function (item) {
    return createHistoryRow(item, scale, SEOUL_TERM_DATA.overall);
  }));
  document.getElementById('historyAvgNote').textContent = '세로 점선: 전체 기간 연평균 ' + formatSignedPercent(SEOUL_TERM_DATA.overall.annual);
}

// "연 N%로 계산": 그 값을 연 주택 가격 상승률 칸에 넣고 계산합니다.
function applyHistoryRate(rate, label) {
  const status = document.getElementById('historyStatus');
  setFieldValue('riseRate', rate.toFixed(1));
  const result = runCalculation({ moveFocus: false });
  if (result) {                                        // 분기: 계산 성공
    status.textContent = label + ' 연평균 ' + rate.toFixed(1) + '%를 상승률로 계산했습니다. 결과: ' + getYearsLabel(result) + getGoalYearText(result) + '. ';
    status.insertAdjacentHTML('beforeend', '<a class="link" href="#resultCard">계산 결과 보기</a>');
  } else {                                             // 분기: 다른 칸이 비어 있거나 잘못됨
    status.textContent = '상승률 칸에 ' + rate.toFixed(1) + '%를 넣었습니다. 위 계산기의 빈 칸이나 오류를 고친 뒤 계산하기를 누르세요. ';
    status.insertAdjacentHTML('beforeend', '<a class="link" href="#currentAsset">계산기로 가기</a>');
  }
}

// 표 안 버튼 클릭 처리 (이벤트 위임)
function handleHistoryClick(event) {
  const button = event.target.closest('.history-apply');
  if (button && !button.disabled) applyHistoryRate(Number(button.dataset.rate), button.dataset.label);
}

// 임기별 섹션을 준비합니다. 데이터 파일이 없으면 안내만 남깁니다.
function initHistory() {
  if (typeof SEOUL_TERM_DATA === 'undefined') {        // 분기: data/seoul-term-prices.js 를 못 불러옴
    document.getElementById('historyBody').querySelector('td').textContent = '임기별 자료를 불러오지 못했습니다.';
    return;
  }
  renderHistory();
  document.getElementById('historyBody').addEventListener('click', handleHistoryClick);
}

// 이미지 파일이 없거나 불러오지 못하면 숨기고, 자리에는 색상 배경만 남깁니다.
function markImageMissing(img) {
  img.hidden = true;
  img.parentElement.classList.add('is-missing');
}

// 모든 이미지 슬롯에 실패 처리를 연결합니다.
function watchImages() {
  document.querySelectorAll('img[data-slot]').forEach(function (img) {
    if (img.complete && img.naturalWidth === 0 && img.getAttribute('loading') !== 'lazy') {
      markImageMissing(img);                           // 분기: 스크립트 실행 전에 이미 실패
    }
    img.addEventListener('error', function () { markImageMissing(img); });
  });
}

// 페이지가 준비되면 이벤트를 연결하고 마지막 입력을 복원합니다.
function init() {
  document.getElementById('calcForm').addEventListener('submit', handleSubmit);
  document.getElementById('calcForm').addEventListener('input', handleFieldInput);
  document.getElementById('recalcButton').addEventListener('click', handleRecalc);
  SIM_CONTROLS.forEach(function (control) {
    const slider = document.getElementById(control.id);
    slider.addEventListener('input', handleSliderInput);
    slider.addEventListener('change', handleSliderChange);
  });
  document.getElementById('simReset').addEventListener('click', handleSimReset);
  document.getElementById('resetButton').addEventListener('click', resetForm);
  watchImages();
  initGuMap();
  initHistory();
  const chartCanvas = document.getElementById('chartCanvas');
  chartCanvas.addEventListener('pointermove', handleChartPointer);
  chartCanvas.addEventListener('pointerleave', hideChartPointer);
  window.addEventListener('resize', redrawChartOnResize);

  if (loadLastInput()) {                               // 분기: 저장된 입력이 있으면 복원 후 바로 계산
    runCalculation();
  }
}

document.addEventListener('DOMContentLoaded', init);
