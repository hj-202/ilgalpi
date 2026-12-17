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
  it("날짜만 있는 할 일·기한 없는 할 일·완료한 할 일은 제외한다", () => {
    expect(countDueSoon([t({ dueDate: "2026-12-18" }), t({}), due("14:30", { isCompleted: true })], at("14:00"))).toBe(0);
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
