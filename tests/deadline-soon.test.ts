import { describe, expect, it } from "vitest";
import { countDueSoon, deadlineSoonText } from "@/lib/deadlineSoon";
import type { Task } from "@/lib/types";

const t = (o: Partial<Task>): Task => ({ id: "x", projectId: null, title: "t", plannedDate: "2026-12-18", dueDate: null, dueTime: null, importance: "medium", effort: null, legacyMinutes: null, isCompleted: false, completedAt: null, createdAt: "", updatedAt: "", ...o });
const at = (hm: string, d = "2026-12-18") => new Date(`${d}T${hm}:00`); // 로컬 시각

describe("마감 임박 개수(1시간 이내)", () => {
  const due = (time: string, o: Partial<Task> = {}) => t({ dueDate: "2026-12-18", dueTime: time, ...o });
  it("60분 이하로 남은 미완료 할 일만 센다(60분 포함, 마감 시각 정각 포함)", () => {
    expect(countDueSoon([due("15:00")], at("14:00"))).toBe(1); // 정확히 60분
    expect(countDueSoon([due("15:01")], at("14:00"))).toBe(0); // 61분
    expect(countDueSoon([due("14:00")], at("14:00"))).toBe(1); // 마감 정각
    expect(countDueSoon([due("14:30"), due("14:59"), due("16:00")], at("14:00"))).toBe(2);
  });
  it("마감 시간이 지난 할 일은 제외한다", () => {
    expect(countDueSoon([due("13:59")], at("14:00"))).toBe(0);
  });
  it("기한 없는 할 일·완료한 할 일은 제외한다", () => {
    expect(countDueSoon([t({}), due("14:30", { isCompleted: true }), t({ dueDate: "2026-12-18", isCompleted: true })], at("18:30"))).toBe(0);
  });
  it("날짜만 지정된 할 일은 마감 당일 오후 6시부터 센다(그 전·다른 날은 제외)", () => {
    const dateOnly = t({ dueDate: "2026-12-18" });
    expect(countDueSoon([dateOnly], at("17:59"))).toBe(0);
    expect(countDueSoon([dateOnly], at("18:00"))).toBe(1);
    expect(countDueSoon([dateOnly], at("23:59"))).toBe(1);
    expect(countDueSoon([dateOnly], at("00:00", "2026-12-19"))).toBe(0); // 마감일이 지남
    expect(countDueSoon([t({ dueDate: "2026-12-19" })], at("18:30"))).toBe(0); // 내일 마감은 아직
    expect(countDueSoon([t({ dueDate: "2026-12-17" })], at("18:30"))).toBe(0); // 어제 마감(경과)
  });
  it("시간 지정 + 날짜만 지정이 함께 해당하면 합산한다", () => {
    const tasks = [t({ dueDate: "2026-12-18" }), t({ dueDate: "2026-12-18", id: "b" }), due("19:00"), due("21:00")];
    expect(countDueSoon(tasks, at("18:30"))).toBe(3); // 날짜만 2 + 19:00(30분 남음)
    expect(countDueSoon(tasks, at("17:30"))).toBe(0); // 날짜만은 아직 18시 전, 19:00은 90분 남음
    expect(countDueSoon([...tasks, due("18:20")], at("17:30"))).toBe(1); // 시간 지정만 먼저 해당
  });
  it("자정을 넘는 마감도 센다(23:30 → 다음날 00:10), 다음날 낮 마감은 제외", () => {
    expect(countDueSoon([t({ dueDate: "2026-12-19", dueTime: "00:10" })], at("23:30"))).toBe(1);
    expect(countDueSoon([t({ dueDate: "2026-12-19", dueTime: "09:00" })], at("23:30"))).toBe(0);
  });
  it("등록한 날짜(plannedDate)와 상관없이 마감 기준으로 센다", () => {
    expect(countDueSoon([due("14:30", { plannedDate: "2026-12-25" })], at("14:00"))).toBe(1);
  });
  it("문구: 개수를 넣어 한 줄로", () => {
    expect(deadlineSoonText(1)).toBe("마감이 임박한 할 일이 1개 있어요.");
    expect(deadlineSoonText(3)).toBe("마감이 임박한 할 일이 3개 있어요.");
  });
});
