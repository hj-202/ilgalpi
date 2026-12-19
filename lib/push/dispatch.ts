/*
 * 알림 발송 실행. 저장소(DB)와 전송(web-push)은 주입받아 단위 테스트할 수 있다.
 *
 * - 매 실행마다 "지금의" 할 일 상태로 규칙(plan.ts)을 다시 계산하므로 완료·삭제·마감 변경은 발송 직전에 반영된다.
 * - (사용자, dedupeKey)당 로그 한 줄을 먼저 선점(claim)한 쪽만 보낸다 → 중복 발송 방지.
 * - 기기(구독)별로 따로 보낸다. 한 기기의 실패가 다른 기기를 막지 않고, 이미 받은 기기에는 재시도에서 다시 보내지 않는다.
 * - 일시 오류(네트워크·5xx·429)는 최대 MAX_ATTEMPTS회까지 재시도하되, 그 시점에도 규칙이 같은 알림을 요구할 때만(유효 시간 안에서만) 보낸다.
 * - 'accepted'는 푸시 서비스가 요청을 받았다는 뜻이다. 실제 기기 수신 여부는 알 수 없어 따로 기록하지 않는다.
 */
import { planPushes, type PlannedPush, type PushTask } from "./plan";
import { DEFAULT_TZ, isValidTimeZone } from "./zone";

export const MAX_ATTEMPTS = 3;
export const STALE_SENDING_MS = 2 * 60_000;

export interface Sub {
  id: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  timezone: string;
}

export interface LogRow {
  id: string;
  userId: string;
  dedupeKey: string;
  status: "sending" | "accepted" | "retry" | "failed";
  attempts: number;
  deliveredSubIds: string[];
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
  kind: string;
}

export type SendResult = { ok: true } | { ok: false; gone: boolean; transient: boolean; error: string };

export interface Store {
  /** 푸시 구독이 있는 사용자별 구독 목록 */
  listSubscriptions(): Promise<Map<string, Sub[]>>;
  /** 해당 사용자들의 미완료 할 일(오늘 전후 범위) */
  listOpenTasks(userIds: string[], now: Date): Promise<Map<string, PushTask[]>>;
  /** 이 회차의 처리 권한을 얻으면 로그 행, 이미 처리됐거나 다른 실행이 처리 중이면 null */
  claim(userId: string, dedupeKey: string, kind: string, now: Date): Promise<LogRow | null>;
  finish(id: string, patch: { status: LogRow["status"]; attempts: number; deliveredSubIds: string[]; nextRetryAt: Date | null; lastError: string | null }): Promise<void>;
  deleteSubscription(id: string): Promise<void>;
  /** 재시도 대기 또는 오래 멈춘 처리 중 행(더는 유효하지 않으면 정리하려고) */
  listPending(now: Date): Promise<LogRow[]>;
}

export type Sender = (sub: Sub, payload: PushPayload) => Promise<SendResult>;

export interface Summary {
  users: number;
  planned: number;
  skippedAlreadyHandled: number;
  accepted: number;
  retry: number;
  failed: number;
  expired: number;
  goneSubscriptions: number;
}

/** 알림이 최종 'accepted'로 처리된 직후 호출된다(분석용). 실패해도 발송 처리에 영향을 주지 않는다 */
export type AcceptedHook = (e: { userId: string; kind: string; attempts: number; deviceCount: number; logId: string }) => void | Promise<void>;

export async function runDispatch(deps: { store: Store; send: Sender; now: Date; onAccepted?: AcceptedHook }): Promise<Summary> {
  const { store, send, now } = deps;
  const sum: Summary = { users: 0, planned: 0, skippedAlreadyHandled: 0, accepted: 0, retry: 0, failed: 0, expired: 0, goneSubscriptions: 0 };

  const subsByUser = await store.listSubscriptions();
  const userIds = [...subsByUser.keys()];
  sum.users = userIds.length;
  const pending = await store.listPending(now);
  if (userIds.length === 0 && pending.length === 0) return sum; // 대상이 없으면 더 조회하지 않는다

  const tasksByUser = userIds.length ? await store.listOpenTasks(userIds, now) : new Map<string, PushTask[]>();
  const stillWanted = new Set<string>();

  for (const [userId, subs] of subsByUser) {
    const tz = subs.map((s) => s.timezone).find(isValidTimeZone) ?? DEFAULT_TZ;
    const planned = planPushes({ tasks: tasksByUser.get(userId) ?? [], now, tz });
    for (const p of planned) {
      sum.planned += 1;
      stillWanted.add(`${userId}|${p.dedupeKey}`);
      const row = await store.claim(userId, p.dedupeKey, p.kind, now);
      if (!row) {
        sum.skippedAlreadyHandled += 1;
        continue;
      }
      await deliver({ store, send, now, row, subs, planned: p, sum, onAccepted: deps.onAccepted });
    }
  }

  // 재시도 대기였는데 지금은 규칙이 요구하지 않는 알림(완료·삭제·마감 변경·유효 시간 경과)은 정리한다
  for (const row of pending) {
    if (stillWanted.has(`${row.userId}|${row.dedupeKey}`)) continue;
    await store.finish(row.id, { status: "failed", attempts: row.attempts, deliveredSubIds: row.deliveredSubIds, nextRetryAt: null, lastError: "no-longer-valid" });
    sum.expired += 1;
  }
  return sum;
}

async function deliver(a: { store: Store; send: Sender; now: Date; row: LogRow; subs: Sub[]; planned: PlannedPush; sum: Summary; onAccepted?: AcceptedHook }) {
  const { store, send, now, row, subs, planned, sum } = a;
  const payload: PushPayload = { title: planned.title, body: planned.body, url: planned.url, tag: planned.tag, kind: planned.kind };
  const delivered = new Set(row.deliveredSubIds);
  let transient = 0;
  let lastError: string | null = null;

  for (const sub of subs) {
    if (delivered.has(sub.id)) continue; // 이미 받은 기기에는 다시 보내지 않는다
    let r: SendResult;
    try {
      r = await send(sub, payload);
    } catch (e) {
      r = { ok: false, gone: false, transient: true, error: e instanceof Error ? e.message.slice(0, 120) : "send-error" };
    }
    if (r.ok) delivered.add(sub.id);
    else if (r.gone) {
      await store.deleteSubscription(sub.id); // 만료·해지된 구독 정리
      sum.goneSubscriptions += 1;
    } else {
      lastError = r.error;
      if (r.transient) transient += 1;
    }
  }

  const attempts = row.attempts + 1;
  const deliveredSubIds = [...delivered];
  if (transient > 0 && attempts < MAX_ATTEMPTS) {
    await store.finish(row.id, { status: "retry", attempts, deliveredSubIds, nextRetryAt: new Date(now.getTime() + attempts * 60_000), lastError });
    sum.retry += 1;
    return;
  }
  const ok = deliveredSubIds.length > 0;
  await store.finish(row.id, { status: ok ? "accepted" : "failed", attempts, deliveredSubIds, nextRetryAt: null, lastError: ok ? null : (lastError ?? "no-subscription") });
  if (ok) {
    sum.accepted += 1;
    try {
      await a.onAccepted?.({ userId: row.userId, kind: planned.kind, attempts, deviceCount: deliveredSubIds.length, logId: row.id });
    } catch {
      /* 분석 오류는 발송에 영향을 주지 않는다 */
    }
  } else sum.failed += 1;
}
