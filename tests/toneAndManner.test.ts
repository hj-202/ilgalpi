import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLOVER_STAGES } from "../components/cloverAssets";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const css = read("app/globals.css");

describe("톤앤매너 12/20 · 디자인 토큰", () => {
  it("Emerald 50~900이 Figma 값 그대로 추가돼 있다", () => {
    const expected = { 50: "#f0f9f5", 100: "#e0f6ed", 200: "#b5ebd6", 300: "#6bd9b5", 400: "#3dcaa0", 500: "#10b981", 600: "#0d9470", 700: "#087a50", 800: "#065f46", 900: "#064534" };
    for (const [k, v] of Object.entries(expected)) expect(css).toContain(`--color-emerald-${k}: ${v};`);
  });

  it("기존 Teal·Green·Gray·Yellow·Red·Orange 프리미티브는 삭제·수정되지 않았다", () => {
    expect(css).toContain("--color-teal-500: #1aa3c1;");
    expect(css).toContain("--color-green-500: #22854d;");
    expect(css).toContain("--color-gray-900: #191d22;");
    expect(css).toContain("--color-yellow-50: #fffbea;");
    expect(css).toContain("--color-red-600: #c92f35;");
    expect(css).toContain("--color-orange-500: #f97316;");
  });

  it("브랜드 시맨틱 토큰은 Emerald, 버튼은 Gray 900 무채색을 참조한다", () => {
    expect(css).toContain("--color-primary: var(--color-emerald-500);");
    expect(css).toContain("--color-progress-from: var(--color-emerald-400);");
    expect(css).toContain("--color-progress-to: var(--color-emerald-500);");
    expect(css).toContain("--color-bar: var(--color-emerald-200);");
    expect(css).toContain("--color-btn-primary: var(--color-gray-900);");
    expect(css).toContain("--color-btn-primary-hover: var(--color-gray-700);");
    expect(css).toContain("--color-btn-primary-disabled: var(--color-gray-300);");
    expect(css).toContain("--color-progress-card: var(--color-emerald-50);");
    expect(css).toContain("--color-progress-card-done: var(--color-yellow-50);");
  });

  it("시맨틱 상태 컬러(오류·마감 임박)는 브랜드와 분리된 채 유지된다", () => {
    expect(css).toContain("--color-danger: var(--color-red-600);");
    expect(css).toContain("--color-highlight: var(--color-yellow-100);");
  });
});

describe("클로버 에셋", () => {
  it("5단계가 있고 100%에만 파티클 3개가 개별 요소로 분리돼 있다", () => {
    expect(CLOVER_STAGES).toHaveLength(5);
    expect(CLOVER_STAGES.map((s) => s.particles.length)).toEqual([0, 0, 0, 0, 3]);
    for (const s of CLOVER_STAGES) expect(s.viewBox).toBe("0 0 52 52");
  });

  it("원본 Emerald 컬러를 쓰고 이전 Teal(#1AA3C1 계열)이 섞여 있지 않다", () => {
    const all = CLOVER_STAGES.map((s) => s.body + s.particles.join("")).join("");
    expect(all).not.toMatch(/#1AA3C1|#72CDDF|#117E99/i);
    expect(CLOVER_STAGES[4].body).toContain("#10B981");
    expect(CLOVER_STAGES[4].particles.join("")).toContain("#FBBF24");
  });
});

describe("신규 아이콘·표정 에셋", () => {
  it("원본 SVG가 프로젝트에 있고 Figma 캔버스 배경이 섞여 있지 않다", () => {
    const files = [0, 1, 2, 3, 4].flatMap((n) => [`public/icons/clover/clover_${n}.svg`, `public/icons/emoji/emoji_0${n}.svg`]).concat(["public/icons/icon_empty_task.svg", "public/icons/icon_empty_history.svg", "public/icons/icon_ai_sparkle.svg", "public/icons/icon_confetti.svg"]);
    for (const f of files) {
      expect(existsSync(new URL(`../${f}`, import.meta.url)), f).toBe(true);
      const svg = read(f);
      expect(svg, f).not.toMatch(/#E5E5E5|#333333|width="2424"/);
    }
  });

  it("표정 이모티콘 컬러: 0% Gray300 · 1 Emerald200 · 2 Emerald300 · 3 Emerald400 + 볼터치 Red400 · 100% Yellow500", () => {
    const first = (n: number) => read(`public/icons/emoji/emoji_0${n}.svg`).match(/fill="(#[0-9A-F]{6})"/i)![1].toUpperCase();
    expect([0, 1, 2, 3, 4].map(first)).toEqual(["#D2D6DB", "#B5EBD6", "#6BD9B5", "#3DCAA0", "#F5D75E"]);
    expect(read("public/icons/emoji/emoji_03.svg")).toContain("#E96C6C");
  });
});

describe("버튼 스타일", () => {
  const btn = read("components/Button.tsx");
  it("Primary는 Gray 900 Solid(Hover·Pressed Gray 700, Disabled Gray 300), Secondary는 Outline", () => {
    expect(btn).toContain('primary: "bg-btn-primary text-white hover:bg-btn-primary-hover active:bg-btn-primary-hover disabled:bg-btn-primary-disabled');
    expect(btn).toContain("hover:bg-btn-secondary-hover active:bg-btn-secondary-hover");
    expect(btn).toContain("disabled:text-btn-secondary-disabled-ink");
  });
  it("크기·패딩·라운드 정의는 그대로다", () => {
    expect(btn).toContain("h-8 gap-1 rounded-lg px-3");
    expect(btn).toContain("h-[52px] gap-1.5 rounded-xl px-8");
  });
});
