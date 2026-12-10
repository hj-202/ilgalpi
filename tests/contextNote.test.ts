import { afterEach, describe, expect, it, vi } from "vitest";
import { runAiRecommendation } from "../lib/ai/recommend";
import { evidenceNote } from "../lib/recommend/contextNote";
import { fitNote, NOTE_FALLBACK, NOTE_MAX } from "../lib/recommend/overview";
import type { RecommendRequest } from "../lib/types";

const task = (id: string, title: string) => ({ id, projectId: null, title, dueDate: null, dueTime: null, importance: "medium" as const, effort: null, isCompleted: false as const });
const request = (userContext?: string): RecommendRequest => ({
  currentDate: "2026-12-08",
  planDate: "2026-12-08",
  currentTime: "10:00",
  timezone: "Asia/Seoul",
  availableMinutes: 240,
  ...(userContext ? { userContext } : {}),
  projects: [],
  tasks: [task("a", "보고서 작성"), task("b", "자료 정리"), task("c", "팀 공유")],
});

/** Mock 응답으로 추천 경로를 실행해 종합 안내만 돌려준다 */
async function warningsFor(userContext: string | undefined, answer: { dependencies?: unknown[]; warnings?: string[]; summary?: string }, plan?: { availableMinutes: number; effort: "long" }) {
  const body = {
    dependencies: [],
    warnings: [],
    ...answer,
    taskRankings: ["t2", "t1", "t3"].map((taskId, i) => ({ taskId, rank: i + 1, reason: "순서대로 해 보세요." })),
    projectRankings: [],
  };
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] })));
  vi.stubGlobal("fetch", fetchMock);
  const base = request(userContext);
  const req = plan ? { ...base, availableMinutes: plan.availableMinutes, tasks: base.tasks.map((t) => ({ ...t, effort: plan.effort })) } : base;
  const out = await runAiRecommendation(req, { apiKey: "mock", models: ["mock-model"], timeoutMs: 1000, budgetMs: 10_000 });
  if (!out.ok) throw new Error(out.detail);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  return out.recommendation.warnings;
}

const CONTEXT = "자료 정리를 끝내야 보고서를 쓸 수 있어요";
const DEPS = [{ before: "t2", after: "t1" }];

describe("AI 추천 종합 안내", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("AI가 보낸 안내는 그대로 표시 대상에 남는다", async () => {
    expect(await warningsFor(undefined, { warnings: ["팀 공유 일정은 한 번 더 확인해 보세요."] })).toEqual(["팀 공유 일정은 한 번 더 확인해 보세요."]);
  });

  it("warnings가 비어도 AI의 반영 설명을 내부 용어 없이 보여준다", async () => {
    expect(await warningsFor(CONTEXT, { summary: "userContext대로 t2를 먼저 두고 t1을 이어 두었어요." })).toEqual([
      "추가 상황대로 ‘자료 정리’를 먼저 두고 ‘보고서 작성’을 이어 두었어요.",
    ]);
  });

  it("설명이 없으면 추가 상황에 적힌 선후 관계를 근거로 만든다", async () => {
    expect(await warningsFor(CONTEXT, { dependencies: DEPS })).toEqual(["추가 상황에 적어 주신 선후 순서를 반영해 정리했어요."]);
  });

  it("이미 추가 상황을 설명한 안내가 있으면 중복으로 붙이지 않는다", async () => {
    const warnings = ["추가 상황의 순서는 마감과 겹치지 않는지 확인해 보세요."];
    expect(await warningsFor(CONTEXT, { dependencies: DEPS, warnings, summary: "추가 상황을 반영했어요." })).toEqual(warnings);
  });

  it("추가 상황이 없고 경고가 없어도 AI의 종합 근거를 보여준다", async () => {
    const summary = "t2 결과를 바탕으로 t1을 쓰고, 팀 공유는 마지막에 두면 좋아요.";
    expect(await warningsFor(undefined, { summary })).toEqual(["‘자료 정리’ 결과를 바탕으로 ‘보고서 작성’을 쓰고, 팀 공유는 마지막에 두면 좋아요."]);
  });

  it("종합 안내는 주의사항 앞에 붙고, 상자 전체가 3문장을 넘지 않는다", async () => {
    const summary = "자료를 먼저 모은 뒤 쓰는 흐름이에요.";
    expect(await warningsFor(undefined, { summary, warnings: ["가.", "나."] })).toEqual([summary, "가.", "나."]);
    expect(await warningsFor(undefined, { summary, warnings: ["가.", "나.", "다.", "라."] })).toEqual([summary, "가.", "나."]);
  });

  it("120자를 넘으면 문장 중간을 자르지 않고 앞의 완결된 문장만 남긴다", async () => {
    const first = "자료를 먼저 모아 두면 보고서를 쓰기가 한결 수월해요.";
    const long = "팀 공유는 ".repeat(20) + "마지막에 해 보세요.";
    expect(await warningsFor(undefined, { summary: `${first} ${long}` })).toEqual([first]);
  });

  it("맞는 문장이 하나도 없으면 간결한 대체 문구를 쓴다", async () => {
    const summary = "자료를 먼저 모아 두고 ".repeat(15) + "보고서를 써 보세요.";
    expect(await warningsFor(undefined, { summary })).toEqual([NOTE_FALLBACK]);
    expect(NOTE_FALLBACK.length).toBeLessThanOrEqual(NOTE_MAX);
  });

  it("시간이 부족하면 제목 없는 짧은 안내가 자리를 먼저 차지한다", async () => {
    const summary = "자료를 먼저 모은 뒤 보고서를 쓰는 흐름으로 두었고, 팀 공유는 두 가지가 정리된 다음에 이어 가면 흐름이 끊기지 않아 한결 수월해요.";
    const warnings = await warningsFor(undefined, { summary }, { availableMinutes: 60, effort: "long" });
    expect(warnings.at(-1)).toBe("이날 1시간 안에 모두 끝내기는 어려워 보여요. 앞 순서부터 해 보세요.");
    expect(warnings.join(" ").length).toBeLessThanOrEqual(NOTE_MAX);
    expect(warnings.join(" ")).not.toContain("‘");
  });

  it("같은 말과 같은 제목은 한 번만 남긴다", () => {
    expect(fitNote(["‘자료 정리’부터 해요.", "‘자료 정리’는 먼저예요.", "여유 있게 해요.", "여유 있게 해요."])).toEqual(["‘자료 정리’부터 해요.", "여유 있게 해요."]);
    expect(fitNote([])).toEqual([]);
  });

  it("summary를 쓸 수 없으면 선후 관계로 대신한다", async () => {
    const fallback = ["먼저 끝내야 이어서 할 수 있는 일을 앞에 두었어요."];
    for (const summary of ["", "추가 상황을 반영했어요.", "workloadExceedsAvailable이 true예요.", "15:00 전에 끝내도록 두었어요."]) {
      expect(await warningsFor(undefined, { dependencies: DEPS, summary })).toEqual(fallback);
    }
  });

  it("서버가 순서를 바로잡으면 AI의 summary는 쓰지 않는다", async () => {
    expect(await warningsFor(undefined, { dependencies: [{ before: "t3", after: "t2" }], summary: "자료 정리부터 시작하는 흐름이에요." })).toEqual([
      "먼저 끝내야 이어서 할 수 있는 일을 앞에 두었어요.",
    ]);
  });

  it("근거가 없거나 개별 사유를 되풀이하면 아무 문구도 만들지 않는다", async () => {
    expect(await warningsFor(undefined, {})).toEqual([]);
    expect(await warningsFor("오늘은 좀 피곤해요", { summary: "" })).toEqual([]);
    expect(await warningsFor(undefined, { summary: "순서대로 해 보세요." })).toEqual([]);
  });

  it("입력에 없는 시각을 말한 설명은 쓰지 않는다", async () => {
    expect(await warningsFor("팀 공유가 신경 쓰여요", { summary: "추가 상황에 따라 15:00 전에 끝내도록 두었어요." })).toEqual([]);
  });

  it("추천 순서와 어긋나거나 한쪽만 적힌 선후 관계는 근거로 쓰지 않는다", () => {
    const tasks = [{ id: "t1", title: "보고서 작성" }, { id: "t2", title: "자료 정리" }];
    expect(evidenceNote({ userContext: CONTEXT, tasks, dependencies: DEPS, order: ["t1", "t2"] })).toBeNull();
    expect(evidenceNote({ userContext: "보고서가 급해요", tasks, dependencies: DEPS, order: ["t2", "t1"] })).toBeNull();
    const verbs = [{ id: "t1", title: "보고서 작성하기" }, { id: "t2", title: "자료 정리하기" }];
    expect(evidenceNote({ userContext: CONTEXT, tasks: verbs, dependencies: DEPS, order: ["t2", "t1"] })).toContain("선후 순서를 반영");
  });
});
