import { afterEach, describe, expect, it, vi } from "vitest";
import { buildAiInput, runAiRecommendation } from "../lib/ai/recommend";
import { basicRecommend } from "../lib/recommend/basic";
import { cleanDependencies, inferDependencies, orderByDependencies, timeWarnings } from "../lib/recommend/plan";
import type { Effort, Importance, RecommendRequest, Task } from "../lib/types";

const TODAY = "2026-12-07";

function task(id: string, title: string, opts: { due?: string | null; time?: string | null; imp?: Importance; effort?: Effort | null } = {}): Task {
  const ts = `2026-12-01T00:00:${String(id.length).padStart(2, "0")}Z`;
  return {
    id, projectId: null, title, plannedDate: TODAY,
    dueDate: opts.due ?? null, dueTime: opts.time ?? null,
    importance: opts.imp ?? "medium", effort: opts.effort ?? null,
    legacyMinutes: null, isCompleted: false, completedAt: null, createdAt: ts, updatedAt: ts,
  };
}

const basic = (tasks: Task[], availableMinutes = 600, nowTime = "10:00") =>
  basicRecommend({ tasks, projects: [], availableMinutes, today: TODAY, nowTime });
const order = (tasks: Task[], availableMinutes?: number, nowTime?: string) => basic(tasks, availableMinutes, nowTime).taskRankings.map((r) => r.taskId);
const pairs = (tasks: Task[]) => inferDependencies(tasks).map((d) => `${d.before}>${d.after}`);

describe("선후관계 정리", () => {
  it("없는 ID·자기 자신·중복·순환 관계는 버린다", () => {
    const deps = cleanDependencies(
      [{ before: "a", after: "b" }, { before: "a", after: "b" }, { before: "b", after: "c" }, { before: "c", after: "a" }, { before: "a", after: "a" }, { before: "x", after: "a" }, null, "a"],
      ["a", "b", "c"],
    );
    expect(deps).toEqual([{ before: "a", after: "b" }, { before: "b", after: "c" }]);
    expect(cleanDependencies(undefined, ["a"])).toEqual([]);
  });

  it("급한 후행 작업 앞으로 선행 작업이 따라 올라오고 나머지 순서는 유지한다", () => {
    expect(orderByDependencies(["제출", "다른 일", "초안", "검토"], [{ before: "검토", after: "제출" }, { before: "초안", after: "검토" }])).toEqual(["초안", "검토", "제출", "다른 일"]);
  });
});

describe("제목으로 추정하는 관계", () => {
  it("같은 대상의 준비 → 제출을 연결한다", () => {
    expect(pairs([task("sub", "A은행 이력서 제출"), task("pf", "A은행 맞춤 포트폴리오 정리")])).toEqual(["pf>sub"]);
  });

  it("대상이 다르거나 흔한 말만 같으면 연결하지 않는다", () => {
    expect(pairs([task("sub", "B제약 홈페이지 지원서 작성 및 제출"), task("pf", "기본 포트폴리오 보완 정리"), task("hp", "홈페이지 개선")])).toEqual([]);
  });

  it("제출 뒤에 할 일, 마감이 더 늦은 일, 배포 같은 불확실한 경우는 연결하지 않는다", () => {
    expect(pairs([task("sub", "A은행 지원"), task("iv", "A은행 면접 준비")])).toEqual([]);
    expect(pairs([task("sub", "A은행 서류 제출", { due: TODAY }), task("later", "A은행 분석 메모", { due: "2026-12-20" })])).toEqual([]);
    expect(pairs([task("dep", "일갈피 배포"), task("pf", "일갈피 포트폴리오 보강")])).toEqual([]);
  });
});

describe("기본 추천: 마감·의존성·가용 시간", () => {
  it("마감 시각을 적었다는 이유만으로 앞서지 않는다", () => {
    const tasks = [task("timed", "x", { due: TODAY, time: "23:58", imp: "medium" }), task("dated", "y", { due: TODAY, imp: "high" })];
    expect(order(tasks)).toEqual(["dated", "timed"]);
    // 밤에는 날짜만 있는 마감도 똑같이 임박한 것으로 본다
    const same = [task("a", "x", { due: TODAY, imp: "medium" }), task("bb", "y", { due: TODAY, time: "23:58", imp: "medium" })];
    expect(order(same, 600, "22:00")).toEqual(["a", "bb"]);
  });

  it("오늘 마감인 제출보다 필요한 선행 작업을 먼저 둔다", () => {
    const tasks = [task("sub", "A은행 서류 제출", { due: TODAY, imp: "high" }), task("pf", "A은행 포트폴리오 정리"), task("etc", "방 정리", { imp: "high" })];
    const result = basic(tasks);
    expect(result.taskRankings.map((r) => r.taskId)).toEqual(["pf", "sub", "etc"]);
    expect(result.taskRankings[0].reason).toContain("앞서 준비");
    expect(result.taskRankings[1].reason).toContain("마친 뒤");
  });

  it("시간이 부족하면 먼저 할 작업을 알려 주고, 충분하면 알리지 않는다", () => {
    const tasks = [task("a", "보고서", { due: TODAY, imp: "high", effort: "medium" }), task("bb", "설계", { effort: "long" }), task("ccc", "메일", { effort: "short" })];
    const short = basic(tasks, 120).warnings.join(" ");
    expect(short).toContain("모두 끝내기는 어려워");
    expect(short).toContain("‘보고서’ → ‘메일’ 순서"); // 2시간 안에 들어가는 상위 작업까지만
    expect(basic(tasks, 360).warnings).toEqual([]);
  });

  it("마감까지 남은 시간이 최소 소요보다 짧으면 알린다. 선행 작업 시간도 포함한다", () => {
    const sub = task("sub", "A은행 서류 제출", { due: TODAY, time: "18:00", effort: "medium" });
    const prep = task("pf", "A은행 포트폴리오 정리", { effort: "long" });
    const warn = (tasks: Task[], deps = inferDependencies(tasks)) => timeWarnings({ ordered: tasks, deps, availableMinutes: 600, today: TODAY, nowTime: "15:30" }).join(" ");
    expect(warn([prep, sub])).toContain("마감까지 남은 시간이 빠듯해요");
    expect(warn([prep, sub], [])).not.toContain("빠듯");
  });

  it("규모가 미정이면 시간 부족을 단정하지 않는다", () => {
    expect(basic([task("a", "x"), task("bb", "y"), task("ccc", "z")], 60).warnings).toEqual([]);
  });
});

/* ---------- AI 경로 (Gemini 응답은 mock) ---------- */

const request = (tasks: Task[], availableMinutes = 600): RecommendRequest => ({
  currentDate: TODAY, planDate: TODAY, currentTime: "10:00", timezone: "Asia/Seoul", availableMinutes, projects: [],
  tasks: tasks.map(({ id, projectId, title, dueDate, dueTime, importance, effort }) => ({ id, projectId, title, dueDate, dueTime, importance, effort, isCompleted: false as const })),
});

async function runWith(req: RecommendRequest, response: object) {
  const fetchMock = vi.fn(async () => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(response) }] }, finishReason: "STOP" }] }));
  vi.stubGlobal("fetch", fetchMock);
  const outcome = await runAiRecommendation(req, { apiKey: "test", models: ["m"], timeoutMs: 1000, budgetMs: 10_000 });
  return { outcome, calls: fetchMock.mock.calls.length };
}

describe("AI 추천 후처리", () => {
  afterEach(() => vi.unstubAllGlobals());

  const tasks = [task("sub", "A은행 서류 제출", { due: TODAY, imp: "high", effort: "medium" }), task("pf", "A은행 포트폴리오 정리", { effort: "long" })];
  const rankings = [
    { taskId: "t1", rank: 1, reason: "오늘 안에 내야 기회를 놓치지 않아요." },
    { taskId: "t2", rank: 2, reason: "‘A은행 서류 제출’ 마감 전에 중요한 제출에 붙일 자료예요." },
  ];

  it("관계에 어긋난 순서는 바로잡고, 선행 작업의 마감 언급은 거부하지 않는다", async () => {
    const { outcome, calls } = await runWith(request(tasks, 120), { dependencies: [{ before: "t2", after: "t1" }], taskRankings: rankings, projectRankings: [], warnings: [] });
    expect(calls).toBe(1);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.recommendation.taskRankings.map((r) => [r.taskId, r.rank])).toEqual([["pf", 1], ["sub", 2]]);
    expect(outcome.recommendation.warnings[0]).toContain("모두 끝내기는 어려워");
    expect("dependencies" in outcome.recommendation).toBe(false);
  });

  it("관계가 없으면 AI 순서를 그대로 두고, 근거 없는 마감 언급은 계속 거부한다", async () => {
    const { outcome } = await runWith(request(tasks), { dependencies: [], taskRankings: rankings, projectRankings: [], warnings: [] });
    expect(outcome.ok).toBe(false);
  });

  it("시각이 없는 마감도 남은 시간을 계산해 전달한다", () => {
    const req = request([task("a", "x", { due: TODAY }), task("bb", "y", { due: TODAY, time: "23:59" }), task("ccc", "z")]);
    const input = buildAiInput(req, new Map(req.tasks.map((t, i) => [t.id, `t${i + 1}`])));
    expect(input.tasks.map((t) => t.minutesUntilDue)).toEqual([839, 839, null]);
    expect(input.workloadExceedsAvailable).toBe(false);
  });
});
