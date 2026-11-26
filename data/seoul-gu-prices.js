/*
  서울 구별 아파트 매매 중간 거래가 (단위: 만원)
  출처: 국토교통부 실거래가 공개시스템, 아파트(매매), 계약일 2025-11-27 ~ 2026-11-26
  해제된 거래 2023건 제외, 사용 63918건. data/build-gu-data.mjs 로 생성.
  allMedian: 모든 면적의 중간값, m84Median: 전용 80~86㎡(84㎡ 안팎)의 중간값
*/
const SEOUL_GU_DATA = {
  period: '2025-11-27 ~ 2026-11-26',
  source: '국토교통부 실거래가 공개시스템',
  districts: [
    { name: '강남구', allMedian: 260000, allCount: 2399, m84Median: 300000, m84Count: 534 },
    { name: '강동구', allMedian: 133000, allCount: 3107, m84Median: 148000, m84Count: 1196 },
    { name: '강북구', allMedian: 71200, allCount: 1501, m84Median: 75500, m84Count: 649 },
    { name: '강서구', allMedian: 88300, allCount: 4305, m84Median: 104750, m84Count: 1434 },
    { name: '관악구', allMedian: 85000, allCount: 2300, m84Median: 95500, m84Count: 772 },
    { name: '광진구', allMedian: 148250, allCount: 920, m84Median: 185000, m84Count: 310 },
    { name: '구로구', allMedian: 70000, allCount: 3896, m84Median: 80750, m84Count: 1306 },
    { name: '금천구', allMedian: 60000, allCount: 1301, m84Median: 72000, m84Count: 431 },
    { name: '노원구', allMedian: 62500, allCount: 7546, m84Median: 83000, m84Count: 1497 },
    { name: '도봉구', allMedian: 54500, allCount: 2802, m84Median: 62000, m84Count: 935 },
    { name: '동대문구', allMedian: 92000, allCount: 3056, m84Median: 107250, m84Count: 1030 },
    { name: '동작구', allMedian: 144000, allCount: 2133, m84Median: 154000, m84Count: 888 },
    { name: '마포구', allMedian: 145000, allCount: 1777, m84Median: 151500, m84Count: 686 },
    { name: '서대문구', allMedian: 100500, allCount: 2501, m84Median: 110000, m84Count: 992 },
    { name: '서초구', allMedian: 228000, allCount: 1977, m84Median: 262000, m84Count: 513 },
    { name: '성동구', allMedian: 168500, allCount: 1457, m84Median: 180000, m84Count: 520 },
    { name: '성북구', allMedian: 93000, allCount: 3715, m84Median: 97500, m84Count: 1394 },
    { name: '송파구', allMedian: 179000, allCount: 3884, m84Median: 216500, m84Count: 1337 },
    { name: '양천구', allMedian: 110000, allCount: 2369, m84Median: 115000, m84Count: 864 },
    { name: '영등포구', allMedian: 120000, allCount: 2792, m84Median: 133000, m84Count: 916 },
    { name: '용산구', allMedian: 204500, allCount: 922, m84Median: 193900, m84Count: 221 },
    { name: '은평구', allMedian: 85500, allCount: 3142, m84Median: 92500, m84Count: 1255 },
    { name: '종로구', allMedian: 99000, allCount: 530, m84Median: 120000, m84Count: 145 },
    { name: '중구', allMedian: 131000, allCount: 823, m84Median: 159500, m84Count: 235 },
    { name: '중랑구', allMedian: 64500, allCount: 2763, m84Median: 75900, m84Count: 908 }
  ]
};
