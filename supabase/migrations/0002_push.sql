-- Web Push 알림(마감 임박·리마인드).
-- 주의: 운영 DB에는 최종 승인 전까지 적용하지 않는다. QA용 별도 Supabase 프로젝트에서 먼저 적용·검증한다.
-- 예약 실행(pg_cron)은 비밀 값이 필요해 이 파일이 아니라 docs/PUSH_SETUP.md의 SQL로 따로 등록한다.

-- 1) 마감을 처음 정했거나 바꾼 시각. "마감 1시간 이내에 새로 등록·변경한 할 일은 즉시 알림 생략" 판단에만 쓴다.
--    제목·소요시간 등 다른 수정은 이 값을 바꾸지 않는다. 클라이언트가 보낸 값은 무시하고 서버 시계로만 채운다.
alter table public.tasks add column if not exists due_set_at timestamptz;
update public.tasks set due_set_at = created_at where due_set_at is null;

create or replace function public.tasks_set_due_set_at() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.due_set_at := now();
  elsif new.due_date is distinct from old.due_date or new.due_time is distinct from old.due_time then
    new.due_set_at := now();
  else
    new.due_set_at := old.due_set_at;
  end if;
  return new;
end $$;

drop trigger if exists tasks_due_set_at on public.tasks;
create trigger tasks_due_set_at before insert or update on public.tasks
  for each row execute function public.tasks_set_due_set_at();

-- 2) 기기별 푸시 구독. 한 기기(endpoint)는 항상 로그인한 한 계정에만 연결된다.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  timezone text not null default 'Asia/Seoul',
  user_agent text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- 3) 발송 기록(중복 방지·재시도). 할 일 제목은 저장하지 않는다.
--    status: sending(처리 중) · accepted(푸시 서비스가 받음 — 기기 수신 확인이 아님) · retry(일시 오류, 재시도 대기) · failed
create table if not exists public.notification_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  dedupe_key text not null,
  kind text not null,
  status text not null check (status in ('sending','accepted','retry','failed')),
  attempts integer not null default 0,
  next_retry_at timestamptz,
  delivered_sub_ids uuid[] not null default '{}',
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index if not exists notification_log_retry_idx on public.notification_log (next_retry_at) where status = 'retry';

-- 서버(service role)만 접근한다: RLS를 켜고 정책을 만들지 않는다.
alter table public.push_subscriptions enable row level security;
alter table public.notification_log enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
revoke all on public.notification_log from anon, authenticated;

-- 4) 매분 호출 전 "할 일이 있는가"를 DB 안에서 가볍게 확인한다. 대상이 없으면 앱 API를 호출하지 않는다.
create or replace function public.push_has_work() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from (select distinct user_id, timezone from public.push_subscriptions) s
    cross join lateral (
      select (now() at time zone s.timezone)::date as d,
             extract(hour from (now() at time zone s.timezone)) * 60 + extract(minute from (now() at time zone s.timezone)) as m
    ) l
    where exists (
      select 1 from public.tasks t
      where t.user_id = s.user_id and not t.is_completed and (
        -- A형: 마감 60분 전 창(아직 마감 전) 안에 들어온 할 일이 있을 때만(하루 종일 호출하지 않아 무료 한도를 아낀다)
        (t.due_time is not null and t.due_date is not null
          and ((t.due_date + t.due_time::time) at time zone s.timezone) between now() and now() + interval '61 minutes')
        or (t.due_time is null and t.due_date = l.d and ((l.m >= 1080 and l.m < 1260) or (l.m >= 1380 and l.m < 1410)))
        or (t.due_date is null and t.planned_date = l.d and l.m >= 1380 and l.m < 1410)
      )
    )
  ) or exists (
    select 1 from public.notification_log where status = 'retry' and next_retry_at <= now()
  ) or exists (
    select 1 from public.notification_log where status = 'sending' and updated_at < now() - interval '2 minutes'
  );
$$;
revoke all on function public.push_has_work() from public, anon, authenticated;
