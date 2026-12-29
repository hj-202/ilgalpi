import { describe, expect, it } from "vitest";
import { basicRecommend } from "../lib/recommend/basic";
import { createStoredRecommendation } from "../lib/recommend/buildRequest";
import { currentNotes, EXPIRED_NOTE, expiredSince } from "../lib/recommend/display";
import { inferDependencies } from "../lib/recommend/plan";
import type { Effort, Importance, Task } from "../lib/types";

/*
 * 실제 입력할 법한 작업 조합. 기대 순위는 구현을 실행하기 전에 "사람이라면 이 순서로 해야 마감을 덜 놓친다"는 기준으로 정했다.
 * 표기: [이름, 마감(오늘 기준 일수 | null), 시각 | null, 중요도, 규모 | null]
 */
export const TODAY = "2026-12-29";
type Row = [string, number | null, string | null, Importance, Effort | null];
export interface Scenario { id: string; what: string; now: string; avail: number; rows: Row[]; expect: string[] }

const H: Importance = "high", M: Importance = "medium", L: Importance = "low";
export const SCENARIOS: Scenario[] = [
  { id: "S1", what: "1시간 남은 보고 vs 오늘 마감 중요 업무", now: "10:00", avail: 240,
    rows: [["기획안 초안", 7, null, H, "long"], ["팀 메일 회신", null, null, L, "short"], ["견적서 발송", 0, null, H, "medium"], ["주간 보고서 제출", 0, "11:00", M, "short"]],
    expect: ["주간 보고서 제출", "견적서 발송", "기획안 초안", "팀 메일 회신"] },
  { id: "S2", what: "30분 남은 낮은 중요도 vs 내일 큰 중요 업무", now: "14:00", avail: 240,
    rows: [["면접 준비", 1, null, H, "long"], ["택배 접수", 0, "14:30", L, "short"]], expect: ["택배 접수", "면접 준비"] },
  { id: "S3", what: "남은 시간 안에 못 끝내는 중요 보고서", now: "17:00", avail: 120,
    rows: [["메일 답장", 0, "18:00", M, "short"], ["결산 보고서", 0, "18:00", H, "long"]], expect: ["결산 보고서", "메일 답장"] },
  { id: "S4", what: "지난 마감이 섞인 목록", now: "10:00", avail: 240,
    rows: [["영수증 정리", -5, null, L, "short"], ["계약서 검토", 0, null, H, "medium"], ["세금 신고", -1, null, H, "medium"]],
    expect: ["세금 신고", "계약서 검토", "영수증 정리"] },
  { id: "S5", what: "선행·후행 사이에 더 급한 일", now: "13:00", avail: 240,
    rows: [["A사 포트폴리오 정리", null, null, M, "medium"], ["A사 서류 제출", 3, null, H, "short"], ["월세 송금", 0, "15:00", M, "short"]],
    expect: ["월세 송금", "A사 포트폴리오 정리", "A사 서류 제출"] },
  { id: "S6", what: "선후 작업(18시 제출)과 1시간 남은 낮은 중요도 작업", now: "13:00", avail: 300,
    rows: [["B사 포트폴리오 정리", null, null, M, "medium"], ["B사 서류 제출", 0, "18:00", H, "medium"], ["회의 자료 인쇄", 0, "14:00", L, "short"]],
    expect: ["회의 자료 인쇄", "B사 포트폴리오 정리", "B사 서류 제출"] },
  { id: "S7", what: "자정 직후 마감(날짜는 내일)", now: "23:00", avail: 120,
    rows: [["일기 쓰기", 0, null, L, "short"], ["서버 점검 공지", 1, "00:30", H, "medium"]], expect: ["서버 점검 공지", "일기 쓰기"] },
  { id: "S8", what: "이미 지난 시각 vs 아직 살릴 수 있는 일", now: "15:00", avail: 120,
    rows: [["오전 회의록", 0, "14:00", H, "short"], ["입금 확인 요청", 0, "15:30", M, "short"]], expect: ["입금 확인 요청", "오전 회의록"] },
  { id: "S9", what: "마감 없는 작업들", now: "10:00", avail: 120,
    rows: [["블로그 구상", null, null, L, "short"], ["자격증 공부", null, null, H, "long"], ["책상 정리", null, null, M, "short"], ["연금 상담 예약", null, null, H, "short"]],
    expect: ["연금 상담 예약", "자격증 공부", "책상 정리", "블로그 구상"] },
  { id: "S10", what: "'지원'이 제출이 아닌 제목(선후 관계 오인)", now: "10:00", avail: 240,
    rows: [["고객 지원 매뉴얼 작성", 0, null, H, "medium"], ["고객 설문 문항 정리", null, null, L, "short"]],
    expect: ["고객 지원 매뉴얼 작성", "고객 설문 문항 정리"] },
  { id: "S11", what: "멀리 있는 중요 업무 vs 오늘 마감 보통", now: "10:00", avail: 120,
    rows: [["연간 계획", 10, null, H, "long"], ["비품 주문", 0, null, M, "short"]], expect: ["비품 주문", "연간 계획"] },
  { id: "S12", what: "조건이 완전히 같은 3개", now: "10:00", avail: 60,
    rows: [["영상 편집 1", null, null, M, "medium"], ["영상 편집 2", null, null, M, "medium"], ["영상 편집 3", null, null, M, "medium"]],
    expect: ["영상 편집 1", "영상 편집 2", "영상 편집 3"] },
];

export function toTasks(rows: Row[]): Task[] {
  return rows.map(([title, days, dueTime, importance, effort], i) => ({
    id: title, projectId: null, title, plannedDate: TODAY,
    dueDate: days === null ? null : new Date(Date.UTC(2026, 11, 29 + days)).toISOString().slice(0, 10),
    dueTime, importance, effort, legacyMinutes: null, isCompleted: false, completedAt: null,
    createdAt: `2026-12-29T00:${String(i).padStart(2, "0")}:00Z`, updatedAt: "",
  }));
}
export const runScenario = (s: Scenario, avail = s.avail) =>
  basicRecommend({ tasks: toTasks(s.rows), projects: [], availableMinutes: avail, today: TODAY, nowTime: s.now });

describe("시나리오별 기대 순위", () => {
  it.each(SCENARIOS)("$id $what", (s) => {
    expect(runScenario(s).taskRankings.map((r) => r.taskId)).toEqual(s.expect);
  });
});

const scenario = (id: string) => SCENARIOS.find((s) => s.id === id)!;

describe("종합 안내의 타당성", () => {
  it("내일 마감 작업을 다른 날로 옮기라고 하지 않는다", () => {
    const r = runScenario({ id: "g1", what: "", now: "10:00", avail: 60, rows: [["오늘 일", 0, null, H, "medium"], ["내일 일", 1, null, M, "medium"]], expect: [] });
    const guide = r.warnings.join(" ");
    expect(guide).toContain("내일 마감 1개");
    expect(guide).not.toContain("다른 날로");
  });
  it("지난 작업을 '오늘까지'로 부르지 않고, 급한 작업 안내를 되풀이하지 않는다", () => {
    const guide = runScenario(scenario("S3")).warnings.join(" ");
    expect(guide).not.toContain("범위를 줄이"); // 조정 안내는 카드에서 한 번만
    expect(guide).not.toContain("나눠서 진행");
    expect(guide).not.toContain("오늘까지인");
  });
  it("오늘 마감이 지난 시각 이후로 넘어간 저장 결과는 '먼저 처리' 안내를 걷어낸다", () => {
    const s = scenario("S2");
    const tasks = toTasks(s.rows);
    const rec = { ...createStoredRecommendation(runScenario(s), "basic", { tasks, availableMinutes: s.avail, date: TODAY }), generatedAt: new Date(`${TODAY}T14:00:00`).toISOString() };
    expect(expiredSince(rec, tasks, new Date(`${TODAY}T14:20:00`)).size).toBe(0);
    const late = expiredSince(rec, tasks, new Date(`${TODAY}T14:31:00`));
    expect([...late]).toEqual(["택배 접수"]);
    expect(currentNotes(rec.warnings, rec.taskRankings, tasks, late)).toEqual([EXPIRED_NOTE]);
  });
  it("완료한 작업을 가리키는 안내는 보여주지 않는다", () => {
    const s = scenario("S2");
    const tasks = toTasks(s.rows).map((t) => (t.id === "택배 접수" ? { ...t, isCompleted: true } : t));
    const r = runScenario(s);
    expect(currentNotes(r.warnings, r.taskRankings, tasks, new Set()).join()).not.toContain("1순위");
  });
});

describe("무작위 조합의 불변 조건(고정 시드 3000회)", () => {
  let seed = 20261229;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  it("모든 작업이 한 번씩, 선행이 앞, 30분짜리 최우선 마감은 놓치지 않고, 안내가 오늘·내일 작업을 옮기라고 하지 않는다", () => {
    for (let k = 0; k < 3000; k++) {
      const rows: Row[] = Array.from({ length: 2 + Math.floor(rnd() * 7) }, (_, i) => {
        const days = pick([null, -1, 0, 0, 0, 1, 3, 10]);
        return [i === 0 ? "C사 자료 정리" : i === 1 ? "C사 서류 제출" : `일 ${i}`, days, days === 0 || days === 1 ? pick([null, "00:30", "11:00", "14:00", "18:00"]) : null, pick<Importance>([H, M, L]), pick<Effort | null>(["short", "medium", "long", null])];
      });
      const now = pick(["09:00", "13:00", "17:30", "23:00"]);
      const r = runScenario({ id: "r", what: "", now, avail: pick([60, 120, 240, 360]), rows, expect: [] });
      const ids = r.taskRankings.map((x) => x.taskId);
      expect(new Set(ids).size).toBe(rows.length);
      if (r.taskRankings.some((x) => x.reason.includes("앞서 준비"))) expect(ids.indexOf("C사 자료 정리")).toBeLessThan(ids.indexOf("C사 서류 제출"));
      for (const x of r.taskRankings) {
        expect(x.reason.length).toBeLessThanOrEqual(100);
        // 순위와 말이 어긋나지 않는다: 1순위는 '다른 일 뒤'를, 2순위 아래는 '다른 일보다 먼저'를 말하지 않는다
        if (x.rank === 1) expect(x.reason).not.toMatch(/급한 일|급한 마감을 챙긴|다른 일을 (마친|먼저)|다른 일 사이|앞의 일/);
        else expect(x.reason).not.toContain("다른 일보다 먼저");
      }
      if (!rows.some(([, d]) => d === null || d > 1)) expect(r.warnings.join()).not.toContain("다른 날로");
    }
  });
});

it("함께 알려 준 짧은 작업을 완료하면 그 문장만 빠진다", () => {
  const rows: Row[] = [["긴 일", 0, "18:00", H, "long"], ["짧은 일", 0, null, M, "short"]];
  const r = runScenario({ id: "q", what: "", now: "10:00", avail: 30, rows, expect: [] });
  const tasks = toTasks(rows).map((t) => ({ ...t, isCompleted: t.id === "짧은 일" }));
  const notes = currentNotes(r.warnings, r.taskRankings, tasks, new Set()).join(" ");
  expect(r.warnings.join(" ")).toContain("2순위를 살펴보세요");
  expect(notes).not.toContain("2순위");
  expect(notes).toContain("1순위는 30분에 다 끝내기 어려울 수 있어");
});

describe("가용시간별 안내: 순위는 같고, 그 시간에 할 것만 달라진다", () => {
  const rows: Row[] = [["제안서 마감 작성", 0, "18:00", H, "long"], ["고객 회신", 0, null, M, "short"], ["팀 회의 자료", 1, null, H, "medium"], ["영수증 정리", null, null, L, "short"]];
  const at = (avail: number) => runScenario({ id: "a", what: "", now: "10:00", avail, rows, expect: [] });
  it.each([
    [30, "짧은 일이 필요하면 3순위를 살펴보세요. 1시간 이내 작업이라 다 못 끝낼 수 있어요."], // 최대 1시간이라 완료를 장담하지 않는다
    [60, "끝낼 수 있는 일이 필요하면 3순위를 살펴보세요."],
    [180, "오늘은 1·3순위를 목표로 해 보세요."],
    [270, "오늘은 1~3순위를 목표로 해 보세요."],
  ])("%i분", (avail, line) => {
    const r = at(avail);
    expect(r.taskRankings.map((x) => x.taskId)).toEqual(["제안서 마감 작성", "팀 회의 자료", "고객 회신", "영수증 정리"]);
    expect(r.warnings).toContain(line);
    expect(r.warnings.join()).not.toContain("‘"); // 안내는 제목을 되풀이하지 않는다
  });
});

it("모두 들어가는 시간(5시간)이면 부족 안내를 하지 않는다", () => {
  const r = runScenario({ id: "a5", what: "", now: "10:00", avail: 300, rows: [["긴 일", 0, "18:00", H, "long"], ["짧은 일", 0, null, M, "short"]], expect: [] });
  expect(r.warnings.join()).not.toContain("가용시간");
});

describe("제목 기반 선후 관계", () => {
  const linked = (prep: string, final: string) => inferDependencies(toTasks([[prep, null, null, L, "long"], [final, 0, "18:00", H, "short"]])).length > 0;
  it.each([
    ["영어 단어 암기", "영어 시험 접수"],
    ["UI 트렌드 읽기", "UI 컨퍼런스 신청"],
    ["회사 비품 점검", "회사 보험 신청"],
    ["운동 영상 보기", "운동 대회 신청"],
    ["A사 미팅 참석", "A사 견적서 발송"],
  ])("대상 단어만 같으면 잇지 않는다: %s → %s", (prep, final) => expect(linked(prep, final)).toBe(false));
  it.each([
    ["A사 포트폴리오 정리", "A사 지원"],
    ["B사 이력서 수정", "B사 서류 제출"],
    ["정부지원금 서류 준비", "정부지원금 신청"],
  ])("제출할 것을 만드는 일은 잇는다: %s → %s", (prep, final) => expect(linked(prep, final)).toBe(true));
});

describe("자정 이후의 저장 결과", () => {
  it("시각 없는 오늘 마감도 날짜가 바뀌면 지난 것으로 알린다", () => {
    const tasks = toTasks([["오늘 일", 0, null, H, "short"], ["내일 일", 1, null, M, "short"]]);
    const rec = { generatedAt: new Date(`${TODAY}T23:00:00`).toISOString() } as Parameters<typeof expiredSince>[0];
    expect(expiredSince(rec, tasks, new Date(`${TODAY}T23:58:00`)).size).toBe(0);
    expect([...expiredSince(rec, tasks, new Date("2026-12-30T00:05:00"))]).toEqual(["오늘 일"]);
  });
});

describe("마감 순서와 순위가 엇갈릴 때의 근거", () => {
  const rows: Row[] = [["제안서 마감 작성", 0, "18:00", H, "long"], ["고객 회신", 0, null, M, "short"], ["팀 회의 자료", 1, null, H, "medium"]];
  const run = (avail: number) => runScenario({ id: "why", what: "", now: "10:00", avail, rows, expect: [] });
  const reason = (id: string) => run(300).taskRankings.find((x) => x.taskId === id)!.reason;
  it("내일 마감이 위에 놓인 까닭을 두 카드 모두 중요도로 말한다", () => {
    expect(reason("팀 회의 자료")).toContain("중요도가 높아");
    expect(reason("고객 회신")).toContain("중요도가 보통이라");
  });
  it("순위를 건너뛰어 권하면 까닭을 말하고, 그대로 권하면 말하지 않는다", () => {
    expect(run(180).warnings).toContain("오늘 시간에는 2순위까지 넣기 어려워, 마감이 먼저인 일을 골랐어요.");
    expect(run(270).warnings.join()).not.toContain("넣기 어려워");
  });
  it("시간 부족 조정 안내는 한 카드에만 붙는다", () => {
    const r = runScenario({ id: "once", what: "", now: "10:00", avail: 60, rows: [1, 2, 3, 4].map((i): Row => [`일 ${i}`, 0, null, H, "medium"]), expect: [] });
    expect(r.taskRankings.filter((x) => /범위를 줄일|꼭 필요한 부분/.test(x.reason))).toHaveLength(1);
  });
});

describe("마감 초과 위험(점수는 그대로, 순서 보정)", () => {
  const tomorrow = (n: number): Row[] => Array.from({ length: n }, (_, i): Row => [`내일 중요 ${i + 1}`, 1, null, H, "long"]);
  const run = (rows: Row[], now = "10:00") => runScenario({ id: "risk", what: "", now, avail: 360, rows, expect: [] });
  const at = (rows: Row[], id: string) => run(rows).taskRankings.find((x) => x.taskId === id)!.rank;
  it("순서대로 해도 지킬 수 있으면 오늘 마감이라는 이유만으로 올리지 않는다", () => {
    expect(at([...tomorrow(3), ["고객 회신", 0, "18:00", M, "short"]], "고객 회신")).toBe(4); // 누적 480분 = 남은 480분
    expect(at([...tomorrow(5), ["고객 회신", 0, null, M, "short"]], "고객 회신")).toBe(6);
  });
  it("시각 없는 오늘 마감도 놓치게 되면 필요한 만큼만 앞당긴다", () => {
    expect(at([...tomorrow(6), ["고객 회신", 0, null, M, "short"]], "고객 회신")).toBe(6); // 7위 → 한 칸만
  });
  it("중요도 근거 문장은 카드마다 반복하지 않는다", () => {
    const reasons = run([...tomorrow(4), ["고객 회신", 0, null, M, "short"]]).taskRankings.map((x) => x.reason);
    expect(reasons.filter((r) => r.includes("오늘 마감 일보다 앞에"))).toHaveLength(1);
  });
  it("규모 구간의 윗값이 남은 시간을 넘으면 알리고, 넉넉하면 말하지 않는다", () => {
    const first = (rows: Row[]) => run(rows, "13:00").taskRankings[0].reason;
    expect(first([["보고서", 0, "14:30", H, "medium"]])).toContain("길어지면 넘길 수 있으니");
    expect(first([["보고서", 0, "15:10", H, "long"]])).toContain("길어지면 넘길 수 있으니");
    expect(first([["보고서", 0, "15:30", H, "medium"]])).not.toContain("길어지면");
  });
  it("'챙기라'고 알린 작업은 권장 목표에도 들어간다(무작위 3000회)", () => {
    let seed = 11;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
    for (let k = 0; k < 3000; k++) {
      const rows: Row[] = Array.from({ length: 3 + Math.floor(rnd() * 6) }, (_, i): Row => {
        const d = pick([null, -1, 0, 0, 1]);
        return [`일 ${i}`, d, d === 0 ? pick([null, "12:00", "18:00"]) : null, pick<Importance>([H, M, L]), pick<Effort | null>(["short", "medium", "long", null])];
      });
      const r = runScenario({ id: "u", what: "", now: pick(["10:00", "11:30", "17:00"]), avail: pick([180, 300]), rows, expect: [] });
      const urgent = r.warnings.join(" ").match(/(\d)순위는 [^.]*마감이라/);
      const target = r.warnings.find((w) => w.includes("목표로"));
      if (!urgent || !target) continue;
      const range = target.match(/(\d)~(\d)순위/);
      const named = range ? Array.from({ length: +range[2] - +range[1] + 1 }, (_, i) => +range[1] + i) : target.match(/\d/g)!.map(Number);
      expect(named).toContain(+urgent[1]);
    }
  });
});
