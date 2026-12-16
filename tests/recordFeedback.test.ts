import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/date";
import { compare, dayFeedback, faceLevel, fullStreak, patternInsight, topPickDone, weekFeedback, type Feedback } from "@/lib/recordFeedback";
import { computeDayStats, ratePct } from "@/lib/stats";
import type { Effort, StoredRecommendation, Task } from "@/lib/types";

let n = 0;
/** date에 total개를 등록하고 앞의 done개를 완료한 작업들 */
function day(date: string, done: number, total: number, extra: Partial<Task> = {}): Task[] {
  return Array.from({ length: total }, (_, i) => ({
    id: `t${++n}`,
    projectId: null,
    title: `할 일 ${n}`,
    plannedDate: date,
    dueDate: null,
    dueTime: null,
    importance: "medium" as const,
    effort: null,
    legacyMinutes: null,
    isCompleted: i < done,
    completedAt: i < done ? `${date}T10:00:00.000Z` : null,
    createdAt: `${date}T09:00:00.000Z`,
    updatedAt: `${date}T09:00:00.000Z`,
    ...extra,
  }));
}
const text = (f: Feedback) => f.main.map((p) => p.text).join("");
const emText = (f: Feedback) => f.main.filter((p) => p.em).map((p) => p.text).join("");
const TODAY = "2026-12-14"; // 월
const day_ = (tasks: Task[], date: string, recommendations = {}) => dayFeedback({ tasks, recommendations, date, today: TODAY });

describe("표정 이모지 단계(실제 개수로 판단)", () => {
  it("경계값", () => {
    expect(faceLevel(0, 0)).toBeNull();
    expect(faceLevel(0, 4)).toBe(0);
    expect(faceLevel(1, 4)).toBe(1);
    expect(faceLevel(49, 100)).toBe(1);
    expect(faceLevel(2, 4)).toBe(2); // 50%
    expect(faceLevel(50, 100)).toBe(2);
    expect(faceLevel(74, 100)).toBe(2); // 74%
    expect(faceLevel(75, 100)).toBe(3); // 75%
    expect(faceLevel(3, 4)).toBe(3); // 4개 중 3개 = 75%
    expect(faceLevel(4, 5)).toBe(3); // 80%
    expect(faceLevel(99, 100)).toBe(3);
    expect(faceLevel(4, 4)).toBe(4);
  });
  it("4개 이하에서도 경험할 수 있다: 1/4=무표정, 2/4=미소, 3/4=볼터치 미소", () => {
    expect([1, 2, 3, 4].map((d) => faceLevel(d, 4))).toEqual([1, 2, 3, 4]);
    expect([1, 2, 3].map((d) => faceLevel(d, 3))).toEqual([1, 2, 4]); // 2/3=66%는 미소
  });
  it("지난 기록 리스트·그래프·주간·월간이 같은 기준이다(75%는 모두 볼터치 미소)", () => {
    expect(day_(day("2026-12-07", 3, 4), "2026-12-07").face).toBe(3);
    expect(weekFeedback({ tasks: day("2026-12-08", 3, 4), recommendations: {}, from: "2026-12-06", to: "2026-12-12", today: TODAY }).face).toBe(3);
  });
  it("이모지 기준만 바뀌고 기본 문구·하락 메시지 분기는 기존(80%) 그대로다", () => {
    const at75 = day_(day("2026-12-07", 3, 4), "2026-12-07");
    const at50 = day_(day("2026-12-07", 2, 4), "2026-12-07");
    expect(text(at75)).toBe(text(at50)); // 문구는 기존 구간(50~80%) 그대로
    const low = day_([...day("2026-12-06", 4, 4), ...day("2026-12-07", 3, 4)], "2026-12-07");
    expect(low.kind).toBe("lower"); // 75%라도 하락 메시지는 80% 미만 기준 유지
    expect(low.face).toBe(3);
  });
  it("반올림하면 100%가 되는 값(199/200)은 100%로 보지 않는다", () => {
    expect(Math.round((199 / 200) * 100)).toBe(100);
    expect(faceLevel(199, 200)).toBe(3);
  });
});

describe("비교 계산", () => {
  it("정확한 배수만 배수로 본다", () => {
    expect(compare({ done: 4, total: 4 }, { done: 2, total: 4 })?.multiple).toBe(2);
    expect(compare({ done: 3, total: 4 }, { done: 1, total: 4 })?.multiple).toBe(3);
    expect(compare({ done: 5, total: 7 }, { done: 2, total: 5 })?.multiple).toBeNull(); // 71% vs 40%: 1.78배
    expect(compare({ done: 2, total: 4 }, { done: 2, total: 5 })?.multiple).toBeNull();
  });
  it("이전 완료율이 0%이면 배수 비교를 하지 않고, 기록이 없으면 비교 자체가 없다", () => {
    const c = compare({ done: 2, total: 4 }, { done: 0, total: 3 })!;
    expect(c.multiple).toBeNull();
    expect(c.higher).toBe(true);
    expect(compare({ done: 2, total: 4 }, undefined)).toBeNull();
    expect(compare({ done: 2, total: 4 }, { done: 0, total: 0 })).toBeNull();
  });
});

describe("연속 전체 완료", () => {
  it("등록하고 모두 끝낸 날만 이어진다(할 일이 없는 날은 끊긴다)", () => {
    const tasks = [...day("2026-12-10", 2, 2), ...day("2026-12-11", 1, 1), ...day("2026-12-13", 3, 3), ...day("2026-12-14", 1, 1)];
    const stats = computeDayStats(tasks);
    expect(fullStreak(stats, "2026-12-11")).toBe(2);
    expect(fullStreak(stats, "2026-12-14")).toBe(2); // 12/12는 등록이 없어 끊김
  });
});

describe("하루 피드백: 기본 메시지 5단계 + 미등록", () => {
  it("오늘(진행형)", () => {
    const at = (d: number, t: number) => day_(day(TODAY, d, t), TODAY);
    expect(text(at(0, 4))).toBe("오늘도 가볍게 시작해 볼까요?");
    expect(text(at(1, 4))).toBe("기분 좋은 시작이에요");
    expect(text(at(2, 4))).toBe("어느새 절반 이상 해냈어요");
    expect(text(at(4, 5))).toBe("이제 거의 다 왔어요");
    expect(text(at(4, 4))).toBe("오늘 할 일을 모두 끝냈어요!");
    expect(at(4, 4).sub).toBe("계획한 걸 지켜낸 오늘, 꽤 뿌듯하죠?");
  });
  it("지난 날(회고형)", () => {
    const at = (d: number, t: number) => day_(day("2026-12-10", d, t), "2026-12-10");
    expect(text(at(0, 3))).toBe("계획대로 흘러가지 않은 날도 있죠");
    expect(text(at(1, 4))).toBe("작은 실천도 의미 있어요");
    expect(text(at(3, 5))).toBe("절반 이상 해냈어요");
    expect(text(at(9, 10))).toBe("대부분의 일을 마쳤네요");
    expect(text(at(2, 2))).toBe("모든 할 일을 끝냈어요!");
  });
  it("미등록·미래는 이모지 없이 별도 처리", () => {
    expect(day_([], "2026-12-10")).toMatchObject({ kind: "none", face: null, sub: undefined });
    expect(text(day_([], TODAY))).toBe("아직 오늘의 할 일이 없어요");
    expect(day_(day("2026-12-20", 0, 2), "2026-12-20")).toMatchObject({ kind: "future", face: null });
  });
});

describe("하루 피드백: 비교", () => {
  it("대표 복합 조건: 전날 50%, 선택일 4/4 → 2배(Teal 강조) + 100% 이모지", () => {
    const tasks = [...day("2026-12-07", 2, 4), ...day("2026-12-08", 4, 4)];
    const f = day_(tasks, "2026-12-08");
    expect(text(f)).toBe("전날보다 완료율이 2배 높아졌어요!");
    expect(emText(f)).toBe("2배 높아졌어요!");
    expect(f.sub).toBe("눈에 띄는 변화네요. 정말 멋져요");
    expect(f.face).toBe(4);
  });
  it("오늘은 어제와 비교하고 진행형 서브를 쓴다. 완료 상태면 다음 일을 권하지 않는다", () => {
    const tasks = [...day("2026-12-13", 2, 4), ...day(TODAY, 4, 4)];
    const f = day_(tasks, TODAY);
    expect(text(f)).toBe("어제보다 완료율이 2배 높아졌어요!");
    expect(f.sub).toBe("계획한 걸 지켜낸 오늘, 꽤 뿌듯하죠?");
    const mid = day_([...day("2026-12-13", 1, 4), ...day(TODAY, 2, 4)], TODAY);
    expect(text(mid)).toBe("어제보다 완료율이 2배 높아졌어요!");
    expect(mid.sub).toBe("이 리듬 그대로 이어가 볼까요?");
  });
  it("배수가 아니면 상승, 완료율이 같아도 개수가 늘면 개수 증가", () => {
    expect(day_([...day("2026-12-06", 2, 5), ...day("2026-12-07", 3, 5)], "2026-12-07").kind).toBe("higher");
    const more = day_([...day("2026-12-06", 2, 4), ...day("2026-12-07", 3, 6)], "2026-12-07");
    expect(more.kind).toBe("more");
    expect(text(more)).toBe("전날보다 1개의 일을 더 끝냈어요");
  });
  it("전날 기록이 없으면 0%로 가정하지 않고 기본 메시지", () => {
    expect(day_(day("2026-12-07", 2, 4), "2026-12-07").kind).toBe("default");
  });
  it("전날이 0%였으면 배수 대신 일반 상승", () => {
    const f = day_([...day("2026-12-06", 0, 3), ...day("2026-12-07", 2, 4)], "2026-12-07");
    expect(f.kind).toBe("higher");
  });
  it("오늘은 하락·정체 메시지를 보여주지 않는다", () => {
    expect(day_([...day("2026-12-13", 3, 4), ...day(TODAY, 1, 4)], TODAY).kind).toBe("default");
    expect(day_([...day("2026-12-13", 2, 4), ...day(TODAY, 2, 4)], TODAY).kind).toBe("default");
  });
  it("지난 날의 하락은 80% 미만일 때만", () => {
    const low = day_([...day("2026-12-06", 4, 4), ...day("2026-12-07", 2, 4)], "2026-12-07");
    expect(text(low)).toBe("전날보다 완료율이 낮아졌어요");
    // 85%라면 하락했더라도 기본 메시지, 이모지는 볼터치 미소(3)
    const high = day_([...day("2026-12-06", 20, 20), ...day("2026-12-07", 17, 20)], "2026-12-07");
    expect(high.kind).toBe("default");
    expect(text(high)).toBe("대부분의 일을 마쳤네요");
    expect(high.face).toBe(3);
  });
});

describe("하루 피드백: 연속·주간·추천 1순위", () => {
  it("3일 연속 전체 완료가 가장 먼저", () => {
    const tasks = [...day("2026-12-05", 1, 2), ...day("2026-12-06", 2, 2), ...day("2026-12-07", 1, 1), ...day("2026-12-08", 3, 3)];
    const f = day_(tasks, "2026-12-08");
    expect(text(f)).toBe("3일 연속 모든 할 일을 끝냈어요!");
    expect(emText(f)).toBe("3일 연속");
    expect(day_(tasks, "2026-12-07").kind).not.toBe("streak"); // 2일째
  });
  it("오늘: 이번 주에 전체 완료한 날이 2일 이상이면 알려 준다(1일이면 기본 메시지)", () => {
    const wed = "2026-12-16"; // 주는 12/13(일)부터
    const at = (tasks: Task[]) => dayFeedback({ tasks, recommendations: {}, date: wed, today: wed });
    const two = at([...day("2026-12-13", 2, 2), ...day("2026-12-14", 1, 1), ...day(wed, 1, 3)]);
    expect(text(two)).toBe("이번 주 벌써 2일이나 모든 할 일을 끝냈어요!");
    expect(two.sub).toBe("뿌듯한 하루가 하나둘 늘어나고 있어요");
    // 지난주의 전체 완료는 세지 않는다
    expect(at([...day("2026-12-11", 2, 2), ...day("2026-12-12", 1, 1), ...day(wed, 1, 3)]).kind).toBe("default");
    expect(at([...day("2026-12-13", 2, 2), ...day(wed, 1, 3)]).kind).toBe("default");
  });
  it("추천 1순위를 끝냈으면 알려 준다(추천 기록과 연결된 경우만)", () => {
    const list = day("2026-12-09", 0, 3);
    list[1].isCompleted = true;
    const rec = (id: string) =>
      ({ taskRankings: [{ taskId: id, rank: 1, reason: "" }, { taskId: list[0].id, rank: 2, reason: "" }], projectRankings: [], warnings: [] }) as unknown as StoredRecommendation;
    const f = day_(list, "2026-12-09", { "2026-12-09": rec(list[1].id) });
    expect(text(f)).toBe("첫 번째로 추천한 일을 끝냈어요");
    expect(day_(list, "2026-12-09", { "2026-12-09": rec(list[0].id) }).kind).toBe("default"); // 1순위는 미완료
    expect(day_(list, "2026-12-09").kind).toBe("default"); // 추천 기록 없음
    expect(topPickDone(undefined, list, "2026-12-09")).toBeNull();
  });
});

describe("주차 피드백(월간)", () => {
  // 2026-12 월 기준 주(일~토): 12/6~12/12, 12/13~12/19. 오늘 12/14(월)
  const prevWeek = (done: number, total: number) => day("2026-12-07", done, total);
  it("진행 중인 주는 지난주의 같은 경과 구간과 비교한다(지난주보다)", () => {
    // 이번 주 경과: 12/13(일), 12/14(월) / 지난주 같은 구간: 12/6(일), 12/7(월)
    const tasks = [...day("2026-12-06", 1, 4), ...day("2026-12-07", 1, 4), ...day("2026-12-13", 2, 4), ...day("2026-12-14", 2, 4)];
    const f = weekFeedback({ tasks, recommendations: {}, from: "2026-12-13", to: "2026-12-19", today: TODAY });
    expect(text(f)).toBe("지난주보다 완료율이 2배 높아졌어요!");
    // 지난주 12/8 이후 기록은 비교 구간에 들어가지 않는다
    const withLater = [...tasks, ...day("2026-12-11", 0, 6)];
    expect(text(weekFeedback({ tasks: withLater, recommendations: {}, from: "2026-12-13", to: "2026-12-19", today: TODAY }))).toBe("지난주보다 완료율이 2배 높아졌어요!");
  });
  it("진행 중인 주에는 하락·동일 비교를 보여주지 않는다", () => {
    const tasks = [...day("2026-12-06", 4, 4), ...day("2026-12-13", 1, 4)];
    const f = weekFeedback({ tasks, recommendations: {}, from: "2026-12-13", to: "2026-12-19", today: TODAY });
    expect(f.kind).toBe("default");
    expect(text(f)).toBe("기분 좋은 시작이에요");
    expect(f.sub).toBe("서두르지 않고 하나씩 이어가도 좋아요");
  });
  it("끝난 주는 '앞선 주보다'로 비교하고, 하락은 80% 미만일 때만", () => {
    const tasks = [...prevWeek(4, 4), ...day("2026-11-30", 4, 4), ...day("2026-12-08", 1, 4)];
    const f = weekFeedback({ tasks: [...day("2026-12-01", 4, 4), ...day("2026-12-08", 1, 4)], recommendations: {}, from: "2026-12-06", to: "2026-12-12", today: TODAY });
    expect(f.kind).toBe("lower");
    expect(text(f)).toBe("앞선 주보다 완료율이 낮아졌어요");
    expect(tasks.length).toBeGreaterThan(0);
  });
  it("끝난 주의 전체 완료 일수 / 100%", () => {
    const tasks = [...day("2026-12-07", 2, 2), ...day("2026-12-08", 1, 1), ...day("2026-12-09", 1, 3)];
    const f = weekFeedback({ tasks, recommendations: {}, from: "2026-12-06", to: "2026-12-12", today: TODAY });
    expect(text(f)).toBe("2일 동안 모든 할 일을 끝냈어요");
    const all = weekFeedback({ tasks: [...day("2026-12-07", 2, 2), ...day("2026-12-08", 1, 1)], recommendations: {}, from: "2026-12-06", to: "2026-12-12", today: TODAY });
    expect(text(all)).toBe("한 주의 할 일을 모두 끝냈어요!");
  });
  it("월 경계의 일부 주(2일짜리 막대)도 같은 길이의 직전 기간과 비교한다", () => {
    const tasks = [...day("2026-11-24", 1, 4), ...day("2026-11-25", 1, 4), ...day("2026-12-01", 2, 4), ...day("2026-12-02", 2, 4)];
    // 12월의 첫 주 막대: 12/1(화)~12/5(토)가 아니라 12/1~12/5. 직전 비교 구간은 11/24~11/28
    const f = weekFeedback({ tasks, recommendations: {}, from: "2026-12-01", to: "2026-12-05", today: TODAY });
    expect(text(f)).toBe("앞선 주보다 완료율이 2배 높아졌어요!");
  });
  it("미래 주차는 집계하지 않는다", () => {
    expect(weekFeedback({ tasks: day("2026-12-21", 0, 3), recommendations: {}, from: "2026-12-20", to: "2026-12-26", today: TODAY }).kind).toBe("future");
  });
});

describe("주차 기본 카피(확정 문구)", () => {
  const wk = (tasks: Task[], from: string, to: string) => weekFeedback({ tasks, recommendations: {}, from, to, today: TODAY });
  const row = (f: Feedback) => [text(f), f.sub];
  it("진행 중인 이번 주(12/13~, 오늘 12/14)", () => {
    const at = (d: number, t: number) => row(wk(day(TODAY, d, t), "2026-12-13", "2026-12-19"));
    expect(at(0, 4)).toEqual(["이번 주도 가볍게 시작해 볼까요?", "부담 없는 일부터 하나씩 시작해요"]);
    expect(at(1, 4)).toEqual(["기분 좋은 시작이에요", "서두르지 않고 하나씩 이어가도 좋아요"]);
    expect(at(2, 4)).toEqual(["어느새 절반 이상 해냈어요", "이 리듬 그대로 이어가 볼까요?"]);
    expect(at(4, 5)).toEqual(["이번 주 계획도 거의 다 왔어요", "남은 일도 차근차근 마무리해 봐요"]);
    expect(at(4, 4)).toEqual(["지금까지 계획한 일을 모두 끝냈어요!", "이번 주도 좋은 흐름을 이어가고 있네요"]);
    expect(row(wk([], "2026-12-13", "2026-12-19"))).toEqual(["아직 이번 주 기록이 없어요", "작은 계획부터 시작해 볼까요?"]);
  });
  it("종료된 주차(12/6~12/12)", () => {
    const at = (d: number, t: number) => row(wk(day("2026-12-08", d, t), "2026-12-06", "2026-12-12"));
    expect(at(0, 4)).toEqual(["계획대로 흘러가지 않은 주도 있죠", "다음 계획은 조금 여유 있게 세워도 좋아요"]);
    expect(at(1, 4)).toEqual(["작은 실천도 의미 있어요", "해낸 일이 있다는 것만으로도 좋은 시작이에요"]);
    expect(at(2, 4)).toEqual(["한 주 계획의 절반 이상을 해냈어요", "하나씩 실천하며 쌓아온 성취예요"]);
    expect(at(4, 5)).toEqual(["대부분의 일을 마쳤네요", "남은 일은 여유 있게 다시 계획해도 좋아요"]);
    expect(row(wk([], "2026-12-06", "2026-12-12"))).toEqual(["등록한 할 일이 없어요", undefined]);
  });
});

describe("메인 카피 Teal 강조 범위(핵심 수치·키워드만, 전체 문구는 그대로)", () => {
  const week = (tasks: Task[], from: string, to: string) => weekFeedback({ tasks, recommendations: {}, from, to, today: TODAY });
  const check = (f: Feedback, full: string, em: string) => {
    expect(text(f)).toBe(full);
    expect(emText(f)).toBe(em);
  };
  it("일별", () => {
    check(day_([...day("2026-12-07", 2, 4), ...day("2026-12-08", 4, 4)], "2026-12-08"), "전날보다 완료율이 2배 높아졌어요!", "2배 높아졌어요!");
    check(day_([...day("2026-12-13", 1, 4), ...day(TODAY, 2, 4)], TODAY), "어제보다 완료율이 2배 높아졌어요!", "2배 높아졌어요!");
    check(day_([...day("2026-12-06", 2, 5), ...day("2026-12-07", 3, 5)], "2026-12-07"), "전날보다 완료율이 높아졌어요", "높아졌어요");
    check(day_([...day("2026-12-06", 2, 4), ...day("2026-12-07", 3, 6)], "2026-12-07"), "전날보다 1개의 일을 더 끝냈어요", "1개의 일");
    const streak = [...day("2026-12-05", 1, 1), ...day("2026-12-06", 2, 2), ...day("2026-12-07", 1, 1)];
    check(day_(streak, "2026-12-07"), "3일 연속 모든 할 일을 끝냈어요!", "3일 연속");
    const wed = "2026-12-16";
    check(dayFeedback({ tasks: [...day("2026-12-13", 2, 2), ...day("2026-12-14", 1, 1), ...day(wed, 1, 3)], recommendations: {}, date: wed, today: wed }), "이번 주 벌써 2일이나 모든 할 일을 끝냈어요!", "2일이나");
  });
  it("추천 1순위", () => {
    const list = day("2026-12-09", 0, 3);
    list[1].isCompleted = true;
    const rec = { taskRankings: [{ taskId: list[1].id, rank: 1, reason: "" }], projectRankings: [], warnings: [] } as unknown as StoredRecommendation;
    check(day_(list, "2026-12-09", { "2026-12-09": rec }), "첫 번째로 추천한 일을 끝냈어요", "첫 번째로 추천한 일");
  });
  it("주차", () => {
    const tasks = [...day("2026-12-06", 1, 4), ...day("2026-12-07", 1, 4), ...day("2026-12-13", 2, 4), ...day(TODAY, 2, 4)];
    check(week(tasks, "2026-12-13", "2026-12-19"), "지난주보다 완료율이 2배 높아졌어요!", "2배 높아졌어요!");
    check(week([...day("2026-12-07", 2, 2), ...day("2026-12-08", 1, 1), ...day("2026-12-09", 1, 3)], "2026-12-06", "2026-12-12"), "2일 동안 모든 할 일을 끝냈어요", "2일 동안");
  });
  it("개인 실행 패턴(월간)", () => {
    const rows = [...Array.from({ length: 8 }, () => [3, 3]), ...Array.from({ length: 8 }, () => [1, 6])] as Array<[number, number]>;
    const f = patternInsight({ tasks: rows.flatMap(([d, t], i) => day(addDays("2026-10-01", i), d, t)), recommendations: {}, upTo: "2026-12-13", today: TODAY })!;
    check(f, "할 일이 3개 이하인 날의 완료율이 높아요", "3개 이하");
  });
  it("강조 기준은 긍정·부정이 아니라 핵심 성취·데이터 변화(하락도 같은 Teal, 위로 문구는 강조 없음)", () => {
    const low = day_([...day("2026-12-06", 4, 4), ...day("2026-12-07", 2, 4)], "2026-12-07");
    check(low, "전날보다 완료율이 낮아졌어요", "낮아졌어요");
    const wk = week([...day("2026-12-01", 4, 4), ...day("2026-12-08", 1, 4)], "2026-12-06", "2026-12-12");
    check(wk, "앞선 주보다 완료율이 낮아졌어요", "낮아졌어요");
    // 달성 수준
    check(day_(day("2026-12-07", 2, 4), "2026-12-07"), "절반 이상 해냈어요", "절반 이상");
    check(week(day("2026-12-08", 2, 4), "2026-12-06", "2026-12-12"), "한 주 계획의 절반 이상을 해냈어요", "절반 이상");
    check(day_(day("2026-12-07", 4, 5), "2026-12-07"), "대부분의 일을 마쳤네요", "대부분");
    // 정서적 위로·격려 문구는 강조 없음
    expect(emText(day_(day("2026-12-07", 0, 4), "2026-12-07"))).toBe("");
    expect(emText(day_(day("2026-12-07", 1, 4), "2026-12-07"))).toBe("");
  });
});

describe("실제 100%가 아니면 전체 완료로 보지 않는다(반올림 방지)", () => {
  it("199/200은 99%, 전체 완료 문구·이모지가 아니다", () => {
    expect(ratePct(199, 200)).toBe(99);
    expect(ratePct(1, 300)).toBe(1);
    expect(ratePct(200, 200)).toBe(100);
    const f = day_(day("2026-12-07", 199, 200), "2026-12-07");
    expect(f.face).toBe(3);
    expect(text(f)).not.toContain("모두");
    const w = weekFeedback({ tasks: day("2026-12-08", 199, 200), recommendations: {}, from: "2026-12-06", to: "2026-12-12", today: TODAY });
    expect(w.face).toBe(3);
    expect(text(w)).not.toContain("모두");
  });
  it("전체 완료 상태의 서브 카피는 남은 일을 시작하라고 하지 않는다", () => {
    for (const f of [day_(day(TODAY, 4, 4), TODAY), day_(day("2026-12-07", 4, 4), "2026-12-07")]) expect(f.sub).not.toMatch(/시작/);
  });
});

describe("개인 실행 패턴(보수적인 표본 기준)", () => {
  const build = (rows: Array<[number, number]>, start = "2026-10-01") => rows.flatMap(([d, t], i) => day(addDays(start, i), d, t));
  const input = (tasks: Task[], upTo = "2026-12-13") => ({ tasks, recommendations: {}, upTo, today: TODAY });

  it("기록이 14일보다 적으면 만들지 않는다", () => {
    expect(patternInsight(input(build(Array.from({ length: 13 }, () => [1, 2] as [number, number]))))).toBeNull();
  });
  it("할 일이 3개 이하인 날의 완료율이 20%p 이상 높고 두 그룹이 각각 5일 이상일 때", () => {
    const rows: Array<[number, number]> = [...Array.from({ length: 8 }, () => [3, 3] as [number, number]), ...Array.from({ length: 8 }, () => [1, 6] as [number, number])];
    const p = patternInsight(input(build(rows)));
    expect(p?.kind).toBe("pattern");
    expect(p && text(p)).toBe("할 일이 3개 이하인 날의 완료율이 높아요");
    // 한쪽 그룹이 4일뿐이면 단정하지 않는다
    const thin: Array<[number, number]> = [...Array.from({ length: 4 }, () => [3, 3] as [number, number]), ...Array.from({ length: 12 }, () => [1, 6] as [number, number])];
    expect(patternInsight(input(build(thin)))).toBeNull();
  });
  it("차이가 20%p 미만이면 만들지 않는다", () => {
    const rows: Array<[number, number]> = [...Array.from({ length: 8 }, () => [2, 3] as [number, number]), ...Array.from({ length: 8 }, () => [4, 6] as [number, number])];
    expect(patternInsight(input(build(rows)))).toBeNull();
  });
  it("선택한 기간 이후의 기록과 오늘은 분석에 넣지 않는다", () => {
    const rows: Array<[number, number]> = [...Array.from({ length: 8 }, () => [3, 3] as [number, number]), ...Array.from({ length: 8 }, () => [1, 6] as [number, number])];
    const tasks = build(rows); // 10/1~10/16
    expect(patternInsight(input(tasks, "2026-10-12"))).toBeNull(); // 12일치만 → 14일 미만
    expect(patternInsight(input(tasks, "2026-10-16"))?.kind).toBe("pattern");
  });
  it("요일별: 21일 이상, 요일마다 3일 이상, 평균보다 15%p·2위보다 10%p 이상 높을 때", () => {
    // 10/1(목)부터 28일. 일요일만 100%, 나머지 40%
    const tasks = Array.from({ length: 28 }, (_, i) => {
      const date = addDays("2026-10-01", i);
      const sunday = new Date(`${date}T00:00:00`).getDay() === 0;
      return day(date, sunday ? 5 : 2, 5);
    }).flat();
    const p = patternInsight(input(tasks, "2026-11-30"));
    expect(p && text(p)).toBe("일요일의 완료율이 가장 높아요");
  });
  it("예상 소요시간별: 그룹마다 10건 이상, 20%p 이상 차이", () => {
    const eff = (e: Effort, done: boolean, date: string) => day(date, done ? 1 : 0, 1, { effort: e })[0];
    const tasks: Task[] = [];
    for (let i = 0; i < 16; i++) {
      const date = addDays("2026-10-01", i);
      tasks.push(eff("short", true, date), eff("short", true, date), eff("long", i % 4 === 0, date), eff("medium", false, date), eff("medium", false, date));
    }
    const p = patternInsight(input(tasks));
    expect(p && text(p)).toBe("1시간 이내의 할 일을 더 자주 완료했어요");
  });
});

describe("메시지 맥락 적합성: 선택한 기간의 실제 달성 상태 우선", () => {
  const rec = (tasks: Task[], topIdx: number): StoredRecommendation =>
    ({ taskRankings: [{ taskId: tasks[topIdx].id, rank: 1, reason: "" }], projectRankings: [], warnings: [] }) as unknown as StoredRecommendation;
  /** 일부 날은 3개 이하를 모두 끝내고 나머지는 많이 등록해 거의 못 끝낸 개인 기록(할 일 개수 패턴이 성립한다) */
  const history = () => [...Array.from({ length: 10 }, (_, i) => day(addDays("2026-10-01", i), 3, 3)), ...Array.from({ length: 10 }, (_, i) => day(addDays("2026-10-11", i), 1, 6))].flat();
  const wk = (tasks: Task[], from: string, to: string) => weekFeedback({ tasks, recommendations: {}, from, to, today: TODAY });

  describe("완료율 0%: 개인 패턴·성취 메시지 없이 기존 0% 기본 메시지", () => {
    it("0/12 주차: 누적 기록으로는 패턴이 성립해도 노출하지 않는다", () => {
      const tasks = [...history(), ...day("2026-11-09", 0, 6), ...day("2026-11-10", 0, 6)];
      expect(patternInsight({ tasks, recommendations: {}, upTo: "2026-11-14", today: TODAY })?.kind).toBe("pattern"); // 게이트 전이라면 노출됐을 패턴
      const f = wk(tasks, "2026-11-08", "2026-11-14");
      expect(f.kind).toBe("default");
      expect(text(f)).toBe("계획대로 흘러가지 않은 주도 있죠");
      expect(f.face).toBe(0);
    });
    it("오늘 0%·지난 날 0%(전날보다 낮아도) → 0% 기본 메시지", () => {
      expect(text(day_(day(TODAY, 0, 3), TODAY))).toBe("오늘도 가볍게 시작해 볼까요?");
      const past = day_([...day("2026-12-06", 4, 4), ...day("2026-12-07", 0, 4)], "2026-12-07");
      expect(past.kind).toBe("default");
      expect(text(past)).toBe("계획대로 흘러가지 않은 날도 있죠");
    });
  });

  describe("추천 1순위 완료: 0% 초과~50% 미만의 격려, 상승 비교보다 아래", () => {
    it("2/9 + 1순위 완료 → 첫 번째로 추천한 일을 끝냈어요", () => {
      const list = day("2026-12-07", 2, 9);
      expect(text(day_(list, "2026-12-07", { "2026-12-07": rec(list, 0) }))).toBe("첫 번째로 추천한 일을 끝냈어요");
    });
    it("완료율이 오른 날은 상승 비교가 먼저(추천 1순위가 가리지 않는다)", () => {
      const list = [...day("2026-12-06", 1, 9), ...day("2026-12-07", 3, 9)];
      const today = list.filter((t) => t.plannedDate === "2026-12-07");
      const f = day_(list, "2026-12-07", { "2026-12-07": rec(today, 0) });
      expect(f.kind).toBe("multiple");
    });
    it("50% 이상에서는 쓰지 않는다: 4/6은 기본 진행 메시지, 상승이면 상승 비교", () => {
      const list = day(TODAY, 4, 6);
      const r = { [TODAY]: rec(list, 0) };
      expect(text(day_(list, TODAY, r))).toBe("어느새 절반 이상 해냈어요");
      const withPrev = [...day("2026-12-13", 3, 6), ...list];
      expect(text(day_(withPrev, TODAY, r))).toBe("어제보다 완료율이 높아졌어요");
      const half = day("2026-12-07", 3, 6);
      expect(day_(half, "2026-12-07", { "2026-12-07": rec(half, 0) }).kind).toBe("default"); // 정확히 50%
      const under = day("2026-12-07", 2, 6);
      expect(day_(under, "2026-12-07", { "2026-12-07": rec(under, 0) }).kind).toBe("top-pick");
    });
    it("순서: 전체 완료 일수(7) → 추천 1순위(8) → 하락(10)", () => {
      const wed = "2026-12-16";
      const days = [...day("2026-12-13", 2, 2), ...day("2026-12-14", 1, 1), ...day(wed, 1, 4)];
      const cur = days.filter((t) => t.plannedDate === wed);
      expect(dayFeedback({ tasks: days, recommendations: { [wed]: rec(cur, 0) }, date: wed, today: wed }).kind).toBe("week-full");
      const past = [...day("2026-12-06", 6, 9), ...day("2026-12-07", 2, 9)];
      const cur2 = past.filter((t) => t.plannedDate === "2026-12-07");
      expect(day_(past, "2026-12-07", { "2026-12-07": rec(cur2, 0) }).kind).toBe("top-pick");
      expect(day_(past, "2026-12-07").kind).toBe("lower");
    });
  });

  describe("개인 실행 패턴: 완료율 50% 이상 + 선택한 주와의 관련성", () => {
    it("관련 있는 주(3개 이하 날이 있고 그날 완료율이 좋음, 주 전체 56%) → 노출", () => {
      const tasks = [...history(), ...day("2026-11-09", 3, 3), ...day("2026-11-10", 2, 6)];
      const f = wk(tasks, "2026-11-08", "2026-11-14");
      expect(f.kind).toBe("pattern");
      expect(text(f)).toBe("할 일이 3개 이하인 날의 완료율이 높아요");
      expect(emText(f)).toBe("3개 이하");
    });
    it("선택 주에 3개 이하인 날이 없으면 건너뛰고 다음 조건(기본 메시지)", () => {
      const tasks = [...history(), ...day("2026-11-09", 4, 6), ...day("2026-11-10", 3, 6)];
      const f = wk(tasks, "2026-11-08", "2026-11-14");
      expect(f.kind).toBe("default");
      expect(text(f)).toBe("한 주 계획의 절반 이상을 해냈어요");
    });
    it("완료율이 50% 미만이면(누적 패턴이 성립해도) 평가하지 않는다", () => {
      const tasks = [...history(), ...day("2026-11-09", 3, 3), ...day("2026-11-10", 0, 12)];
      expect(wk(tasks, "2026-11-08", "2026-11-14").kind).not.toBe("pattern"); // 3/15 = 20%
    });
    it("요일 패턴: 그 요일이 선택한 주에 없거나 그날 성과가 낮으면 건너뛴다", () => {
      // 4주 동안 월요일만 모두 끝내고 나머지는 절반 이하
      const rows = Array.from({ length: 28 }, (_, i) => day(addDays("2026-10-04", i), i % 7 === 1 ? 4 : 1, 4)).flat(); // 10/5가 월요일
      const input = (period?: { from: string; to: string }) => patternInsight({ tasks: rows, recommendations: {}, upTo: "2026-11-01", today: TODAY, period });
      expect(text(input()!)).toBe("월요일의 완료율이 가장 높아요");
      expect(input({ from: "2026-10-25", to: "2026-10-31" })?.kind).toBe("pattern"); // 월요일(10/26)이 있고 100%
      expect(input({ from: "2026-10-27", to: "2026-10-31" })).toBeNull(); // 화~토만: 월요일 기록 없음
    });
    it("소요시간 패턴: 선택 주에 그 소요시간 할 일이 없거나 완료하지 못했으면 건너뛴다", () => {
      const eff = (date: string, effort: Effort, done: boolean) => day(date, done ? 1 : 0, 1, { effort })[0];
      const rows: Task[] = [];
      for (let i = 0; i < 16; i++) rows.push(eff(addDays("2026-10-01", i), "short", true), eff(addDays("2026-10-01", i), "long", false));
      const p = (period?: { from: string; to: string }, extra: Task[] = []) => patternInsight({ tasks: [...rows, ...extra], recommendations: {}, upTo: "2026-10-31", today: TODAY, period });
      expect(text(p()!)).toBe("1시간 이내의 할 일을 더 자주 완료했어요");
      expect(p({ from: "2026-10-05", to: "2026-10-11" })?.kind).toBe("pattern"); // 그 주에 short 완료 기록이 있음
      expect(p({ from: "2026-10-20", to: "2026-10-26" })).toBeNull(); // 그 주에는 short 할 일 자체가 없음
      expect(p({ from: "2026-10-20", to: "2026-10-26" }, [eff("2026-10-21", "short", false)])).toBeNull(); // 있어도 완료 못함
    });
    it("추천 1순위 패턴: 선택한 주에 연결된 추천·완료 기록이 있을 때만", () => {
      const rows = Array.from({ length: 16 }, (_, i) => day(addDays("2026-10-01", i), 2, 4)).flat();
      const recs: Record<string, StoredRecommendation> = {};
      for (let i = 0; i < 16; i++) {
        const d = addDays("2026-10-01", i);
        const list = rows.filter((t) => t.plannedDate === d);
        recs[d] = rec(list, 0);
      }
      const p = (period?: { from: string; to: string }, r = recs) => patternInsight({ tasks: rows, recommendations: r, upTo: "2026-10-16", today: TODAY, period });
      expect(p()?.kind).toBe("pattern");
      expect(text(p()!)).toBe("추천 1순위 할 일의 100%를 완료했어요");
      expect(p({ from: "2026-10-05", to: "2026-10-11" })?.kind).toBe("pattern");
      const without = { ...recs };
      for (let i = 4; i < 11; i++) delete without[addDays("2026-10-01", i)]; // 10/5~10/11 추천 없음
      expect(p({ from: "2026-10-05", to: "2026-10-11" }, without)).toBeNull();
    });
  });

  describe("그 밖의 우선순위 유지", () => {
    it("100%: 연속 달성·전체 완료·긍정 비교가 그대로 먼저", () => {
      const streak = [...day("2026-12-05", 1, 1), ...day("2026-12-06", 2, 2), ...day("2026-12-07", 1, 1)];
      expect(day_(streak, "2026-12-07").kind).toBe("streak");
      expect(day_([...day("2026-12-06", 2, 4), ...day("2026-12-07", 4, 4)], "2026-12-07").kind).toBe("multiple");
    });
    it("다른 날짜·주차를 고르거나 완료 상태가 바뀌면 그에 맞게 다시 평가된다", () => {
      const a = day("2026-12-07", 2, 9);
      const r = { "2026-12-07": rec(a, 0) };
      expect(day_(a, "2026-12-07", r).kind).toBe("top-pick");
      const more = a.map((t, i) => (i < 5 ? { ...t, isCompleted: true } : t)); // 5/9 = 56%
      expect(day_(more, "2026-12-07", r).kind).toBe("default");
      expect(day_(more, "2026-12-08").kind).toBe("none");
    });
  });
});
