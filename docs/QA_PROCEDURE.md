# QA 절차: 분석 데이터 오염 방지

운영(ilgalpi.vercel.app)에서 자동·수동 QA를 할 때 실제 사용자 분석(Mixpanel)에 이벤트가 섞이지 않게 하는 규칙.

## 앱의 안전장치
- 주소에 `?qa=1`이 있으면 그 **탭(세션) 전체**에서 Mixpanel을 켜지 않는다.
  - `lib/env.ts`의 `detectQaSession`이 `sessionStorage("ilgalpi:qa-session")`에 표시를 남기므로 페이지 이동·새로고침 후에도 유지된다(탭을 닫으면 해제).
  - Mixpanel SDK를 불러오기 **전에** 판단한다(`lib/analytics.ts`는 `collectAnalytics`가 false면 토큰 자체를 쓰지 않아 SDK를 로드·초기화하지 않는다).
- localhost·사설 IP·Preview 배포는 `?qa=1` 없이도 기존대로 수집하지 않는다.
- 일반 사용자(주소에 `qa=1` 없음)의 수집에는 영향이 없다.

## 운영 QA 규칙
1. 첫 접속은 항상 `?qa=1`을 붙인다. (`scripts/qa-guard.mjs`의 `qaUrl()`)
2. **네트워크 이중 차단**을 켠다: `*mixpanel.com*` 요청 차단 + `navigator.sendBeacon` 무력화. (`scripts/qa-guard.mjs`의 `launch()`가 기본으로 한다. 단순 `Network.setBlockedURLs`만으로는 새어 나간 사례가 있다.)
3. 격리 프로필(임시 user-data-dir)을 쓰고, 운영 사용자 데이터는 건드리지 않는다. Gemini API는 호출하지 않는다.
4. 끝나면 `mpRequests`가 0건인지 확인한다. 1건 이상이면 QA 실패로 보고 Mixpanel에 남았는지 확인한다.
5. 앱 코드를 바꾼 뒤에는 `VERCEL_ENV=production`·가짜 토큰으로 로컬 빌드해(`next start`) `?qa=1`이 있을 때 요청이 0건인지 먼저 검증한다.

## 이벤트 정리 기록(2026-12-16 확인, 삭제하지 않음)
확인용 조회: Mixpanel Live View에서 Device ID로 검색.

**QA로 확인(정황 일치: 실행 횟수·간격·Chrome/Mac/고양시/비로그인)** — 2026-12-16 19:53~19:54 KST, Onboarding Step Viewed 각 1건
- `$device:7f2be76b-f618-46d7-b7fc-9bb0087d7bfd`
- `$device:a7373b4a-4461-4b22-a8b0-9f1ea54336dc`
- `$device:5c1de370-c958-4e4c-9621-313828879e64`
- `$device:5abb13ad-08bf-4e29-9ec7-ce90b9e5cd61`

**QA 의심(미확정)** — 같은 환경(고양시·Mac)의 비로그인 `$device`, 2026-12-15 오전(이전 운영 QA 시간대)
- `$device:165dca61-5e40-4599-8886-0a5049e3e2d9` (12-15 07:50)
- `$device:015457ad-2357-43d0-bc55-74010fc642c2` (12-15 08:09)

**QA 아님으로 추정(고양시·Mac이지만 식별된 ID, 실제 사용 가능성)** — 정리 대상 아님
- `c0c14aa1-f48a-44f8-93e2-6eef3c580034` (12-16 13:02~13:03)
- `835fa021-4adb-45e4-98ab-8b218d069163` (12-15 13:03~13:04)

삭제·제외는 사용자가 직접 결정한다(Mixpanel에서 Device ID로 필터해 제외하거나 삭제).

## 서버 이벤트(Notification Sent)
- 푸시 발송 성공은 서버(`lib/push/analytics.ts`)에서 Mixpanel로 직접 보낸다. `NEXT_PUBLIC_DEPLOY_ENV=production`이고 `PUSH_QA_MODE`가 꺼져 있을 때만 전송한다(Preview·로컬·QA 모드는 0건).
- 브라우저 `?qa=1`은 서버 발송과 무관하므로, 운영에서 푸시 QA를 할 때는 실제 사용자 알림만 `Notification Sent`로 기록된다는 점에 유의한다(테스트 발송 API는 운영 빌드에서 닫혀 있다).
