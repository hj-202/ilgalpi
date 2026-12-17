import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DayMark } from "@/components/Calendar";

const html = (stat: { done: number; total: number } | undefined, showRate = true) => renderToStaticMarkup(createElement(DayMark, { stat, showRate }));
const rateText = (h: string) => (h.match(/data-rate[^>]*>(.*?)<\/span><\/span>/)?.[1] ?? "").replace(/<[^>]+>/g, "");

describe("캘린더 원형 그래프 중앙 완료율", () => {
  it("할 일 없음: 회색 원 그대로, 숫자 없음", () => {
    expect(html(undefined)).not.toContain("data-rate");
    expect(html({ done: 0, total: 0 })).not.toContain("data-rate");
    expect(html({ done: 0, total: 0 })).toContain('data-state="none"');
  });
  it("할 일은 있으나 완료 0개: 빈 원 중앙에 0", () => {
    const h = html({ done: 0, total: 3 });
    expect(h).toContain('data-state="untouched"');
    expect(rateText(h)).toBe("0%");
  });
  it("일부 완료: 기존 완료율(ratePct)과 같은 값 — 반올림해도 1~99%로 고정", () => {
    expect(rateText(html({ done: 1, total: 4 }))).toBe("25%");
    expect(rateText(html({ done: 2, total: 3 }))).toBe("67%");
    expect(rateText(html({ done: 199, total: 200 }))).toBe("99%"); // 99.5 → 99(100%는 전체 완료만)
    expect(rateText(html({ done: 1, total: 500 }))).toBe("1%"); // 0.2 → 1(0%는 완료 0개만)
  });
  it("전체 완료: 체크 배지만, 100% 텍스트 없음", () => {
    const h = html({ done: 3, total: 3 });
    expect(h).not.toContain("data-rate");
    expect(h).not.toContain("100");
  });
  it("숫자(12px)와 %(10px)가 한 묶음, 그래픽은 40px", () => {
    const h = html({ done: 1, total: 4 });
    expect(h).toContain("text-caption-sm");
    expect(h).toContain("text-caption-xs");
    expect(h).toContain('width="40" height="40"');
  });
  it("전체 완료 체크 배지도 40px", () => {
    expect(html({ done: 2, total: 2 })).toContain('width="40" height="40"');
  });
  it("showRate를 켜지 않으면(온보딩 미리보기 등) 숫자를 그리지 않는다", () => {
    expect(html({ done: 1, total: 2 }, false)).not.toContain("data-rate");
    expect(html({ done: 0, total: 2 }, false)).not.toContain("data-rate");
  });
  it("원형 그래프 진행률(stroke)과 표시 숫자가 같은 비율이다", () => {
    const h = html({ done: 1, total: 4 });
    expect(h).toContain("stroke-dasharray=\"25 100\"");
    expect(rateText(h)).toBe("25%");
  });
});
