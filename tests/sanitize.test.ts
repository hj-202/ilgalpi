import { afterEach, describe, expect, it, vi } from "vitest";
import { runAiRecommendation } from "../lib/ai/recommend";
import { sanitizeRecommendation, type SanitizeContext } from "../lib/recommend/sanitize";
import type { RecommendRequest } from "../lib/types";

const ctx: SanitizeContext = {
  tasks: [
    { id: "t1", title: "보고서 작성" },
    { id: "t2", title: "자료 정리" },
    { id: "t3", title: "팀 공유" },
  ],
  projects: [{ id: "p1", name: "일갈피" }],
  userContext: "자료 정리를 끝내야 보고서를 쓸 수 있어요",
  dependencies: [{ before: "t2", after: "t1" }],
};

/** 사유 한 문장과 안내 한 문장을 같은 맥락으로 정리한다 */
const clean = (text: string, over: Partial<SanitizeContext> = {}) =>
  sanitizeRecommendation({ taskRankings: [], projectRankings: [], warnings: [text] }, { ...ctx, ...over }).warnings[0];

const INTERNAL = /userContext|dependencies|(?<![A-Za-z])[tp]\d|true|false|null|availableMinutes|workload|importance/i;

describe("AI 문장의 내부 용어 정리", () => {
  it("ID는 제목으로, userContext는 추가 상황으로 바꾸고 조사를 맞춘다", () => {
    expect(clean("userContext에 따라 t2을 끝내야 t1를 시작할 수 있어요.")).toBe("추가 상황에 따라 ‘자료 정리’를 끝내야 ‘보고서 작성’을 시작할 수 있어요.");
    expect(clean("t3가 먼저이고 userContext를 반영했어요.")).toBe("‘팀 공유’가 먼저이고 추가 상황을 반영했어요.");
    expect(clean("p1은 t2(이)가 남았어요.")).toContain("‘일갈피’는 ‘자료 정리’");
  });

  it("제목·설명과 함께 적은 ID는 ID만 지운다", () => {
    expect(clean("‘자료 정리’(t2)를 먼저 해 보세요.")).toBe("‘자료 정리’를 먼저 해 보세요.");
    expect(clean("t2(자료 정리)를 먼저 해 보세요.")).toBe("자료 정리를 먼저 해 보세요.");
    expect(clean("작업 ID: t2 '자료 정리'를 먼저 해 보세요.")).toBe("작업 '자료 정리'를 먼저 해 보세요.");
    expect(clean("추가 상황(userContext)을 반영했어요.")).toBe("추가 상황을 반영했어요.");
  });

  it("필드 이름과 값도 사용자 말로 바꾼다", () => {
    expect(clean("importance가 high이고 dueDate가 오늘이에요.")).toBe("중요도가 높음이고 마감일이 오늘이에요.");
  });

  it("바꿀 수 없는 용어가 든 문장은 지우지 않고 뜻을 살린 안내로 바꾼다", () => {
    const over = clean("workloadExceedsAvailable이 true예요. t3부터 해 보세요.");
    expect(over).toBe("작업 가능 시간 안에 모두 끝내기 어려울 수 있어요. 앞 순서부터 챙겨보세요. ‘팀 공유’부터 해 보세요.");
    expect(clean("dependencies의 before가 t2예요.")).toBe("‘자료 정리’의 진행 순서를 확인해 보세요.");
    expect(clean("t3의 dueTime이 null이라 마감 확인이 필요해요.")).toBe("‘팀 공유’의 마감을 한 번 더 확인해 보세요.");
  });

  it("개별 사유는 선후 관계로 대신 설명하고 순위는 그대로 둔다", () => {
    const out = sanitizeRecommendation(
      {
        taskRankings: [
          { taskId: "t2", rank: 1, reason: "dependencies의 before 항목이에요." },
          { taskId: "t1", rank: 2, reason: "after 관계라서예요." },
          { taskId: "t3", rank: 3, reason: "R4 규칙에 따라 null이에요." },
        ],
        projectRankings: [{ projectId: "p1", rank: 1, reason: "t2가 가장 앞이에요." }],
        warnings: [],
      },
      ctx,
    );
    expect(out.taskRankings.map((r) => [r.taskId, r.rank, r.reason])).toEqual([
      ["t2", 1, "‘보고서 작성’을 시작하기 전에 먼저 끝내는 게 좋아요."],
      ["t1", 2, "‘자료 정리’를 마친 뒤에 이어서 해 보세요."],
      ["t3", 3, "다른 할 일과의 순서를 고려해 이 순위로 추천해요."],
    ]);
    expect(out.projectRankings[0].reason).toBe("‘자료 정리’가 가장 앞이에요.");
  });

  it("사용자가 쓴 제목·추가 상황의 글자는 바꾸지 않는다", () => {
    const tasks = [{ id: "t1", title: "T1 팀 userContext 리팩터링 (t2 대응)" }, { id: "t2", title: "JSON null 처리" }];
    const over = { tasks, userContext: "P1 이슈를 먼저 봐야 해요", dependencies: [] };
    for (const text of [
      "‘T1 팀 userContext 리팩터링 (t2 대응)’을 먼저 해 보세요.",
      "JSON null 처리를 마치면 T1 팀 일을 이어서 할 수 있어요.",
      "추가 상황의 P1 이슈를 먼저 챙겨보세요.",
    ]) {
      expect(clean(text, over)).toBe(text);
    }
  });

  it("내부 용어가 없는 문장은 그대로다", () => {
    const text = "이 자료가 있어야 지원서를 제출할 수 있어 먼저 마무리하는 게 좋아요.";
    expect(clean(text)).toBe(text);
  });
});

describe("AI 추천 경로(Mock 응답)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("Gemini 응답의 모든 문장에서 내부 용어를 없애고 순서는 유지한다", async () => {
    const task = (id: string, title: string) => ({ id, projectId: "proj-uuid", title, dueDate: null, dueTime: null, importance: "medium" as const, effort: null, isCompleted: false as const });
    const req: RecommendRequest = {
      currentDate: "2026-12-08",
      planDate: "2026-12-08",
      currentTime: "10:00",
      timezone: "Asia/Seoul",
      availableMinutes: 240,
      userContext: "자료 정리를 끝내야 보고서를 쓸 수 있어요",
      projects: [{ id: "proj-uuid", name: "일갈피" }],
      tasks: [task("uuid-a", "보고서 작성"), task("uuid-b", "자료 정리")],
    };
    const answer = {
      dependencies: [{ before: "t2", after: "t1" }],
      taskRankings: [
        { taskId: "t2", rank: 1, reason: "userContext상 t1보다 t2가 선행돼야 해요." },
        { taskId: "t1", rank: 2, reason: "t2 완료 후 진행해 보세요." },
      ],
      projectRankings: [{ projectId: "p1", rank: 1, reason: "p1의 t2부터 시작해 보세요." }],
      warnings: ["userContext에 따라 t2 → t1 순서로 정렬했어요."],
    };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] })));
    vi.stubGlobal("fetch", fetchMock);

    const out = await runAiRecommendation(req, { apiKey: "mock", models: ["mock-model"], timeoutMs: 1000, budgetMs: 10_000 });
    if (!out.ok) throw new Error(out.detail);
    const { taskRankings, projectRankings, warnings } = out.recommendation;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(taskRankings.map((r) => r.taskId)).toEqual(["uuid-b", "uuid-a"]);
    expect(taskRankings[0].reason).toBe("추가 상황상 ‘보고서 작성’보다 ‘자료 정리’가 선행돼야 해요.");
    expect(warnings).toEqual(["추가 상황에 따라 ‘자료 정리’ → ‘보고서 작성’ 순서로 정렬했어요."]);
    for (const text of [...taskRankings.map((r) => r.reason), ...projectRankings.map((r) => r.reason), ...warnings]) {
      expect(text).not.toMatch(INTERNAL);
    }
  });
});
