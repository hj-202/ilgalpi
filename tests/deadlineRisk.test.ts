import { describe, expect, it, vi, afterEach } from "vitest";
import { runAiRecommendation } from "../lib/ai/recommend";
import { basicRecommend } from "../lib/recommend/basic";
import { currentNotes } from "../lib/recommend/display";
import { failureAction, hasFreshRec } from "../lib/recommend/failure";
import type { Effort, Importance, StoredRecommendation, Task } from "../lib/types";

const today = "2026-12-29";
const task = (id: string, title: string, dueTime: string | null, importance: Importance, effort: Effort) =>
  ({ id, title, dueDate: today, dueTime, importance, effort, projectId: null, isCompleted: false, createdAt: `${today}T00:00:0${id}` }) as Task;
const report = task("1", "결산 보고서", "18:00", "high", "long");
const reply = task("2", "메일 답장", "18:00", "medium", "short");
const basic = (tasks: Task[], availableMinutes: number, nowTime = "17:00") => basicRecommend({ tasks, projects: [], availableMinutes, today, nowTime });

describe("끝내기 어려운 작업 때문에 다른 마감을 놓칠 위험", () => {
  it.each([60, 300])("순위는 그대로 두고 위험과 대안을 알린다(가용 %i분)", (minutes) => {
    const r = basic([report, reply], minutes);
    expect(r.taskRankings.map((x) => x.taskId)).toEqual(["1", "2"]);
    expect(r.warnings[0]).toBe("1순위를 먼저 붙잡으면 2순위 마감을 놓칠 수 있어요. 2순위부터 끝내거나 1순위는 필요한 부분만 해 보세요.");
    expect(r.warnings.join(" ")).not.toContain("빠듯해요");
    expect(r.taskRankings[1].reason).toContain("이 일부터 끝내는 것도 방법");
    expect(r.taskRankings[1].reason).not.toContain("이어");
    // 1순위를 '일부부터'라는 말과 함께 다시 권하지 않는다
    expect(r.warnings.join(" ")).not.toContain("일부부터");
  });

  it("둘 다 지킬 수 있으면 덧붙이지 않는다", () => {
    const r = basic([report, reply], 300, "09:00");
    expect(r.warnings.join(" ")).not.toContain("놓칠 수");
  });

  it("먼저 해도 못 지키는 작업은 대안으로 권하지 않는다", () => {
    const r = basic([report, reply], 300, "17:45");
    expect(r.warnings.join(" ")).not.toContain("놓칠 수");
  });

  it("둘 중 한쪽을 완료하면 저장해 둔 안내를 걷어낸다", () => {
    const r = basic([report, reply], 300);
    for (const done of ["1", "2"]) {
      const tasks = [report, reply].map((t) => ({ ...t, isCompleted: t.id === done }));
      expect(currentNotes(r.warnings, r.taskRankings, tasks, new Set()).join(" ")).not.toContain("놓칠 수");
    }
  });
});

describe("AI 실패 시 저장한 결과를 남길지", () => {
  const rec = { generatedAt: new Date(`${today}T17:00:00`).toISOString() } as StoredRecommendation;
  const at = (hm: string) => new Date(`${today}T${hm}:00`);

  it("마감이 지나기 전의 최신 결과는 남긴다", () => {
    expect(hasFreshRec(rec, false, [report], at("17:30"))).toBe(true);
  });

  it("추천 뒤 마감이 지났으면 기본 추천으로 새로 만든다", () => {
    expect(failureAction("AI_UPSTREAM_ERROR", hasFreshRec(rec, false, [report], at("19:00")))).toBe("fallback");
  });
});

describe("AI 추천에도 같은 기준으로 알린다", () => {
  afterEach(() => vi.unstubAllGlobals());
  const ai = async (order: string[], tasks: Task[], nowTime: string) => {
    const text = JSON.stringify({ dependencies: [], taskRankings: order.map((taskId, i) => ({ taskId, rank: i + 1, reason: `${i + 1}번째로 챙겨 보세요.` })), projectRankings: [], warnings: [], summary: "" });
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ candidates: [{ content: { parts: [{ text }] } }] })));
    const out = await runAiRecommendation(
      { currentDate: today, currentTime: nowTime, planDate: today, timezone: "Asia/Seoul", availableMinutes: 300, projects: [], tasks: tasks as never },
      { apiKey: "test", models: ["m"], timeoutMs: 1000, budgetMs: 10_000 },
    );
    if (!out.ok) throw new Error(out.code);
    return out.recommendation;
  };

  it("AI 순위를 바꾸지 않고 위험을 알린다", async () => {
    const r = await ai(["t1", "t2"], [report, reply], "17:00");
    expect(r.taskRankings.map((x) => x.taskId)).toEqual(["1", "2"]);
    expect(r.warnings[0]).toContain("1순위를 먼저 붙잡으면 2순위 마감을 놓칠 수 있어요.");
    expect(r.warnings.join(" ")).not.toContain("넉넉하지 않아");
  });

  it("AI가 먼저 끝낼 수 있는 일을 앞에 두면 덧붙이지 않는다", async () => {
    const r = await ai(["t2", "t1"], [report, reply], "17:00");
    expect(r.warnings.join(" ")).not.toContain("놓칠 수");
  });
});
