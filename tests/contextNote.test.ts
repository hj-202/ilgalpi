import { afterEach, describe, expect, it, vi } from "vitest";
import { runAiRecommendation } from "../lib/ai/recommend";
import { evidenceNote } from "../lib/recommend/contextNote";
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
async function warningsFor(userContext: string | undefined, answer: { dependencies?: unknown[]; warnings?: string[]; contextNote?: string }) {
  const body = {
    dependencies: [],
    warnings: [],
    ...answer,
    taskRankings: ["t2", "t1", "t3"].map((taskId, i) => ({ taskId, rank: i + 1, reason: "순서대로 해 보세요." })),
    projectRankings: [],
  };
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] })));
  vi.stubGlobal("fetch", fetchMock);
  const out = await runAiRecommendation(request(userContext), { apiKey: "mock", models: ["mock-model"], timeoutMs: 1000, budgetMs: 10_000 });
  if (!out.ok) throw new Error(out.detail);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  return out.recommendation.warnings;
}

const CONTEXT = "자료 정리를 끝내야 보고서를 쓸 수 있어요";
const DEPS = [{ before: "t2", after: "t1" }];

describe("추가 상황 종합 안내", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("AI가 보낸 안내는 그대로 표시 대상에 남는다", async () => {
    expect(await warningsFor(undefined, { warnings: ["팀 공유 일정은 한 번 더 확인해 보세요."] })).toEqual(["팀 공유 일정은 한 번 더 확인해 보세요."]);
  });

  it("warnings가 비어도 AI의 반영 설명을 내부 용어 없이 보여준다", async () => {
    expect(await warningsFor(CONTEXT, { contextNote: "userContext대로 t2를 먼저 두고 t1을 이어 두었어요." })).toEqual([
      "추가 상황대로 ‘자료 정리’를 먼저 두고 ‘보고서 작성’을 이어 두었어요.",
    ]);
  });

  it("설명이 없으면 추가 상황에 적힌 선후 관계를 근거로 만든다", async () => {
    expect(await warningsFor(CONTEXT, { dependencies: DEPS })).toEqual(["추가 상황을 반영해 ‘자료 정리’를 먼저 하고 ‘보고서 작성’을 이어서 하는 순서로 정리했어요."]);
  });

  it("이미 추가 상황을 설명한 안내가 있으면 중복으로 붙이지 않는다", async () => {
    const warnings = ["추가 상황의 순서는 마감과 겹치지 않는지 확인해 보세요."];
    expect(await warningsFor(CONTEXT, { dependencies: DEPS, warnings, contextNote: "추가 상황을 반영했어요." })).toEqual(warnings);
  });

  it("추가 상황이 없거나 반영 근거가 없으면 아무 문구도 만들지 않는다", async () => {
    expect(await warningsFor(undefined, { dependencies: DEPS, contextNote: "추가 상황을 반영했어요." })).toEqual([]);
    expect(await warningsFor("오늘은 좀 피곤해요", { dependencies: DEPS, contextNote: "" })).toEqual([]);
    expect(await warningsFor(CONTEXT, {})).toEqual([]);
  });

  it("입력에 없는 시각을 말한 설명은 쓰지 않는다", async () => {
    expect(await warningsFor("팀 공유가 신경 쓰여요", { contextNote: "추가 상황에 따라 15:00 전에 끝내도록 두었어요." })).toEqual([]);
  });

  it("추천 순서와 어긋나거나 한쪽만 적힌 선후 관계는 근거로 쓰지 않는다", () => {
    const tasks = [{ id: "t1", title: "보고서 작성" }, { id: "t2", title: "자료 정리" }];
    expect(evidenceNote({ userContext: CONTEXT, tasks, dependencies: DEPS, order: ["t1", "t2"] })).toBeNull();
    expect(evidenceNote({ userContext: "보고서가 급해요", tasks, dependencies: DEPS, order: ["t2", "t1"] })).toBeNull();
    const verbs = [{ id: "t1", title: "보고서 작성하기" }, { id: "t2", title: "자료 정리하기" }];
    expect(evidenceNote({ userContext: CONTEXT, tasks: verbs, dependencies: DEPS, order: ["t2", "t1"] })).toContain("‘자료 정리하기’를 먼저");
  });
});
