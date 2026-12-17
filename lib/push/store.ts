import type { SupabaseClient } from "@supabase/supabase-js";
import { STALE_SENDING_MS, type LogRow, type Store, type Sub } from "./dispatch";
import type { PushTask } from "./plan";

interface LogDb {
  id: string;
  user_id: string;
  dedupe_key: string;
  status: LogRow["status"];
  attempts: number;
  delivered_sub_ids: string[] | null;
  next_retry_at: string | null;
  updated_at: string;
}

const toRow = (r: LogDb): LogRow => ({ id: r.id, userId: r.user_id, dedupeKey: r.dedupe_key, status: r.status, attempts: r.attempts, deliveredSubIds: r.delivered_sub_ids ?? [] });
const LOG_COLS = "id,user_id,dedupe_key,status,attempts,delivered_sub_ids,next_retry_at,updated_at";

const ymd = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

export function supabaseStore(db: SupabaseClient): Store {
  return {
    async listSubscriptions() {
      const { data, error } = await db.from("push_subscriptions").select("id,user_id,endpoint,p256dh,auth,timezone").limit(5000);
      if (error) throw new Error("subscriptions");
      const map = new Map<string, Sub[]>();
      for (const r of data ?? []) {
        const s: Sub = { id: r.id, userId: r.user_id, endpoint: r.endpoint, p256dh: r.p256dh, auth: r.auth, timezone: r.timezone };
        map.set(s.userId, [...(map.get(s.userId) ?? []), s]);
      }
      return map;
    },

    async listOpenTasks(userIds, now) {
      // 어느 시간대든 "오늘" 전후 하루를 덮도록 UTC 기준 ±2일만 읽는다(완료된 할 일은 읽지 않는다)
      const from = ymd(addDays(now, -2));
      const to = ymd(addDays(now, 2));
      const map = new Map<string, PushTask[]>();
      for (let i = 0; i < userIds.length; i += 100) {
        const chunk = userIds.slice(i, i + 100);
        const { data, error } = await db
          .from("tasks")
          .select("id,user_id,title,planned_date,due_date,due_time,is_completed,due_set_at,created_at")
          .in("user_id", chunk)
          .eq("is_completed", false)
          .or(`and(due_date.gte.${from},due_date.lte.${to}),and(due_date.is.null,planned_date.gte.${from},planned_date.lte.${to})`)
          .limit(5000);
        if (error) throw new Error("tasks");
        for (const r of data ?? []) {
          const t: PushTask = { id: r.id, title: r.title, plannedDate: r.planned_date, dueDate: r.due_date, dueTime: r.due_time, isCompleted: r.is_completed, dueSetAt: r.due_set_at, createdAt: r.created_at };
          map.set(r.user_id, [...(map.get(r.user_id) ?? []), t]);
        }
      }
      return map;
    },

    async claim(userId, dedupeKey, kind, now) {
      const ins = await db.from("notification_log").insert({ user_id: userId, dedupe_key: dedupeKey, kind, status: "sending", attempts: 0 }).select(LOG_COLS).single();
      if (!ins.error && ins.data) return toRow(ins.data as LogDb);
      if (ins.error?.code !== "23505") throw new Error("claim"); // 중복(이미 있음) 외의 오류
      const { data } = await db.from("notification_log").select(LOG_COLS).eq("user_id", userId).eq("dedupe_key", dedupeKey).maybeSingle();
      if (!data) return null;
      const row = data as LogDb;
      const due = row.status === "retry" && row.next_retry_at !== null && Date.parse(row.next_retry_at) <= now.getTime();
      const stale = row.status === "sending" && Date.parse(row.updated_at) < now.getTime() - STALE_SENDING_MS;
      if (!due && !stale) return null;
      // 낙관적 선점: 내가 읽은 상태·시각 그대로일 때만 가져온다(동시 실행 중 한 쪽만 성공)
      const { data: won } = await db
        .from("notification_log")
        .update({ status: "sending", updated_at: now.toISOString() })
        .eq("id", row.id)
        .eq("status", row.status)
        .eq("updated_at", row.updated_at)
        .select(LOG_COLS);
      return won && won.length === 1 ? toRow(won[0] as LogDb) : null;
    },

    async finish(id, p) {
      await db
        .from("notification_log")
        .update({ status: p.status, attempts: p.attempts, delivered_sub_ids: p.deliveredSubIds, next_retry_at: p.nextRetryAt?.toISOString() ?? null, last_error: p.lastError, updated_at: new Date().toISOString() })
        .eq("id", id);
    },

    async deleteSubscription(id) {
      await db.from("push_subscriptions").delete().eq("id", id);
    },

    async listPending(now) {
      const { data } = await db
        .from("notification_log")
        .select(LOG_COLS)
        .or(`and(status.eq.retry,next_retry_at.lte.${now.toISOString()}),and(status.eq.sending,updated_at.lt.${new Date(now.getTime() - STALE_SENDING_MS).toISOString()})`)
        .limit(500);
      return (data ?? []).map((r) => toRow(r as LogDb));
    },
  };
}
