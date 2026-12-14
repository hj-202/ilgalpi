import { describe, expect, it } from "vitest";
import { fetchAccount, importLocal } from "@/lib/account/remote";
import { decideImport, nextLedger, parseImportFlag, serializeLedger, type ImportDecision } from "@/lib/importPlan";
import { createEmptyState } from "@/lib/storage";
import type { AppState, Project, Task } from "@/lib/types";

const NOW = new Date("2026-12-16T09:00:00.000Z");
const mk = (id: string, over: Partial<Task> = {}): Task => ({
  id, projectId: null, title: `할 일 ${id}`, plannedDate: "2026-12-15", dueDate: null, dueTime: null, importance: "medium", effort: null, legacyMinutes: null,
  isCompleted: false, completedAt: null, createdAt: "2026-12-15T01:00:00.000Z", updatedAt: "2026-12-15T01:00:00.000Z", ...over,
});
const proj = (id: string): Project => ({ id, name: `프로젝트 ${id}`, createdAt: "2026-12-10T00:00:00.000Z", updatedAt: "2026-12-10T00:00:00.000Z" });
const app = (tasks: Task[], projects: Project[] = []): AppState => ({ ...createEmptyState(), tasks, projects });

/** 메모리 Supabase 대역: 계정(uid)별 테이블 */
function fakeSb() {
  const db: Record<string, Record<string, unknown>[]> = { projects: [], tasks: [], daily_available: [], recommendations: [], user_preferences: [] };
  const keyOf = (t: string, r: Record<string, unknown>) => (t === "daily_available" ? r.day : t === "recommendations" ? r.plan_date : r.id);
  let failNext = false;
  const sb = {
    from: (t: string) => ({
      select: () => ({ order: () => ({ range: async (a: number, b: number) => ({ data: db[t].slice(a, b + 1), error: null }) }) }),
      upsert: async (rows: Record<string, unknown>[]) => {
        if (failNext) return { error: { code: "boom" } };
        for (const r of rows) {
          const i = db[t].findIndex((x) => keyOf(t, x) === keyOf(t, r));
          if (i >= 0) db[t][i] = r;
          else db[t].push(r);
        }
        return { error: null };
      },
      delete: () => ({ eq: () => ({ in: async (_c: string, ids: unknown[]) => ((db[t] = db[t].filter((x) => !ids.includes(keyOf(t, x)))), { error: null }) }) }),
    }),
  };
  return { sb: sb as never, db, failNext: () => (failNext = true), recover: () => (failNext = false) };
}

/** 스토어의 로그인 직후 흐름과 같은 순서: 결정 → (자동이거나 확인 후) 연동 → 검증 후 이력 갱신 */
async function login(s: ReturnType<typeof fakeSb>, flagRaw: string | null, guest: AppState, opts: { otherHandled?: boolean; accept?: boolean } = {}) {
  const server = await fetchAccount(s.sb);
  const flag = parseImportFlag(flagRaw);
  const d: ImportDecision = decideImport({ flag, guest, server, otherAccountHandled: !!opts.otherHandled });
  let flagAfter = flagRaw;
  let ran = false;
  const finish = async (local: AppState) => {
    ran = true;
    const res = await importLocal(s.sb, "u", local);
    if (res.ok) flagAfter = serializeLedger(nextLedger(flag.kind === "ledger" ? flag.ledger : null, guest, NOW));
    return res.ok;
  };
  if (d.action === "first-auto" || (d.action === "first-ask" && opts.accept)) await finish(guest);
  else if (d.action === "first-ask") flagAfter = "declined";
  else if (d.action === "auto-new" || (d.action === "ask-new" && opts.accept)) await finish(d.plan.local);
  else if (d.action === "ask-new") flagAfter = serializeLedger(nextLedger(flag.kind === "ledger" ? flag.ledger : null, guest, NOW));
  else if (d.action === "record-only" && flag.kind === "legacy") flagAfter = serializeLedger(nextLedger(null, guest, NOW));
  return { d, flagAfter, ran, ids: s.db.tasks.map((r) => r.id as string).sort() };
}

describe("재로그인 시 신규 비회원 기록 연동", () => {
  it("최초 로그인: 기존 비회원 기록 전체를 자동 연동하고 이력을 남긴다", async () => {
    const s = fakeSb();
    const guest = app([mk("a"), mk("b")], [proj("p")]);
    const r = await login(s, null, guest);
    expect(r.d.action).toBe("first-auto");
    expect(r.ids).toEqual(["a", "b"]);
    const f = parseImportFlag(r.flagAfter);
    expect(f.kind === "ledger" && f.ledger.tasks.sort()).toEqual(["a", "b"]);
  });

  it("로그아웃 → 새 할 일 → 같은 계정 재로그인: 새 기록만 올라가고 중복이 없다", async () => {
    const s = fakeSb();
    const guest0 = app([mk("a"), mk("b")]);
    const first = await login(s, null, guest0);
    const guest1 = app([...guest0.tasks, mk("c", { plannedDate: "2026-12-16" })]);
    const r = await login(s, first.flagAfter, guest1);
    expect(r.d.action).toBe("auto-new");
    expect(r.ids).toEqual(["a", "b", "c"]);
    // 반복 로그인: 더 올릴 것이 없고 중복도 없다
    const again = await login(s, r.flagAfter, guest1);
    expect(again.ran).toBe(false);
    expect(again.ids).toEqual(["a", "b", "c"]);
  });

  it("계정에서 삭제한 기록은 비회원 사본이 남아 있어도 되살아나지 않는다", async () => {
    const s = fakeSb();
    const guest0 = app([mk("a"), mk("b")]);
    const first = await login(s, null, guest0);
    s.db.tasks = s.db.tasks.filter((r) => r.id !== "a"); // 다른 기기에서 삭제
    const guest1 = app([...guest0.tasks, mk("c")]);
    const r = await login(s, first.flagAfter, guest1);
    expect(r.ids).toEqual(["b", "c"]);
  });

  it("다른 기기에서 수정한 기록은 덮어쓰지 않는다(서버 최신 유지)", async () => {
    const s = fakeSb();
    const guest0 = app([mk("a")]);
    const first = await login(s, null, guest0);
    s.db.tasks[0] = { ...s.db.tasks[0], title: "서버에서 수정", is_completed: true, updated_at: "2026-12-16T05:00:00.000Z" };
    const guest1 = app([mk("a", { title: "비회원에서 수정", updatedAt: "2026-12-16T08:00:00.000Z" }), mk("c")]);
    await login(s, first.flagAfter, guest1);
    const a = s.db.tasks.find((r) => r.id === "a")!;
    expect(a.title).toBe("서버에서 수정");
    expect(a.is_completed).toBe(true);
    expect(s.db.tasks.some((r) => r.id === "c")).toBe(true);
  });

  it("새 할 일이 이미 서버에서 지운 프로젝트를 쓰면 그 프로젝트만 필요한 만큼 함께 올린다", async () => {
    const s = fakeSb();
    const guest0 = app([mk("a", { projectId: "p" })], [proj("p")]);
    const first = await login(s, null, guest0);
    s.db.projects = [];
    s.db.tasks = [];
    const guest1 = app([...guest0.tasks, mk("n", { projectId: "p" })], guest0.projects);
    const r = await login(s, first.flagAfter, guest1);
    expect(r.ids).toEqual(["n"]);
    expect(s.db.projects.map((p) => p.id)).toEqual(["p"]);
  });

  it("기존 플래그만 있는 사용자(legacy 'done'): 새 기록과 삭제된 기록을 구분할 수 없으므로 자동 연동하지 않고 확인한다", async () => {
    const s = fakeSb();
    const guest0 = app([mk("a"), mk("b")]);
    await login(s, null, guest0); // 가져온 상태
    s.db.tasks = s.db.tasks.filter((r) => r.id !== "a"); // 서버에서 삭제
    const guest1 = app([...guest0.tasks, mk("c", { plannedDate: "2026-12-16" })]);
    const r = await login(s, "done", guest1);
    expect(r.d.action).toBe("ask-new");
    expect(r.ran).toBe(false);
    expect(r.ids).toEqual(["b"]); // 확인 전에는 아무것도 올리지 않는다
    if (r.d.action === "ask-new") expect(r.d.plan.tasks).toBe(2); // 후보 a(삭제됨)·c(새 기록) — 사용자가 판단
  });

  it("legacy: 사용자가 확인(가져오기)하면 후보를 올리고 이후부터는 이력 기준으로 새 기록만 처리한다", async () => {
    const s = fakeSb();
    const guest = app([mk("b"), mk("c", { plannedDate: "2026-12-16" })]);
    s.db.tasks = [{ ...(await (async () => { const t = fakeSb(); await importLocal(t.sb, "u", app([mk("b")])); return t.db.tasks[0]; })()) }];
    const r = await login(s, "done", guest, { accept: true });
    expect(r.ids).toEqual(["b", "c"]);
    expect(parseImportFlag(r.flagAfter).kind).toBe("ledger");
    const next = await login(s, r.flagAfter, app([...guest.tasks, mk("d")]));
    expect(next.d.action).toBe("auto-new");
    expect(next.ids).toEqual(["b", "c", "d"]);
  });

  it("legacy: 건너뛰면 이력만 남기고 비회원 원본은 그대로이며, 이후 새 기록은 다시 연동 대상", async () => {
    const s = fakeSb();
    const guest = app([mk("c")]);
    const r = await login(s, "done", guest, { accept: false });
    expect(r.d.action).toBe("ask-new");
    expect(r.ids).toEqual([]);
    expect(guest.tasks).toHaveLength(1);
    const next = await login(s, r.flagAfter, app([...guest.tasks, mk("d")]));
    expect(next.ids).toEqual(["d"]);
  });

  it("legacy: 서버에 없는 비회원 기록이 없으면 확인 없이 이력만 기록한다", async () => {
    const s = fakeSb();
    const guest = app([mk("a")]);
    await login(s, null, guest);
    const r = await login(s, "done", guest);
    expect(r.d.action).toBe("record-only");
    expect(parseImportFlag(r.flagAfter).kind).toBe("ledger");
  });

  it("이전에 가져오기를 거절한 계정은 선택을 유지한다(자동·재요청 없음)", async () => {
    const s = fakeSb();
    const r = await login(s, "declined", app([mk("a")]));
    expect(r.d.action).toBe("skip");
    expect(r.ids).toEqual([]);
  });

  it("공용 기기(다른 계정이 처리한 흔적)에서는 같은 계정 재로그인이라도 새 기록을 자동으로 올리지 않고 확인한다", async () => {
    const s = fakeSb();
    const first = await login(s, null, app([mk("a")]));
    const r = await login(s, first.flagAfter, app([mk("a"), mk("x")]), { otherHandled: true });
    expect(r.d.action).toBe("ask-new");
    expect(r.ran).toBe(false);
    expect(r.ids).toEqual(["a"]);
  });

  it("최초 로그인이지만 다른 계정이 처리한 기기: 기존처럼 먼저 묻고, 거절하면 거절로 기록", async () => {
    const s = fakeSb();
    const r = await login(s, null, app([mk("a")]), { otherHandled: true });
    expect(r.d.action).toBe("first-ask");
    expect(r.flagAfter).toBe("declined");
    expect(r.ids).toEqual([]);
  });

  it("연동 실패 시 이력을 갱신하지 않고 비회원 원본을 유지하며, 재시도하면 성공한다", async () => {
    const s = fakeSb();
    const first = await login(s, null, app([mk("a")]));
    const guest1 = app([mk("a"), mk("c")]);
    s.failNext();
    const failed = await login(s, first.flagAfter, guest1);
    expect(failed.flagAfter).toBe(first.flagAfter);
    expect(failed.ids).toEqual(["a"]);
    expect(guest1.tasks).toHaveLength(2);
    s.recover();
    const retry = await login(s, failed.flagAfter, guest1);
    expect(retry.ids).toEqual(["a", "c"]);
  });

  it("읽을 수 없는 플래그 값은 이력 불명확(legacy)으로 보고 확인한다", () => {
    expect(parseImportFlag("{broken").kind).toBe("legacy");
    expect(parseImportFlag('{"v":9}').kind).toBe("legacy");
    expect(parseImportFlag("done").kind).toBe("legacy");
    expect(parseImportFlag(null).kind).toBe("none");
  });

  it("비회원 기록이 없으면 아무것도 하지 않는다", () => {
    expect(decideImport({ flag: { kind: "none" }, guest: app([]), server: null, otherAccountHandled: false }).action).toBe("skip");
  });
});
