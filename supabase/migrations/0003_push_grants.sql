-- Web Push 서버(service_role)에 필요한 최소 테이블 권한.
-- 0002에서 anon/authenticated 권한을 회수한 뒤, 이 프로젝트에는 service_role 기본 권한이 없어 발송·구독 API가 실패했다(운영 확인).
-- RLS는 그대로 켜져 있고 anon/authenticated는 계속 접근할 수 없다. 여러 번 실행해도 안전하다.

-- 구독: 발송 때 조회·만료 구독 삭제, 알림 토글의 등록(upsert)·갱신·해제
grant select, insert, update, delete on public.push_subscriptions to service_role;
-- 발송 기록: 중복 방지 선점(insert)·상태 갱신(update)·재시도 조회(select). delete는 QA 전용 경로에서만 쓰므로 주지 않는다.
grant select, insert, update on public.notification_log to service_role;
