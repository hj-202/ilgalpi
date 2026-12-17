import { describe, expect, it } from "vitest";
import { MAX_ATTEMPTS, runDispatch, type LogRow, type PushPayload, type SendResult, type Sender, type Store, type Sub } from "@/lib/push/dispatch";
import type { PushTask } from "@/lib/push/plan";

const NOW = new Date("2026-12-20T14:10:00+09:00");
const sub = (id: string, userId = "u1"): Sub => ({ id, userId, endpoint: `https://push.example/${id}`, p256dh: "k", auth: "a", timezone: "Asia/Seoul" });
const dueTask = (over: Partial<PushTask> = {}): PushTask => ({ id: "t1", title: "제안서", plannedDate: "2026-12-20", dueDate: "2026-12-20", dueTime: "15:00", isCompleted: false, dueSetAt: "2026-12-19T10:00:00+09:00", createdAt: "2026-12-19T10:00:00+09:00", ...over });

/** 메모리 저장소(claim·finish 의미는 실제 구현과 같다) */
function memStore(subs: Sub[], tasks: PushTask[]) {
  const logs = new Map<string, LogRow & { nextRetryAt: Date | null; kind: string; lastError: string | null }>();
  const store: Store & { logs: typeof logs; subs: Sub[] } = {
    logs,
    subs,
    async listSubscriptions() {
      const m = new Map<string, Sub[]>();
      for (const s of store.subs) m.set(s.userId, [...(m.get(s.userId) ?? []), s]);
      return m;
    },
    async listOpenTasks(ids) {
      return new Map(ids.map((id) => [id, tasks]));
    },
    async claim(userId, key, kind, now) {
      const k = `${userId}|${key}`;
      const row = logs.get(k);
      if (!row) {
        const n = { id: k, userId, dedupeKey: key, status: "sending" as const, attempts: 0, deliveredSubIds: [], nextRetryAt: null, kind, lastError: null };
        logs.set(k, n);
        return n;
      }
      if (row.status === "retry" && row.nextRetryAt && row.nextRetryAt <= now) {
        row.status = "sending";
        return row;
      }
      return null;
    },
    async finish(id, p) {
      const r = logs.get(id)!;
      Object.assign(r, { status: p.status, attempts: p.attempts, deliveredSubIds: p.deliveredSubIds, nextRetryAt: p.nextRetryAt, lastError: p.lastError });
    },
    async deleteSubscription(id) {
      store.subs = store.subs.filter((s) => s.id !== id);
    },
    async listPending(now) {
      return [...logs.values()].filter((r) => r.status === "retry" && r.nextRetryAt && r.nextRetryAt <= now);
    },
  };
  return store;
}

const ok: SendResult = { ok: true };
const transient: SendResult = { ok: false, gone: false, transient: true, error: "http-503" };
const gone: SendResult = { ok: false, gone: true, transient: false, error: "http-410" };

function sender(plan: Record<string, SendResult[]>) {
  const calls: Array<{ sub: string; payload: PushPayload }> = [];
  const idx: Record<string, number> = {};
  const send: Sender = async (s, payload) => {
    calls.push({ sub: s.id, payload });
    const list = plan[s.id] ?? [ok];
    const i = idx[s.id] ?? 0;
    idx[s.id] = i + 1;
    return list[Math.min(i, list.length - 1)];
  };
  return { send, calls };
}

describe("발송 실행", () => {
  it("대상이 없으면 할 일을 조회하지 않고 끝낸다", async () => {
    let queried = false;
    const store = memStore([], []);
    store.listOpenTasks = async () => {
      queried = true;
      return new Map();
    };
    const r = await runDispatch({ store, send: sender({}).send, now: NOW });
    expect(queried).toBe(false);
    expect(r.users).toBe(0);
  });

  it("같은 회차는 여러 번 실행해도 한 번만 보낸다(중복 방지)", async () => {
    const store = memStore([sub("s1")], [dueTask()]);
    const { send, calls } = sender({});
    await runDispatch({ store, send, now: NOW });
    await runDispatch({ store, send, now: new Date(NOW.getTime() + 60_000) });
    expect(calls).toHaveLength(1);
    expect(calls[0].payload.body).toBe("‘제안서’ 마감까지 50분 남았어요.");
    expect([...store.logs.values()][0].status).toBe("accepted");
  });

  it("여러 기기: 한 기기가 실패해도 다른 기기에는 보내고, 재시도에서는 실패한 기기에만 다시 보낸다", async () => {
    const store = memStore([sub("a"), sub("b")], [dueTask()]);
    const { send, calls } = sender({ a: [transient, ok], b: [ok] });
    const r1 = await runDispatch({ store, send, now: NOW });
    expect(r1.retry).toBe(1);
    expect(calls.map((c) => c.sub)).toEqual(["a", "b"]);
    const r2 = await runDispatch({ store, send, now: new Date(NOW.getTime() + 61_000) });
    expect(calls.map((c) => c.sub)).toEqual(["a", "b", "a"]); // b에는 다시 보내지 않는다
    expect(r2.accepted).toBe(1);
  });

  it("일시 오류는 제한 횟수까지만 재시도한다", async () => {
    const store = memStore([sub("a")], [dueTask({ dueTime: "15:10" })]);
    const { send, calls } = sender({ a: [transient] });
    let t = NOW.getTime();
    for (let i = 0; i < 6; i += 1) {
      await runDispatch({ store, send, now: new Date(t) });
      t += 3 * 60_000;
    }
    expect(calls).toHaveLength(MAX_ATTEMPTS);
    expect([...store.logs.values()][0].status).toBe("failed");
  });

  it("만료된 구독(410)은 정리하고, 남은 기기는 정상 발송한다", async () => {
    const store = memStore([sub("a"), sub("b")], [dueTask()]);
    const { send } = sender({ a: [gone], b: [ok] });
    const r = await runDispatch({ store, send, now: NOW });
    expect(r.goneSubscriptions).toBe(1);
    expect(store.subs.map((s) => s.id)).toEqual(["b"]);
    expect(r.accepted).toBe(1);
  });

  it("재시도 대기 중 완료·삭제되면 더는 보내지 않고 정리한다", async () => {
    const tasks = [dueTask()];
    const store = memStore([sub("a")], tasks);
    const { send, calls } = sender({ a: [transient] });
    await runDispatch({ store, send, now: NOW });
    tasks[0] = { ...tasks[0], isCompleted: true }; // 사용자가 그 사이 완료
    const store2 = store;
    store2.listOpenTasks = async (ids) => new Map(ids.map((id) => [id, tasks.filter((t) => !t.isCompleted)]));
    const r = await runDispatch({ store: store2, send, now: new Date(NOW.getTime() + 61_000) });
    expect(calls).toHaveLength(1);
    expect(r.expired).toBe(1);
    expect([...store.logs.values()][0].status).toBe("failed");
  });

  it("마감이 이미 지났으면 재시도하지 않는다", async () => {
    const store = memStore([sub("a")], [dueTask()]);
    const { send, calls } = sender({ a: [transient] });
    await runDispatch({ store, send, now: new Date("2026-12-20T14:58:00+09:00") });
    const r = await runDispatch({ store, send, now: new Date("2026-12-20T15:01:00+09:00") });
    expect(calls).toHaveLength(1);
    expect(r.expired).toBe(1);
  });

  it("구독이 없는 사용자에게는 보내지 않는다(알림 OFF = 구독 삭제)", async () => {
    const store = memStore([], [dueTask()]);
    const { send, calls } = sender({});
    await runDispatch({ store, send, now: NOW });
    expect(calls).toHaveLength(0);
  });

  it("다른 사용자의 구독으로는 보내지 않는다", async () => {
    const store = memStore([sub("a", "u1"), sub("z", "u2")], [dueTask()]);
    store.listOpenTasks = async () => new Map([["u1", [dueTask()]]]); // u2는 할 일이 없다
    const { send, calls } = sender({});
    await runDispatch({ store, send, now: NOW });
    expect(calls.map((c) => c.sub)).toEqual(["a"]);
  });
});
