import { describe, expect, it } from "vitest";
import { isRecommendationStale } from "../lib/fingerprint";
import { HINT_LAST_ONE, HINT_NEED_TWO, HINT_PICK_TIME, recommendDisabledHint } from "../lib/hintPolicy";
import { basicRecommend } from "../lib/recommend/basic";
import { createStoredRecommendation, getIncompleteTasks } from "../lib/recommend/buildRequest";
import type { Task } from "../lib/types";

const TODAY = "2026-12-07";
const task = (id: string, over: Partial<Task> = {}): Task => ({
  id, projectId: null, title: `할 일 ${id}`, plannedDate: TODAY, dueDate: null, dueTime: null, importance: "medium", effort: "short",
  legacyMinutes: null, isCompleted: false, completedAt: null, createdAt: `${TODAY}T00:00:00Z`, updatedAt: `${TODAY}T00:00:00Z`, ...over,
});

/** 홈 화면의 파생 값과 같은 방식으로 정책 입력을 만든다 */
const hint = (total: number, incomplete: number, o: { showingRec?: boolean; timeOk?: boolean; tooMany?: boolean; busy?: boolean } = {}) => {
  const timeOk = o.timeOk ?? true;
  const tooMany = o.tooMany ?? false;
  const busy = o.busy ?? false;
  return recommendDisabledHint({ canRecommend: incomplete >= 2 && !tooMany && !busy && timeOk, busy, tooMany, timeOk, total, incomplete, showingRec: o.showingRec ?? false });
};

describe("하단 추천 버튼 툴팁 분기", () => {
  it("할 일 0개 / 완료 없이 1개만: 2개부터 안내", () => {
    expect(hint(0, 0)).toBe(HINT_NEED_TWO);
    expect(hint(1, 1)).toBe(HINT_NEED_TWO);
  });
  it("일부 완료 후 미완료 1개: 마지막 할 일 안내", () => {
    expect(hint(2, 1)).toBe(HINT_LAST_ONE);
    expect(hint(5, 1)).toBe(HINT_LAST_ONE);
  });
  it("미완료 2개 이상: 미노출(시간 미선택일 때만 기존 시간 안내)", () => {
    expect(hint(2, 2)).toBeNull();
    expect(hint(6, 3)).toBeNull();
    expect(hint(2, 2, { timeOk: false })).toBe(HINT_PICK_TIME);
  });
  it("모두 완료: 미노출", () => {
    expect(hint(1, 0)).toBeNull();
    expect(hint(3, 0)).toBeNull();
  });
  it("문구는 마침표·느낌표가 없다", () => {
    for (const m of [HINT_NEED_TWO, HINT_LAST_ONE]) expect(m).not.toMatch(/[.!]/);
  });
  it("추천 결과 화면에서는 새 안내를 만들지 않는다", () => {
    expect(hint(3, 1, { showingRec: true })).toBeNull();
    expect(hint(3, 0, { showingRec: true })).toBeNull();
  });
});

describe("완료 상태 변화와 변경 안내(stale)", () => {
  const all = [task("a"), task("b"), task("c")];
  const incomplete = getIncompleteTasks(all);
  const rec = createStoredRecommendation(
    basicRecommend({ tasks: incomplete, projects: [], availableMinutes: 120, today: TODAY, nowTime: "09:00" }),
    "basic",
    { tasks: incomplete, availableMinutes: 120, date: TODAY },
  );
  const complete = (ids: string[], on = true) =>
    all.map((t) => (ids.includes(t.id) ? { ...t, isCompleted: on, updatedAt: "2026-12-07T05:00:00Z" } : t));

  it("추천에 포함된 할 일은 순서와 상관없이 완료·해제해도 안내가 없다(전체 완료 포함)", () => {
    for (const ids of [["a"], ["c"], ["b", "a"], ["c", "b", "a"]]) {
      expect(isRecommendationStale(rec, complete(ids), 120, TODAY)).toBe(false);
      expect(isRecommendationStale(rec, complete(ids, false), 120, TODAY)).toBe(false);
    }
  });
  it("완료 처리는 저장된 순위·사유를 바꾸지 않는다", () => {
    const before = JSON.stringify(rec.taskRankings);
    complete(["a", "b"]);
    expect(JSON.stringify(rec.taskRankings)).toBe(before);
  });
  it("실제 추천 조건 변경은 완료 여부와 무관하게 안내가 유지된다", () => {
    const changed = complete(["a"]).map((t) => (t.id === "b" ? { ...t, title: "바뀐 제목" } : t));
    expect(isRecommendationStale(rec, changed, 120, TODAY)).toBe(true);
    expect(isRecommendationStale(rec, complete(["a", "b", "c"]), 180, TODAY)).toBe(true);
    expect(isRecommendationStale(rec, complete(["a"]), 120, TODAY, "새 상황")).toBe(true);
    expect(isRecommendationStale(rec, [...complete(["a"]), task("d")], 120, TODAY)).toBe(true);
    expect(isRecommendationStale(rec, complete(["a"]).slice(1), 120, TODAY)).toBe(true);
    // 이미 안내가 떠 있는 상태에서 완료 체크를 더해도 사라지지 않는다
    const staleNow = [...all, task("d")];
    expect(isRecommendationStale(rec, staleNow, 120, TODAY)).toBe(true);
    expect(isRecommendationStale(rec, staleNow.map((t) => (t.id === "a" ? { ...t, isCompleted: true } : t)), 120, TODAY)).toBe(true);
  });
  it("예외: 추천 때 제외된(이미 완료였던) 할 일을 다시 미완료로 돌리면 추천 대상이 달라져 안내가 뜬다", () => {
    const before = [task("a", { isCompleted: true }), task("b"), task("c")];
    const inc = getIncompleteTasks(before);
    const r = createStoredRecommendation(
      basicRecommend({ tasks: inc, projects: [], availableMinutes: 120, today: TODAY, nowTime: "09:00" }),
      "basic",
      { tasks: inc, availableMinutes: 120, date: TODAY },
    );
    expect(isRecommendationStale(r, before, 120, TODAY)).toBe(false);
    expect(isRecommendationStale(r, before.map((t) => ({ ...t, isCompleted: false })), 120, TODAY)).toBe(true);
  });
});
