import { describe, expect, it } from "vitest";
import { clipTitle, planPushes, type PushTask } from "@/lib/push/plan";
import { localParts, zonedToUtc } from "@/lib/push/zone";

const KST = "Asia/Seoul";
const at = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+09:00`);
let n = 0;
function task(p: Partial<PushTask> & { set?: string }): PushTask {
  n += 1;
  return {
    id: `t${n}`,
    title: `할 일 ${n}`,
    plannedDate: "2026-12-20",
    dueDate: null,
    dueTime: null,
    isCompleted: false,
    dueSetAt: p.set ?? "2026-12-19T00:00:00+09:00",
    createdAt: "2026-12-19T00:00:00+09:00",
    ...p,
  };
}
const plan = (tasks: PushTask[], ymd: string, hm: string, tz = KST) => planPushes({ tasks, now: at(ymd, hm), tz });

describe("시간대 계산", () => {
  it("로컬 날짜·분과 절대 시각이 서로 맞는다", () => {
    expect(localParts(at("2026-12-20", "23:30"), KST)).toEqual({ date: "2026-12-20", minutes: 23 * 60 + 30 });
    expect(zonedToUtc("2026-12-20", "09:00", KST).toISOString()).toBe("2026-12-20T00:00:00.000Z");
    expect(zonedToUtc("2026-12-20", "09:00", "America/New_York").toISOString()).toBe("2026-12-20T14:00:00.000Z");
    // 날짜 경계: 서울 00:30은 UTC로는 전날
    expect(localParts(new Date("2026-12-19T15:30:00Z"), KST).date).toBe("2026-12-20");
  });
});

describe("A. 마감 시간 지정형", () => {
  const t = task({ title: "제안서 제출", dueDate: "2026-12-20", dueTime: "15:00" });
  it("마감 60분 전부터 마감 전까지 한 번, 이전·이후에는 없다", () => {
    expect(plan([t], "2026-12-20", "13:59")).toEqual([]);
    const r = plan([t], "2026-12-20", "14:00");
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ kind: "due1h", title: "할 일의 마감 시간이 다가와요", body: "‘제안서 제출’ 마감까지 1시간 남았어요." });
    expect(r[0].dedupeKey).toBe(`due1h:${t.id}:2026-12-20T15:00`);
    expect(plan([t], "2026-12-20", "14:59")).toHaveLength(1);
    expect(plan([t], "2026-12-20", "15:00")).toEqual([]); // 이미 마감
  });
  it("발송이 늦어지면 실제 남은 시간을 문구에 쓴다", () => {
    expect(plan([t], "2026-12-20", "14:20")[0].body).toBe("‘제안서 제출’ 마감까지 40분 남았어요.");
    expect(plan([t], "2026-12-20", "14:58")[0].body).toBe("‘제안서 제출’ 마감까지 2분 남았어요.");
  });
  it("완료한 할 일은 제외하고, 이동 주소는 할 일이 등록된 날짜 홈이다", () => {
    expect(plan([{ ...t, isCompleted: true }], "2026-12-20", "14:10")).toEqual([]);
    expect(plan([t], "2026-12-20", "14:10")[0].url).toBe(`/?d=2026-12-20&t=${t.id}&n=due1h`);
  });
  it("마감 1시간 이내에 새로 등록하거나 마감을 바꾼 건 건너뛴다", () => {
    expect(plan([{ ...t, dueSetAt: "2026-12-20T14:10:00+09:00" }], "2026-12-20", "14:11")).toEqual([]);
    // 정확히 60분 전에 정한 건 보낸다
    expect(plan([{ ...t, dueSetAt: "2026-12-20T14:00:00+09:00" }], "2026-12-20", "14:01")).toHaveLength(1);
  });
  it("제목 등 마감과 무관한 수정은 영향이 없다(dueSetAt만 본다)", () => {
    const edited = { ...t, title: "제안서 최종 제출" };
    expect(plan([edited], "2026-12-20", "14:30")[0].body).toContain("제안서 최종 제출");
  });
  it("마감 변경 시 이전 마감 기준 키와 달라 새 회차로 취급된다", () => {
    const moved = { ...t, dueTime: "18:00", dueSetAt: "2026-12-20T09:00:00+09:00" };
    expect(plan([moved], "2026-12-20", "17:10")[0].dedupeKey).toBe(`due1h:${t.id}:2026-12-20T18:00`);
    expect(plan([moved], "2026-12-20", "14:10")).toEqual([]); // 옛 마감 시각에는 더 이상 대상이 아니다
  });
  it("할 일명은 20자를 넘으면 말줄임표", () => {
    expect(clipTitle("가".repeat(20))).toBe("가".repeat(20));
    expect(clipTitle("가".repeat(21))).toBe(`${"가".repeat(20)}…`);
    const long = task({ title: "가".repeat(30), dueDate: "2026-12-20", dueTime: "15:00" });
    expect(plan([long], "2026-12-20", "14:00")[0].body).toBe(`‘${"가".repeat(20)}…’ 마감까지 1시간 남았어요.`);
  });
  it("사용자 시간대 기준으로 계산한다", () => {
    // 뉴욕 15:00 마감은 서울에서는 다음 날 05:00 — 서울 기준이면 대상이 아니다
    expect(plan([t], "2026-12-20", "14:30", "America/New_York")).toEqual([]);
    const ny = planPushes({ tasks: [t], now: new Date("2026-12-20T19:10:00Z"), tz: "America/New_York" });
    expect(ny).toHaveLength(1);
  });
});

describe("B. 날짜만 지정한 할 일", () => {
  const d1 = task({ dueDate: "2026-12-20" });
  const d2 = task({ dueDate: "2026-12-20" });
  it("18시에 한 건으로 묶어 보내고 18시 전·21시 이후에는 없다", () => {
    expect(plan([d1, d2], "2026-12-20", "17:59")).toEqual([]);
    const r = plan([d1, d2], "2026-12-20", "18:00");
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ kind: "date18", title: "오늘까지 완료해야 할 일이 있어요", body: "오늘 마감 예정인 할 일이 2개 남았어요.", dedupeKey: "date18:2026-12-20" });
    expect(plan([d1, d2], "2026-12-20", "20:59")).toHaveLength(1);
    expect(plan([d1, d2], "2026-12-20", "21:00")).toEqual([]);
  });
  it("개수는 실제 미완료만 센다", () => {
    expect(plan([d1, { ...d2, isCompleted: true }], "2026-12-20", "18:00")[0].body).toBe("오늘 마감 예정인 할 일이 1개 남았어요.");
    expect(plan([{ ...d1, isCompleted: true }, { ...d2, isCompleted: true }], "2026-12-20", "18:00")).toEqual([]);
  });
  it("다른 날짜 마감은 대상이 아니다", () => {
    expect(plan([task({ dueDate: "2026-12-21" }), task({ dueDate: "2026-12-19" })], "2026-12-20", "18:00")).toEqual([]);
  });
  it("18시 이후에 정한 마감은 18시 알림을 일으키지 않고 23시에 보낸다", () => {
    const late = task({ dueDate: "2026-12-20", set: "2026-12-20T18:30:00+09:00" });
    expect(plan([late], "2026-12-20", "18:31")).toEqual([]);
    const r = plan([late], "2026-12-20", "23:00");
    expect(r[0]).toMatchObject({ kind: "date23", title: "할 일의 마감이 얼마 남지 않았어요", body: "오늘 마감까지 1시간 남은 할 일이 1개 있어요." });
  });
  it("23시 이후에 등록한 건은 당일 알림을 생략한다", () => {
    const veryLate = task({ dueDate: "2026-12-20", set: "2026-12-20T23:05:00+09:00" });
    expect(plan([veryLate], "2026-12-20", "23:06")).toEqual([]);
  });
  it("23시 알림은 23:30 이후에는 보내지 않고, 10분 넘게 늦으면 '1시간 남은' 문구를 쓰지 않는다", () => {
    expect(plan([d1], "2026-12-20", "23:09")[0].body).toContain("1시간 남은");
    expect(plan([d1], "2026-12-20", "23:15")[0].body).toBe("오늘 마감이 얼마 남지 않은 할 일이 1개 있어요.");
    expect(plan([d1], "2026-12-20", "23:30")).toEqual([]);
  });
});

describe("C. 완료 기한 없는 할 일", () => {
  const c = task({ plannedDate: "2026-12-20" });
  it("오늘 등록한 미완료가 있으면 23시에 리마인드, 이전 날짜분은 제외", () => {
    const old = task({ plannedDate: "2026-12-19" });
    const r = plan([c, old], "2026-12-20", "23:00");
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ kind: "nodue23", title: "오늘의 할 일을 확인해 보세요", body: "아직 완료하지 않은 할 일이 1개 있어요.", dedupeKey: "evening23:2026-12-20" });
    expect(plan([old], "2026-12-20", "23:00")).toEqual([]);
  });
  it("23시 전에는 보내지 않고 모두 완료했다면 보내지 않는다", () => {
    expect(plan([c], "2026-12-20", "22:59")).toEqual([]);
    expect(plan([{ ...c, isCompleted: true }], "2026-12-20", "23:00")).toEqual([]);
  });
});

describe("23시 통합 알림과 중복 방지", () => {
  it("날짜 지정형과 기한 없음이 함께 남으면 한 건으로 통합한다", () => {
    const b = [task({ dueDate: "2026-12-20" }), task({ dueDate: "2026-12-20" })];
    const c = [task({ plannedDate: "2026-12-20" }), task({ plannedDate: "2026-12-20" }), task({ plannedDate: "2026-12-20" })];
    const r = plan([...b, ...c], "2026-12-20", "23:02");
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ kind: "merged23", title: "오늘의 할 일을 확인해 보세요", body: "오늘 마감 예정인 할 일 2개와 기한 없는 할 일 3개가 남았어요." });
  });
  it("23시 알림은 종류와 상관없이 하루 한 키를 쓴다(18시 키와는 별개)", () => {
    const b = task({ dueDate: "2026-12-20" });
    const k23 = plan([b], "2026-12-20", "23:01")[0].dedupeKey;
    const k18 = plan([b], "2026-12-20", "18:01")[0].dedupeKey;
    expect(k23).toBe("evening23:2026-12-20");
    expect(k18).toBe("date18:2026-12-20");
    const withC = plan([b, task({ plannedDate: "2026-12-20" })], "2026-12-20", "23:01")[0].dedupeKey;
    expect(withC).toBe(k23);
  });
  it("A형과 B·C형은 서로 독립이라 같은 시각에 함께 계획될 수 있다", () => {
    const a = task({ dueDate: "2026-12-20", dueTime: "23:30", set: "2026-12-20T10:00:00+09:00" });
    const c = task({ plannedDate: "2026-12-20" });
    const kinds = plan([a, c], "2026-12-20", "23:00").map((p) => p.kind).sort();
    expect(kinds).toEqual(["due1h", "nodue23"]);
  });
  it("할 일이 없거나 전부 완료면 아무것도 계획하지 않는다", () => {
    expect(plan([], "2026-12-20", "23:00")).toEqual([]);
  });
});
