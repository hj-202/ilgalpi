# Web Push 알림 — 설정·QA·롤백

## 구조
- 알림은 **기기 단위**로 켠다. 토글 ON = 이 기기가 (시스템 권한 허용 + 푸시 구독 + 서버에 현재 계정으로 연결)된 상태. 받을 수 없으면 항상 OFF로 보인다.
- 계정에 기기가 여러 대여도 독립이다. 한 기기를 꺼도 다른 기기는 계속 받는다. 로그아웃 시 그 기기 구독은 해제된다.
- 발송: Supabase `pg_cron`이 매분 `push_has_work()`로 "할 일이 있는가"를 DB 안에서 확인하고, 있을 때만 `/api/push/dispatch`를 호출한다(추가 비용 없음).
- 규칙: `lib/push/plan.ts`(순수 함수·테스트) → 실행/중복 방지/재시도: `lib/push/dispatch.ts` → 저장소: `lib/push/store.ts`.
- 로그의 `accepted`는 "푸시 서비스가 요청을 받았다"는 뜻이다. 실제 기기 수신 여부는 알 수 없어 따로 기록하지 않는다.

## 1) QA용 Supabase 프로젝트 만들기 (운영과 완전 분리)
1. Supabase 대시보드 → New project(무료 플랜, **운영과 다른 프로젝트**). 무료 플랜은 활성 프로젝트 2개까지라 잔여 개수를 먼저 확인한다.
2. SQL Editor에서 `supabase/migrations/0001_init.sql` → `0002_push.sql` → `0003_push_grants.sql` 순서로 실행(0003은 service_role 최소 권한. 빠지면 발송·구독 API가 500).
3. Authentication → Providers → Google 설정, URL Configuration에 Preview 주소(아래)를 Redirect URL로 추가.
4. Extensions에서 `pg_cron`, `pg_net`을 켠다.
5. QA용 테스트 계정으로 Preview에서 한 번 로그인한 뒤, Authentication → Users에서 그 계정의 id(UUID)를 복사한다.

## 2) Vercel **Preview** 환경 변수 (Production에는 넣지 않는다)
| 이름 | 값 |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` | **QA 프로젝트**의 값 |
| `NEXT_PUBLIC_ALLOW_PREVIEW_SUPABASE` | `1` (Preview에서 위 QA 프로젝트를 쓰도록 허용) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | `npx web-push generate-vapid-keys` 결과(QA 전용 키) |
| `PUSH_CRON_SECRET` | 16자 이상 임의 문자열 |
| `PUSH_QA_MODE` | `1` |
| `PUSH_TEST_USER_IDS` | 테스트 계정 user id(쉼표로 여러 개) |

Preview에서도 Mixpanel 수집은 항상 꺼져 있다(`lib/env.ts`). 운영 값과 같은 이름을 Preview 범위에만 따로 넣는다.

## 3) 매분 실행 등록(QA 프로젝트 SQL Editor, 한 번)
```sql
-- 비밀 토큰은 Vault에 저장
select vault.create_secret('<PUSH_CRON_SECRET과 같은 값>', 'push_cron_secret');

select cron.schedule('push-dispatch', '* * * * *', $$
  select net.http_post(
    url := 'https://<Preview 주소>/api/push/dispatch',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret'), 'Content-Type', 'application/json'),
    body := '{}'::jsonb
  ) where public.push_has_work();
$$);
```
해제: `select cron.unschedule('push-dispatch');`

## 4) 아이폰 실기기 테스트
1. iOS 16.4 이상, **Safari**에서 Preview 주소(HTTPS)를 연다.
2. 공유 버튼 → **홈 화면에 추가** → 홈 화면의 "일갈피" 아이콘으로 앱을 연다(Safari 탭에서는 알림을 켤 수 없고 안내가 나온다).
3. 테스트 계정으로 Google 로그인 → 나의 기록 → **알림** 토글을 누르면 권한 창이 뜬다 → 허용.
4. 테스트 화면: `https://<Preview 주소>/qa-push` (허용된 테스트 계정·QA 환경에서만 보이고, 그 외에는 빈 화면/404). 종류별 **즉시 테스트 발송**, **예약 시각 시뮬레이션**(입력한 시각을 "지금"으로 보고 실제 규칙을 적용)을 쓴다.
5. 화면 잠금·앱 종료 상태에서 수신, 알림 아이콘·제목·본문, 알림 클릭 이동(날짜 홈 + 할 일 강조)을 확인한다.

## 5) QA 체크리스트
- PC(Chrome/Edge/Safari)·안드로이드·아이폰 홈 화면 앱 수신 / 잠금·종료 상태 수신
- A: 마감 1시간 전 1회, 제목만 수정해도 정상 발송, 1시간 이내 신규·마감 변경은 생략, 완료·삭제 시 미발송
- B: 18시 1차 → 완료 시 23시 미발송, 18시 이후 등록분 23시 발송, 23시 이후 등록분 생략, 같은 날짜 여러 건 통합
- C: 오늘 등록 미완료 23시 리마인드(하루 1회, 이전 날짜 제외), 23시 B+C 통합 1건
- 중복 방지(시뮬레이션을 같은 시각으로 두 번 실행해도 1회), 일시 오류 재시도, 여러 기기 중 일부 실패
- 토글: 권한 거부/미지원/iOS 일반 브라우저 안내, OFF 유지(새로고침·재접속), OFF 시 발송 중단
- 로그아웃·계정 변경 시 이전 계정 알림 미수신
- 알림 클릭: 열린 창 재사용, 삭제된 할 일은 날짜 홈, 로그인 필요 시 로그인 후 복귀
- 기존 기능 회귀(할 일 등록·완료·삭제·이동, 추천, 캘린더, 로그인, 기록)

## 6) 운영 적용(최종 승인 후에만)
1. 운영 Supabase에 `0002_push.sql` → `0003_push_grants.sql` 순서로 적용(기존 데이터는 삭제·변경 없음. `tasks.due_set_at` 컬럼 추가 + 백필 + 트리거, service_role 최소 권한).
2. 운영 Vercel Production 환경 변수 추가(운영용 VAPID 키, `PUSH_CRON_SECRET`. `PUSH_QA_MODE`·`PUSH_TEST_USER_IDS`·`NEXT_PUBLIC_ALLOW_PREVIEW_SUPABASE`는 넣지 않는다).
3. main 병합·배포 → 운영 Supabase에서 pg_cron 등록(주소만 운영 도메인으로).

## 롤백
- 알림만 즉시 중단: `select cron.unschedule('push-dispatch');` (앱은 그대로 동작)
- 코드: main에서 이 기능 커밋을 revert. DB 객체는 남겨 둬도 무해(`push_subscriptions`, `notification_log`, 트리거). 완전 제거: `drop trigger tasks_due_set_at on public.tasks; drop function public.tasks_set_due_set_at(); drop function public.push_has_work(); drop table public.notification_log, public.push_subscriptions; alter table public.tasks drop column due_set_at;`

## 자동 설정 스크립트
`node scripts/push-qa-setup.mjs`(점검만) / `--apply`(적용). 필요한 토큰은 본인 터미널 환경 변수로만 지정한다(채팅·저장소에 남기지 않는다). VAPID 키·`PUSH_CRON_SECRET`은 `.env.push-qa.local`(git 제외)에 이미 생성돼 있다. 운영 프로젝트와 같은 ref면 즉시 중단하고, 프로젝트 생성·플랜·결제는 하지 않는다.

## 비용 영향
- 추가 유료 서비스 없음: VAPID·`web-push`·푸시 전송 무료, Supabase `pg_cron`/`pg_net`·Vercel 함수는 기존 무료 한도 내.
- 할 일이 없으면 앱 API를 호출하지 않는다(`push_has_work()`가 false). 호출 시에도 구독 목록 + 해당 사용자의 미완료 할 일만 조회한다.

## 무료 한도 점검(QA·운영 이후 월간 추정)
Hobby(Vercel)·Free(Supabase)는 한도를 넘어도 **자동 청구되지 않고** 기능이 제한·중단된다. 아래는 한도 대비 추정이며, 정확한 수치는 각 대시보드 Usage 탭에서 확인한다(플랜 확인은 로그인 후에만 가능).
- **발송 API 호출**: `push_has_work()`가 "마감 60분 전 창 안의 할 일 / 18~21시·23~23:30 창 / 재시도 대기"가 있을 때만 호출한다. 최악(하루 종일 대상 있음)이어도 1,440회/일 ≈ 43,200회/월. Vercel Hobby 함수 호출 한도(월 약 1,000,000회) 대비 약 4%. 실제로는 대상이 있는 분만 호출하므로 훨씬 적다.
- **함수 실행 시간**: 호출 1회는 구독·할 일 2회 조회 + 전송으로 보통 1초 미만. 최악 43,200회 × 0.3초 ≈ 3.6시간/월이라 Hobby의 Active CPU 한도(월 약 4시간)에 근접할 수 있다 → 대상이 없는 분을 호출하지 않는 게이팅이 필수이고, 사용자가 늘면 실행 주기를 2~5분으로 늘리는 것이 무료 대안이다(마감 알림 오차 최대 5분).
- **Supabase**: 구독·로그 행은 사용자당 수십 행 수준(월 수 MB 이하, DB 500MB 대비 미미). pg_cron·pg_net은 무료 플랜에 포함. 로그는 필요 시 30일 이상 지난 행을 삭제하는 정리 작업을 추가할 수 있다.
- **주의**: 무료 Supabase 프로젝트는 일정 기간 활동이 없으면 일시 중지될 수 있다(QA 프로젝트). 운영 프로젝트는 이미 활동이 있다.

## 함수 지역(서울 icn1) 시험
- `vercel.json`의 `regions: ["icn1"]`은 `feat/web-push` 브랜치 배포에만 적용된다(프로젝트 설정은 iad1 그대로). main에 병합하면 운영에도 적용되므로 병합 전에 운영 적용 여부를 결정한다.
- 측정(Preview, 같은 방법): 푸시 API 응답 중앙값 약 1.9초(iad1) → 약 0.08~0.12초(icn1).
- 되돌리기: `vercel.json` 삭제(또는 `regions` 제거) 후 재배포. Hobby는 함수 지역을 1개만 지정할 수 있다.
