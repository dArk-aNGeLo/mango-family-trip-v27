# 🥭 망고패밀리가 떴다! 시즌4 — 가족여행 오프라인 PWA (v27)

푸꾸옥 남부 3대 대가족 여행(10인, 2027.02.14~02.20)을 위한 정적 오프라인 PWA 가이드북입니다. GitHub Pages로 배포되며 외부 CDN·서버 없이 동작합니다.

> 기존 `mango-family-trip`(v26) 저장소와 완전히 분리된 **독립 병행 운영(v27) 저장소**입니다. 기존 앱, `localStorage` 데이터, Service Worker 캐시에 영향을 주지 않습니다.

## 1. 고정 접속 주소 (GitHub Pages)
- **가족 아카이브 홈**: `https://dark-angelo.github.io/mango-family-trip-v27/`
- **시즌4 가이드북**: `https://dark-angelo.github.io/mango-family-trip-v27/season4/`
- **부모님 큰글씨 전용 링크**: `https://dark-angelo.github.io/mango-family-trip-v27/season4/?mode=senior`

## 2. 아키텍처 & 오프라인 PWA
- **정적 모듈 구조**: Vanilla ES Modules(단방향 6계층) + 사전 컴파일 Tailwind CSS(`season4/styles/app.css`) + 로컬 번들 Leaflet 1.9.4
- **오프라인 지원**: 외부 CDN 의존성 0%, Service Worker(`season4/sw.js`) 프리캐시로 정적 자산·지도 이미지·기사님 주소 카드가 오프라인에서 동작
- **구버전 병행 호환**: `mango-s4-v27*` 범위 캐시 정리 및 비파괴 `localStorage` 마이그레이션으로 동일 도메인에서 v26과 안전하게 공존
- **지도 자동 전환**: 오프라인 상태에서 실지도 타일 로드 실패 시 일러스트 지도로 자동 폴백
- **장소·식당 추가**: 구글맵 공유 주소/좌표 복사·붙여넣기(`➕ 장소·식당 추가`)로 일정과 맛집 탭에 바로 반영

## 3. 2단계 암호화 & 보안 구조
- **Tier 1 · 가족 접속 게이트 (`season4/data/family.enc.json`)**
  - 영문+숫자 8자 이상 공용 암호로 복호화 (`PBKDF2-SHA256` 600,000회 + `AES-256-GCM` + AAD)
  - 기기 1회 기억(JWK `localStorage`) 옵션 제공 — 부모님 기기 자동 입장 지원
- **Tier 2 · 총무 예산 금고 (`season4/data/vault.enc.json`)**
  - 가족 암호와 분리된 별도 총무 암호, `extractable: false` 키를 RAM 클로저에만 유지(종료·잠금·유휴·큰글씨 전환 시 즉시 폐기)
  - 항목별 금액 선택 공개 토글 및 GitHub 발행 PAT도 RAM 전용
  - 로컬 지출/변동비 변경분은 매 저장 시 새 12바이트 IV의 `AES-256-GCM` 암호문으로만 보관
- **저장소 위생**: 개인 전화번호·실명·출생연도·평문 예산 금액은 저장소에 포함하지 않으며, `robots.txt` + `noindex, nofollow` + 엄격한 CSP(`script-src 'self'; style-src 'self'`)를 적용합니다.

## 4. 로컬 개발 · 검증 · 재암호화 명령어
```bash
# 로컬 정적 미리보기 (http://127.0.0.1:4173/mango-family-trip-v27/season4/)
npm run dev

# Tailwind CSS 빌드
npm run build:css

# 5단계 S/W 표준 검증 (문법/아키텍처 · 보안/PII · 자산/SW · 단위테스트 · 모바일 E2E)
npm run verify

# 암호화 데이터 재생성 (가족 / 총무)
FAMILY_PASSPHRASE=<PASS> node scripts/encrypt-data.mjs family <family.plain.json> season4/data/family.enc.json
VAULT_PASSPHRASE=<PASS> node scripts/encrypt-data.mjs vault <vault.plain.json> season4/data/vault.enc.json

# Git 히스토리 번들 암호화 백업 / 복원
HISTORY_PASSPHRASE=<PASS> node scripts/history-crypto.mjs --encrypt <backup.bundle> <backup.bundle.enc>
HISTORY_PASSPHRASE=<PASS> node scripts/history-crypto.mjs --decrypt <backup.bundle.enc> <restored.bundle>
```

> GitHub Actions(`.github/workflows/ci.yml`)는 `E2E_USE_FIXTURE=1` 모드로 동작하여 실제 암호를 저장소에 보관하지 않고도 모든 검증을 통과합니다.

## 5. 배너 이미지 교체
- `season4/assets/banner.jpg` 파일을 동일 파일명으로 교체한 뒤 커밋·푸시하면 아카이브 홈과 시즌4 가이드북 배너가 동시에 갱신됩니다.
