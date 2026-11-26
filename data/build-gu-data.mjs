/*
  자료 준비용 스크립트 (웹앱에 포함되지 않음, 한 번만 실행)
  실행: node data/build-gu-data.mjs
  입력: data/raw/ 의 국토교통부 실거래가 CSV(아파트 매매, EUC-KR)
        data/raw/boundary/seoul_municipalities_geo_simple.json (통계청 2013 행정구역경계)
  출력: data/seoul-gu-prices.js  (구별 중간 거래가, 브라우저에서 그대로 읽는 JS 파일)
        data/seoul-gu-map.svg.html (index.html 에 붙여 넣을 SVG 지도 조각)
*/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const rawDir = path.join(here, 'raw');
const csvFile = fs.readdirSync(rawDir).find((f) => f.endsWith('.csv'));
const text = new TextDecoder('euc-kr').decode(fs.readFileSync(path.join(rawDir, csvFile)));

// 따옴표로 감싼 CSV 한 줄을 칸 배열로 나눕니다
function splitCsvLine(line) {
  const cells = [];
  let cur = '', quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) { cells.push(cur); cur = ''; }
    else cur += ch;
  }
  cells.push(cur);
  return cells;
}

const lines = text.split(/\r?\n/);
const period = (lines.find((l) => l.includes('계약일자 :')) || '').replace(/"/g, '').replace('계약일자 :', '').trim();
const headerIndex = lines.findIndex((l) => l.startsWith('"NO"'));
const header = splitCsvLine(lines[headerIndex]);
const col = (name) => header.indexOf(name);
const C = { sgg: col('시군구'), area: col('전용면적(㎡)'), price: col('거래금액(만원)'), cancel: col('해제사유발생일') };

const byGu = {};
let used = 0, cancelled = 0;
for (const line of lines.slice(headerIndex + 1)) {
  if (!line.trim()) continue;
  const c = splitCsvLine(line);
  if (c[C.cancel] && c[C.cancel] !== '-') { cancelled++; continue; }     // 해제된 거래 제외
  const gu = c[C.sgg].split(' ')[1];
  const price = Number(c[C.price].replace(/,/g, ''));
  const area = Number(c[C.area]);
  if (!gu || !price) continue;
  byGu[gu] ??= { all: [], m84: [] };
  byGu[gu].all.push(price);
  if (area >= 80 && area < 86) byGu[gu].m84.push(price);                // 전용 84㎡ 안팎
  used++;
}

const median = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

// ----- SVG 지도 -----
const geo = JSON.parse(fs.readFileSync(path.join(rawDir, 'boundary', 'seoul_municipalities_geo_simple.json'), 'utf8'));
const pts = geo.features.flatMap((f) => f.geometry.coordinates.flat());
const lon0 = Math.min(...pts.map((p) => p[0])), lon1 = Math.max(...pts.map((p) => p[0]));
const lat0 = Math.min(...pts.map((p) => p[1])), lat1 = Math.max(...pts.map((p) => p[1]));
const kx = Math.cos(((lat0 + lat1) / 2) * Math.PI / 180);
const W = 600, scale = W / ((lon1 - lon0) * kx), H = Math.round((lat1 - lat0) * scale);
const P = ([lon, lat]) => [(lon - lon0) * kx * scale, (lat1 - lat) * scale];
const r1 = (n) => Math.round(n * 10) / 10;

function centroid(ring) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x0, y0] = ring[i], [x1, y1] = ring[i + 1], k = x0 * y1 - x1 * y0;
    a += k; cx += (x0 + x1) * k; cy += (y0 + y1) * k;
  }
  return [cx / (3 * a), cy / (3 * a)];
}

const gus = [];
const paths = geo.features.map((f) => {
  const name = f.properties.name;
  const ring = f.geometry.coordinates[0].map(P);
  const d = 'M' + ring.map(([x, y]) => r1(x) + ' ' + r1(y)).join('L') + 'Z';
  const [cx, cy] = centroid(ring);
  gus.push({ name, cx: r1(cx), cy: r1(cy) });
  return `    <path class="gu-map__area" data-gu="${name}" d="${d}"/>`;
});
const labels = gus.map((g) => `    <text class="gu-map__label" data-gu-label="${g.name}" x="${g.cx}" y="${g.cy}">${g.name}</text>`);

const svg = [
  `<svg class="gu-map__svg" id="guMap" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="서울 25개 구를 아파트 중간 거래가에 따라 5단계 파랑으로 칠한 지도. 같은 내용을 왼쪽 구 버튼 목록에서 고를 수 있습니다." focusable="false">`,
  '  <g class="gu-map__areas">', ...paths, '  </g>',
  '  <g class="gu-map__labels">', ...labels, '  </g>',
  '</svg>'
].join('\n');
fs.writeFileSync(path.join(here, 'seoul-gu-map.svg.html'), svg + '\n');

// ----- 구별 데이터 (가나다순) -----
const names = geo.features.map((f) => f.properties.name).sort((a, b) => a.localeCompare(b, 'ko'));
const rows = names.map((name) => {
  const g = byGu[name] || { all: [], m84: [] };
  return `    { name: '${name}', allMedian: ${median(g.all)}, allCount: ${g.all.length}, m84Median: ${g.m84.length ? median(g.m84) : 0}, m84Count: ${g.m84.length} }`;
});
const js = `/*
  서울 구별 아파트 매매 중간 거래가 (단위: 만원)
  출처: 국토교통부 실거래가 공개시스템, 아파트(매매), 계약일 ${period}
  해제된 거래 ${cancelled}건 제외, 사용 ${used}건. data/build-gu-data.mjs 로 생성.
  allMedian: 모든 면적의 중간값, m84Median: 전용 80~86㎡(84㎡ 안팎)의 중간값
*/
const SEOUL_GU_DATA = {
  period: '${period}',
  source: '국토교통부 실거래가 공개시스템',
  districts: [
${rows.join(',\n')}
  ]
};
`;
fs.writeFileSync(path.join(here, 'seoul-gu-prices.js'), js);
console.log({ period, used, cancelled, W, H, gus: names.length });
