import { describe, expect, it } from "vitest";
import { availableFor, staleBaselineFor } from "../lib/availability";
import { isKeyboardNavigation } from "../lib/inputModality";
import { createEmptyState } from "../lib/storage";

describe("이날 작업 가능한 시간", () => {
  it("설정한 적 없는 날짜는 미선택이고, 저장한 날짜는 그 값을 유지한다", () => {
    const app = { ...createEmptyState(), dailyAvailableMinutes: { "2026-12-05": 270 } };
    expect(availableFor(app, "2026-12-06")).toBeNull();
    expect(availableFor(app, "2026-12-05")).toBe(270);
  });

  it("기존 기본값으로 만든 추천의 변경 판정은 이전 기준을 유지한다", () => {
    expect(staleBaselineFor(createEmptyState(), "2026-12-06")).toBe(120);
  });
});

describe("포커스 링 입력 방식", () => {
  it("Tab은 어디서나, 방향키·Enter·Space는 입력 중이 아닐 때만 키보드 탐색", () => {
    expect(isKeyboardNavigation("Tab", true)).toBe(true);
    expect(isKeyboardNavigation("ArrowLeft", false)).toBe(true);
    expect(isKeyboardNavigation("ArrowLeft", true)).toBe(false);
    expect(isKeyboardNavigation(" ", true)).toBe(false);
    expect(isKeyboardNavigation("Enter", false)).toBe(true);
    expect(isKeyboardNavigation("Escape", false)).toBe(false);
  });
});
