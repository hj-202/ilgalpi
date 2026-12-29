import { describe, expect, it } from "vitest";
import { isRecommendationStale } from "../lib/fingerprint";
import { basicRecommend } from "../lib/recommend/basic";
import { createStoredRecommendation } from "../lib/recommend/buildRequest";
import { failureAction } from "../lib/recommend/failure";
import type { Effort, Importance, Task } from "../lib/types";

const TODAY = "2026-12-29";
let seq = 0;
function mk(id: string, o: { title?: string; due?: string | null; time?: string | null; imp?: Importance; effort?: Effort | null } = {}): Task {
  seq += 1;
  return {
    id, projectId: null, title: o.title ?? id, plannedDate: TODAY, dueDate: o.due ?? null, dueTime: o.time ?? null,
    importance: o.imp ?? "medium", effort: o.effort ?? null, legacyMinutes: null, isCompleted: false, completedAt: null,
    createdAt: new Date(Date.UTC(2026, 11, 29, 0, seq)).toISOString(), updatedAt: "",
  };
}
const run = (tasks: Task[], availableMinutes = 240, nowTime = "16:16") => basicRecommend({ tasks, projects: [], availableMinutes, today: TODAY, nowTime });
const order = (r: ReturnType<typeof run>) => r.taskRankings.map((x) => x.taskId);
const reason = (r: ReturnType<typeof run>, id: string) => r.taskRankings.find((x) => x.taskId === id)!.reason;

/** 2026-12-29 16:16(KST) 실제 사례의 재현. 첨부 화면이 없어 1~5번의 마감·중요도·규모는 화면 설명에 맞춘 가정값이다 */
const realCase = () => [
  mk("portfolio", { title: "프리랜서 계약직 공고별 포폴, 이력서 정리", due: TODAY, imp: "high", effort: "medium" }),
  mk("ui", { title: "일갈피 추가 UI 개선", due: TODAY, imp: "high", effort: "medium" }),
  mk("abtest", { title: "일갈피 추가 개선 UI A/B 테스트 모집글 작성, 배포", due: TODAY, imp: "high", effort: "medium" }),
  mk("freelance", { title: "프리랜서, 계약직 공고 지원", due: TODAY, imp: "high", effort: "medium" }),
  mk("fulltime", { title: "정규직 공고 지원", due: TODAY, imp: "high", effort: "medium" }),
  mk("list", { title: "공고 리스트 중간 정리 및 분류", due: TODAY, time: "16:30", effort: "short" }),
];

describe("실제 사용 사례", () => {
  it("16:30 마감이 맨 앞, 선행·후행은 연속, 이유는 반복되지 않는다", () => {
    const r = run(realCase());
    expect(order(r).slice(0, 3)).toEqual(["list", "portfolio", "freelance"]);
    expect(reason(r, "list")).toContain("중요도는 보통이지만 마감까지 남은 시간이 아주 짧아요");
    expect(new Set(r.taskRankings.map((x) => x.reason)).size).toBe(6);
    for (const x of r.taskRankings) {
      expect(x.reason).not.toMatch(/등록 순서|정렬/);
      expect(x.reason.length).toBeLessThanOrEqual(100);
    }
    const guide = r.warnings.join(" ");
    // 안내의 중복 제거: 급한 작업이 순서의 첫 항목이면 마감을 순서 안에 함께 적는다
    expect(guide).toContain("‘공고 리스트 중간 정리 및 분류’(16:30 마감) →");
    expect(guide).toContain("5시간~11시간");
    expect(guide).toContain("오늘 가용시간 4시간");
    expect(guide).not.toMatch(/다른 날로/); // 전부 오늘 마감이라 옮기라고 하지 않는다
  });
  it("6번이 남은 14분 안에 끝낼 수 없는 규모면 조정을 안내한다", () => {
    const tasks = realCase();
    tasks[5] = { ...tasks[5], effort: "medium" };
    const r = run(tasks);
    expect(order(r)[0]).toBe("list");
    expect(reason(r, "list")).toContain("예상 소요시간이 길어요");
    expect(r.warnings[0]).toContain("마감 조정");
  });
});

describe("마감·긴급도", () => {
  it("마감이 여유 있는 높은 중요도보다 임박한 보통 작업이 앞선다", () => {
    expect(order(run([mk("high", { due: "2027-01-10", imp: "high" }), mk("soon", { due: TODAY, time: "17:00" })]))).toEqual(["soon", "high"]);
  });
  it("마감 시각이 있다는 이유만으로 앞서지 않는다(낮은 중요도, 임박)", () => {
    expect(order(run([mk("low", { due: TODAY, time: "17:00", imp: "low" }), mk("high", { due: TODAY, imp: "high" })]))).toEqual(["high", "low"]);
  });
  it("지난 마감은 따로 안내한다", () => {
    const r = run([mk("past", { due: TODAY, time: "09:00" }), mk("next", { due: "2027-01-03" })]);
    expect(reason(r, "past")).toContain("마감 시간이 지났");
    expect(r.warnings.join()).toContain("마감이 지난 작업이 1개");
  });
  it("긴 작업이라는 이유만으로 앞서지 않는다", () => {
    expect(order(run([mk("long", { effort: "long" }), mk("short", { effort: "short" })]))).toEqual(["short", "long"]);
  });
});

describe("선후 관계", () => {
  const pair = (due: string, time: string | null) => [
    mk("prep", { title: "가나상사 포트폴리오 정리" }),
    mk("other", { title: "청소", due: TODAY }),
    mk("send", { title: "가나상사 서류 제출", due, time, imp: "high" }),
  ];
  it("후행 마감이 임박하면 선행이 함께 앞으로 온다", () => {
    expect(order(run(pair(TODAY, "18:00")))).toEqual(["prep", "send", "other"]);
  });
  it("후행 마감이 멀면 더 급한 작업이 먼저다", () => {
    expect(order(run(pair("2027-01-20", null)))[0]).toBe("other");
  });
});

describe("동일 조건·가용 시간", () => {
  it("조건이 모두 같으면 등록 순서이되 같은 문장을 반복하지 않는다", () => {
    const r = run([mk("a"), mk("b"), mk("c")]);
    expect(order(r)).toEqual(["a", "b", "c"]);
    expect(new Set(r.taskRankings.map((x) => x.reason)).size).toBe(3);
  });
  it("순위는 가용 시간 선택지와 무관하고, 안내만 달라진다", () => {
    const tasks = realCase();
    const base = order(run(tasks, 60));
    for (const minutes of [120, 180, 240, 300, 360]) expect(order(run(tasks, minutes))).toEqual(base);
    expect(run(tasks, 60).warnings.join()).toContain("1시간");
    expect(run([mk("a", { effort: "short" }), mk("b", { effort: "short" })], 360).warnings).toEqual([]);
  });
  it("가용 시간보다 긴 작업은 나눠 하도록 안내한다", () => {
    const r = run([mk("big", { imp: "high", effort: "long" }), mk("small", { effort: "short" })], 60);
    expect(reason(r, "big")).toContain("나눠서");
    expect(r.warnings.join()).toContain("나눠서");
  });
  it("오늘이 아닌 날의 계획은 '이날'로 말한다", () => {
    const r = basicRecommend({ tasks: [mk("a", { effort: "long" }), mk("b", { effort: "long" })], projects: [], availableMinutes: 120, today: TODAY, planDate: "2026-12-31", nowTime: "10:00" });
    expect(r.warnings.join()).toContain("이날 가용시간");
  });
});

describe("AI 실패·날짜 변경", () => {
  it("한도 소진(서비스·Gemini)과 API 오류는 기본 추천으로 전환하고, 최신 결과가 있으면 덮어쓰지 않는다", () => {
    for (const code of ["SERVICE_RATE_LIMITED", "AI_RATE_LIMITED", "AI_UPSTREAM_ERROR", "AI_TIMEOUT"] as const) {
      expect(failureAction(code, false)).toBe("fallback");
      expect(failureAction(code, true)).toBe("error");
    }
  });
  it("전날 만든 추천은 날짜가 바뀌면 다시 추천받도록 표시한다", () => {
    const tasks = [mk("a"), mk("b")];
    const rec = createStoredRecommendation(run(tasks), "basic", { tasks, availableMinutes: 240, date: TODAY });
    expect(rec.recommendationType).toBe("basic");
    expect(isRecommendationStale(rec, tasks, 240, TODAY)).toBe(false);
    expect(isRecommendationStale(rec, tasks, 240, "2026-12-30")).toBe(true);
  });
});

describe("순위·이유·종합 안내의 일치", () => {
  it("급한 작업이 있으면 안내가 1순위 작업을 가리키고, 안내의 순서는 순위와 같다", () => {
    const tasks = realCase();
    const r = run(tasks);
    const title = (id: string) => tasks.find((t) => t.id === id)!.title;
    expect(r.warnings.join(" ").match(/‘([^’]+)’/)![1]).toBe(title(order(r)[0])); // 안내가 처음 언급하는 작업 = 1순위
    const plan = r.warnings.find((w) => w.includes("→"))!;
    const positions = order(r).slice(0, 3).map((id) => plan.indexOf(`‘${title(id).slice(0, 10)}`));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(positions.every((p) => p >= 0)).toBe(true);
  });
});
