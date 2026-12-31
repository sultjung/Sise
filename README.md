# Baghdad Realty

[바그다드 부동산 시세](https://sultjung.github.io/Sise/)는 Ibaity의 바그다드 아파트 매매 호가를 비교합니다. 실거래와 현금 완납 사실은 따로 확인해야 합니다.

## 운영

- 매월 마지막 날 09시 30분 한국 시각에 GitHub Actions가 시세 수집을 한 번 시도합니다. 코드 변경과 수동 실행은 Ibaity 수집을 시작하지 않습니다.
- 공개 목록 전체에서 판매 상태를 재확인하고, 기본 집계 후보는 매물 상세 API와 대조합니다. 새 ID와 변경된 버전만 저장하고 수집일에 관측한 ID의 버전을 기록합니다. 미노출 매물은 최신 표본에서 빠지지만 이력은 유지합니다.
- 원문 조회 실패나 페이지 이상, 수집량 급감, 검증 통과율 저하 시 변경을 반영하지 않습니다. 마지막 정상 자료의 날짜를 사이트에 표시합니다. 예약 실행 후 Pages 갱신이 늦으면 기존 이력과 일치하는 main의 최신 장부도 확인합니다.
- 배포는 GitHub Actions의 Deploy Sise Pages 워크플로를 사용합니다 (Settings → Pages → Source: GitHub Actions). 저장소 Secret `GOOGLE_MAPS_API_KEY`를 배포 파일에만 삽입합니다. 브라우저용 키는 방문자에게 공개되므로 Google Cloud에서 웹사이트 및 Maps JavaScript API 제한을 설정해야 합니다. Google Maps 일반·위성 배경 지도와 기존 Leaflet 시세 오버레이를 함께 사용하며, 연결 실패 또는 사용자의 선택 시 OpenStreetMap으로 돌아갑니다. 엑셀은 xlsx-js-style을 사용합니다.
- 뉴스는 매일 12시 40분 한국 시각에 bismayah2026에서 이미 만든 요약의 표시용 필드만 동기화합니다. 같은 데이터는 재발행하지 않으며 Sise 뉴스 갱신 과정에서 AI를 호출하지 않습니다. 사이트는 data/news.json의 원문 확인 기사와 동기화된 기사 중 지명·부동산 주제·요약 버전을 통과한 기사를 표시합니다. 자동 번역은 별도 표기합니다. 뉴스는 가격 산정에 쓰지 않습니다.

## 검증

저장소 루트에서 아래 명령으로 실행합니다.

```sh
python3 -m unittest discover -s tests
node tests/pricing.cjs
python3 -m http.server 8000
```

브라우저에서 http://localhost:8000 을 열어 기간, 통화, 지역, 그래프, 엑셀을 확인합니다. scripts/scrape_ibaity.py는 실제 장부를 변경하므로 테스트에서는 임시 폴더를 사용합니다.

## 파일 구성

- scripts/scrape_ibaity.py는 수집과 상세 원문 대조, sale_terms.py는 아랍어·영어 조건 분류, validation.py는 검증과 변경 이력, region_stats.py는 지역 매핑을 담당합니다.
- assets/pricing.js가 표본과 지표를 공통 계산합니다. 지도, 그래프, 엑셀, 뉴스, 화면 제어는 별도 파일입니다.
- [자료 기준과 한계](data/README.md)를 참고하세요.
