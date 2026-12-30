import { describe, expect, it } from "vitest";
import { type ActiveChoice, resolveActive } from "../lib/recommend/activeItem";

const ALL = ["1", "2", "3", "4", "5"];

/** 화면의 상태 흐름을 그대로 흉내 낸다: 고르기·완료가 일어날 때마다 다시 계산해 저장한다 */
function screen() {
  const done = new Set<string>();
  let choice: ActiveChoice;
  const view = () => {
    const r = resolveActive(choice, ALL.filter((id) => !done.has(id)));
    choice = r.choice;
    return r.activeId;
  };
  return {
    view,
    pick: (id: string) => ((choice = view() === id ? null : id), view()),
    toggle: (id: string) => (done.has(id) ? done.delete(id) : done.add(id), view()),
  };
}

describe("추천 결과 활성화 항목", () => {
  it("처음에는 최상위 미완료 항목", () => {
    expect(screen().view()).toBe("1");
    expect(resolveActive(undefined, ["3", "4"]).activeId).toBe("3");
    expect(resolveActive(undefined, []).activeId).toBeNull();
  });
  it("순위와 관계없이 고른 항목이 활성화되고, 다시 누르면 접힌 채 유지된다", () => {
    const s = screen();
    s.view();
    for (const id of ["3", "5", "2", "1"]) expect(s.pick(id)).toBe(id);
    expect(s.pick("1")).toBeNull();
    expect(s.view()).toBeNull();
    expect(s.toggle("2")).toBeNull();
  });
  it("완료: 활성 항목이면 남은 최상위로, 다른 항목이면 유지", () => {
    const s = screen();
    s.view();
    s.pick("4");
    expect(s.toggle("2")).toBe("4");
    expect(s.toggle("4")).toBe("1");
    expect(s.toggle("1")).toBe("3");
    expect(s.toggle("1")).toBe("3"); // 완료 취소해도 현재 활성 항목이 유효하면 그대로
  });
  it("전체 완료면 없음, 이후 완료를 취소한 항목이 활성화된다(접어 둔 상태였어도)", () => {
    const s = screen();
    s.view();
    s.pick("1");
    for (const id of ALL) s.toggle(id);
    expect(s.view()).toBeNull();
    expect(s.toggle("4")).toBe("4");
  });
});
