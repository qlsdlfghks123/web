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

// 입력 칸 정보: id, 오류 문구에 쓸 이름(을/은 조사 포함), 필수 여부
const FIELDS = [
  { id: 'currentAsset', obj: '현재 보유 자산을', subj: '현재 보유 자산은', required: true },
  { id: 'monthlySaving', obj: '월 저축액을', subj: '월 저축액은', required: true },
  { id: 'targetPrice', obj: '목표 주택 가격을', subj: '목표 주택 가격은', required: true },
  { id: 'loanAmount', obj: '대출 가능 금액을', subj: '대출 가능 금액은', required: false },
  { id: 'riseRate', obj: '연 주택 가격 상승률을', subj: '연 주택 가격 상승률은', required: true },
  { id: 'returnRate', obj: '연 저축 수익률을', subj: '연 저축 수익률은', required: true }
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
      text: goalYear + '년에 자산과 대출 가능 금액의 합이 그해 예상 주택 가격 이상이 됩니다.' };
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

// 계산 결과를 결과 카드에 표시합니다.
function renderResult(result) {
  const card = document.getElementById('resultCard');
  const message = getResultMessage(result);

  card.dataset.state = result.status;
  showStateArt(result.status);
  document.getElementById('resultLabel').textContent = message.status;
  renderYearsFigure(result);
  document.getElementById('resultYear').textContent = message.when;
  document.getElementById('resultYear').hidden = false;
  document.getElementById('resultText').textContent = message.text;
  renderStatement(result, message.basis);
  document.getElementById('resultActions').hidden = false;

  playResultUpdate();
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

// 결과 카드를 처음 상태로 되돌립니다.
function renderEmptyResult() {
  const card = document.getElementById('resultCard');
  card.dataset.state = 'empty';
  showStateArt('empty');
  document.getElementById('resultLabel').textContent = '값을 입력하면 목표까지 걸리는 기간을 보여 드립니다';
  document.getElementById('resultTitle').hidden = true;
  document.getElementById('resultYear').hidden = true;
  document.getElementById('resultText').textContent = '현재 자산, 월 저축액, 목표 주택 가격을 넣고 계산하기를 누르세요.';
  document.getElementById('resultFacts').hidden = true;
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

// 그래프 크기와 좌표 변환 함수(x, y)를 만듭니다.
function getChartFrame(series, width) {
  const height = width < 520 ? 240 : 320;
  const pad = { left: 52, right: 16, top: 16, bottom: 32 };
  const lastYear = Math.max(1, series[series.length - 1].year);
  const maxValue = Math.max.apply(null, series.map(function (p) { return Math.max(p.price, p.budget); }));
  const step = getNiceStep(maxValue, 4);
  const top = Math.ceil(maxValue / step) * step;
  return {
    width: width, height: height, pad: pad, step: step, top: top, lastYear: lastYear,
    x: function (year) { return pad.left + (year / lastYear) * (width - pad.left - pad.right); },
    y: function (value) { return pad.top + (1 - value / top) * (height - pad.top - pad.bottom); }
  };
}

// 가로 눈금선과 금액 글자, 세로축의 연도 글자를 그립니다.
function drawChartAxes(svg, f) {
  for (let v = 0; v <= f.top; v += f.step) {
    svg.appendChild(createSvgEl('line', { class: 'chart__grid', x1: f.pad.left, x2: f.width - f.pad.right, y1: f.y(v), y2: f.y(v) }));
    svg.appendChild(createSvgEl('text', { class: 'chart__tick', x: f.pad.left - 8, y: f.y(v), 'text-anchor': 'end', 'dominant-baseline': 'middle' }, v === 0 ? '0' : formatAxisMoney(v)));
  }
  const every = f.lastYear <= 10 ? (f.width < 520 ? 2 : 1) : f.lastYear <= 25 ? 5 : 10;
  for (let year = 0; year <= f.lastYear; year += every) {
    const label = year === 0 ? '현재' : year + '년';
    svg.appendChild(createSvgEl('text', { class: 'chart__tick', x: f.x(year), y: f.height - 8, 'text-anchor': 'middle' }, label));
  }
}

// 점 목록의 한 값(price, budget, asset)을 선으로 그립니다.
function drawChartLine(svg, f, series, key, className) {
  const d = series.map(function (p, i) {
    return (i === 0 ? 'M' : 'L') + f.x(p.year).toFixed(1) + ' ' + f.y(p[key]).toFixed(1);
  }).join('');
  svg.appendChild(createSvgEl('path', { class: 'chart__line ' + className, d: d }));
}

// 목표 달성 해에 세로 점선, 만나는 점, "2035년 달성" 글자를 그립니다.
function drawGoalMarker(svg, f, point) {
  const x = f.x(point.year);
  const y = f.y(point.budget);
  const anchor = x > f.width - 120 ? 'end' : 'start';
  svg.appendChild(createSvgEl('line', { class: 'chart__goal-line', x1: x, x2: x, y1: f.pad.top, y2: f.height - f.pad.bottom }));
  svg.appendChild(createSvgEl('circle', { class: 'chart__goal-dot', cx: x, cy: y, r: 5 }));
  svg.appendChild(createSvgEl('text', { class: 'chart__goal-text', x: anchor === 'end' ? x - 10 : x + 10, y: f.pad.top + 14, 'text-anchor': anchor },
    (BASE_YEAR + point.year) + '년 달성'));
}

// 그래프 대신 안내 문구만 보여 줍니다. (계산 전, 이미 달성)
function renderChartMessage(text) {
  const empty = document.createElement('p');
  empty.className = 'chart__empty';
  empty.textContent = text;
  document.getElementById('chartCanvas').replaceChildren(empty);
  document.getElementById('chartReadout').hidden = true;
  lastChart = null;
}

// 연도별 추이 그래프를 그립니다. 표와 같은 계산 결과(result.rows)만 사용합니다.
function renderProjectionChart(result, values) {
  if (result.rows.length === 0) {                      // 분기: 시작 시점에 이미 달성
    renderChartMessage('이미 목표 금액을 보유하고 있어 그래프로 보여 줄 기간이 없습니다.');
    return;
  }
  const canvas = document.getElementById('chartCanvas');
  const series = buildChartSeries(result, values);
  const f = getChartFrame(series, canvas.clientWidth || 640);
  const svg = createSvgEl('svg', { class: 'chart__svg', viewBox: '0 0 ' + f.width + ' ' + f.height, width: f.width, height: f.height, role: 'img',
    'aria-label': '연도별 예상 주택 가격과 구매 가능 금액 그래프. 자세한 숫자는 아래 표에 있습니다.' });
  const hasLoan = result.loan > 0;

  drawChartAxes(svg, f);
  if (hasLoan) drawChartLine(svg, f, series, 'asset', 'chart__line--asset');
  drawChartLine(svg, f, series, 'price', 'chart__line--price');
  drawChartLine(svg, f, series, 'budget', 'chart__line--budget');
  if (result.status === 'achieved') drawGoalMarker(svg, f, series[series.length - 1]);
  svg.appendChild(createSvgEl('line', { class: 'chart__cursor', id: 'chartCursor', x1: 0, x2: 0, y1: f.pad.top, y2: f.height - f.pad.bottom, visibility: 'hidden' }));

  document.getElementById('chartKeyAsset').hidden = !hasLoan;
  canvas.replaceChildren(svg);
  lastChart = { result: result, values: values, series: series, frame: f };
}

// 마우스를 그래프 위에서 움직이면 가장 가까운 해의 값을 보여 줍니다. (키보드 사용자는 아래 표로 같은 값 확인)
function handleChartPointer(event) {
  if (!lastChart) return;
  const f = lastChart.frame;
  const box = event.currentTarget.getBoundingClientRect();
  const ratio = (event.clientX - box.left - f.pad.left) / (f.width - f.pad.left - f.pad.right);
  const year = Math.max(0, Math.min(f.lastYear, Math.round(ratio * f.lastYear)));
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

// 검증 → 계산 → 결과와 표 표시 → 저장 순서로 실행합니다. 계산 결과(오류면 null)를 돌려줍니다.
function runCalculation() {
  const status = document.getElementById('formStatus');
  const check = validateInputs();

  if (!check.isValid) {                                // 분기: 입력 오류 - 계산하지 않음
    status.textContent = '입력값 ' + check.errorCount + '곳을 확인하세요.';
    check.firstInvalid.focus();
    return null;
  }
  const result = calculateYears(check.values);
  renderResult(result);
  renderYearTable(result);
  renderProjectionChart(result, check.values);
  saveLastInput(check.raw);
  status.textContent = '';
  return result;
}

// "계산하기" 버튼(폼 제출) 처리
function handleSubmit(event) {
  event.preventDefault();                              // 페이지 새로고침 막기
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
  clearLastInput();
  clearGuSelection();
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
    button.innerHTML = '<span class="gu-btn__name"></span><span class="gu-btn__price"></span>';
    button.querySelector('.gu-btn__name').textContent = district.name;
    item.appendChild(button);
    list.appendChild(item);
  });
}

// 현재 기준으로 버튼의 가격 글자와 지도 색을 다시 칠합니다.
function renderGuMap() {
  const basis = getPriceBasis();
  const prices = SEOUL_GU_DATA.districts.map(function (d) { return getGuPrice(d, basis); });

  SEOUL_GU_DATA.districts.forEach(function (district) {
    const price = getGuPrice(district, basis);
    const step = String(getColorStep(price, prices));
    const area = document.querySelector('.gu-map__area[data-gu="' + district.name + '"]');
    const label = document.querySelector('[data-gu-label="' + district.name + '"]');
    const button = document.querySelector('.gu-btn[data-gu="' + district.name + '"]');
    button.querySelector('.gu-btn__price').textContent = formatMoney(price);
    if (area) area.dataset.step = step;
    if (label) label.dataset.step = step;
  });
}

// 선택 표시(버튼 aria-pressed, 지도 테두리)를 한 구에만 남깁니다. name이 ''이면 모두 해제
function markSelectedGu(name) {
  document.querySelectorAll('.gu-btn').forEach(function (button) {
    button.setAttribute('aria-pressed', String(button.dataset.gu === name));
  });
  document.querySelectorAll('.gu-map__area, .gu-map__label').forEach(function (el) {
    const gu = el.dataset.gu || el.dataset.guLabel;
    el.classList.toggle('is-selected', gu === name);
  });
}

// 구를 고르면 그 구의 중간 거래가를 목표 주택 가격에 넣고 계산합니다.
function selectGu(name) {
  const district = findDistrict(name);
  const basis = getPriceBasis();
  const price = getGuPrice(district, basis);
  const basisText = basis === 'm84' && district.m84Median > 0 ? '전용 84㎡ 안팎' : '모든 면적';
  const status = document.getElementById('guStatus');

  setFieldValue('targetPrice', price);
  markSelectedGu(name);
  const result = runCalculation();

  if (result) {                                        // 분기: 계산 성공
    status.textContent = name + ' ' + basisText + ' 중간값 ' + formatMoney(price) + '을 목표 가격으로 계산했습니다. 결과: '
      + document.getElementById('resultTitle').textContent + '. ';
    status.insertAdjacentHTML('beforeend', '<a class="link" href="#resultCard">계산 결과 보기</a>');
  } else {                                             // 분기: 다른 칸에 오류가 있어 계산 못 함
    status.textContent = name + ' 중간값 ' + formatMoney(price) + '을 목표 가격에 넣었습니다. 위 입력칸의 오류를 고친 뒤 계산하기를 누르세요.';
  }
}

// 구 버튼이나 지도 영역을 눌렀을 때 (이벤트 위임: 목록과 지도에 하나씩만 연결)
function handleGuClick(event) {
  const target = event.target.closest('[data-gu]');
  if (target) selectGu(target.dataset.gu);
}

// 가격 기준(84㎡ / 모든 면적)을 바꾸면 다시 칠하고, 선택한 구가 있으면 다시 계산합니다.
function handleBasisChange() {
  renderGuMap();
  const selected = document.querySelector('.gu-btn[aria-pressed="true"]');
  if (selected) selectGu(selected.dataset.gu);
}

// 구 선택과 안내 문구를 처음 상태로 되돌립니다. (초기화 버튼)
function clearGuSelection() {
  markSelectedGu('');
  document.getElementById('guStatus').textContent = '구를 고르면 여기에 넣은 가격과 계산 결과가 표시됩니다.';
}

// 지도 기능을 준비합니다. 데이터 파일이 없으면 안내만 남깁니다.
function initGuMap() {
  if (typeof SEOUL_GU_DATA === 'undefined') {          // 분기: data/seoul-gu-prices.js 를 못 불러옴
    document.getElementById('guStatus').textContent = '구별 실거래가 자료를 불러오지 못했습니다. 위 계산기는 그대로 쓸 수 있습니다.';
    return;
  }
  buildGuList();
  renderGuMap();
  document.getElementById('guList').addEventListener('click', handleGuClick);
  document.getElementById('guMap').addEventListener('click', handleGuClick);
  document.querySelectorAll('input[name="priceBasis"]').forEach(function (radio) {
    radio.addEventListener('change', handleBasisChange);
  });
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
  document.getElementById('recalcButton').addEventListener('click', runCalculation);
  document.getElementById('resetButton').addEventListener('click', resetForm);
  watchImages();
  initGuMap();
  const chartCanvas = document.getElementById('chartCanvas');
  chartCanvas.addEventListener('pointermove', handleChartPointer);
  chartCanvas.addEventListener('pointerleave', hideChartPointer);
  window.addEventListener('resize', redrawChartOnResize);

  if (loadLastInput()) {                               // 분기: 저장된 입력이 있으면 복원 후 바로 계산
    runCalculation();
  }
}

document.addEventListener('DOMContentLoaded', init);
