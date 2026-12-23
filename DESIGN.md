# DESIGN.md — 망고패밀리가 떴다 시즌4 오프라인 PWA

이 문서는 `mango-family-trip-v27`의 시각·레이아웃·접근성 기준을 고정하는 단일 디자인 규격서입니다. (Impeccable / Google Stitch 호환)

## 1. 대상 사용자 · 환경
- **사용자**: 3대 10인 대가족 (70대 시니어 부모님 포함, 40대 총무/진행, 10대~초등 자녀)
- **환경**: 푸꾸옥 현지 오프라인·저속 로밍 모바일 우선(PWA), 여행 전/후 PC(1280px+) 계획 검토 병행

## 2. 컬러 · 대비 토큰 (`tailwind.config.js`)
- 배경: `#faf8f5` (`bg-sand`), 표면: `#ffffff`, 보조 표면: `#f8fafc` (`bg-slate-50`)
- 주 색상(신뢰·이동): `ocean-700` / `ocean-800`
- 강조 색상(일정·알림·선택 핀): `sunset-700` / `sunset-800`
- 텍스트: `#0f172a` (`text-slate-900`), 보조 `#475569` (`text-slate-600`)
- **시니어 모드**: WCAG AAA 대비(≥ 7:1), 순백/순흑 베트남어 기사님 주소 카드

## 3. 타이포그래피 · 터치 타깃
- 숫자 정렬: 금액·환율·날짜·핀 번호에 `tabular-nums`
- 한글 줄바꿈: 카드·안내 문구에 `break-keep` 적용해 단어 중간 분리 방지
- 최소 터치 영역: 일반 버튼 `≥ 40~44px`, 시니어 모드·핵심 CTA `≥ 48px`

## 4. 브레이크포인트 레이아웃 규격
- **모바일 (`390×844` / `412×915`)**:
  - 상단 헤더 탭은 가로 스크롤 + 우측 페이드 힌트(`lg:hidden`)
  - 하단 고정 5버튼 퀵 내비게이션(`오늘` · `지도` · `맛집` · `기사님` · `큰글씨`, `md:hidden`), 시니어 모드에서는 숨김
  - 토스트 알림은 하단 퀵바 위로 안전 여백(`4.75rem + safe-area-inset-bottom`) 확보
- **태블릿 (`768px~1279px`)**: 상단 탭 바 줄바꿈(`lg:flex-wrap`), 하단 퀵바 숨김
- **데스크톱 (`1280×720+`)**:
  - 컨테이너 폭 `max-w-7xl`
  - 11개 메인 탭을 **단일 1행**(`xl:flex-nowrap`)으로 배치해 잘림·고아 탭 제거
  - 우측 상단 버튼(`🔔`, `🔗 공유`, `👴 큰글씨`, `🔒 잠금`)은 모두 `shrink-0 whitespace-nowrap`
  - 카드뉴스 히어로 `banner.jpg`(16:9) 위에는 텍스트를 덮지 않고 이미지 하단에 배지·제목·날짜 바 분리 배치

## 5. 일러스트 지도 핀 규격
- 좌표 해석 우선순위 (`resolveIllustratedPinPos`):
  1. `place.mapPos[day]` 정확한 일차별 좌표
  2. GPS(`lat, lng`) 역거리 가중(IDW) 보간
  3. 권역(`region`) 중심점 스냅
  4. 폴백 배치 + `≥ 4.2%` 근접 핀 자동 분리(`deconflictPinPositions`)
- 핀 기준점: 원형 번호 핀 중앙(`-translate-x-1/2 -translate-y-1/2`)을 SVG 점선 꼭짓점에 일치
- 라벨: `.planner-pin-label`을 핀 아래에 절대 배치해 중앙 정렬을 유지하고 `🏷️ 라벨 숨기기/보이기` 토글 제공

## 6. 품질 바닥선 · 검증
- 금지 사항: 인라인 `<script>`/`<style>`/`onclick=`/`style=""`, `innerHTML`, 외부 CDN, 평문 PII/예산/암호
- `season4/` 내 정적 파일과 `season4/sw.js` `PRECACHE_ASSETS`는 1:1 일치 유지, 배포 시 `CACHE_NAME` 증가
- 검증: `npm run verify` Layer 1~5 (모바일 `412×915`/`390×844` + 데스크톱 `1280×720` E2E + 오프라인 SW)
