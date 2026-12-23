import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLOVER_STAGES } from "../components/cloverAssets";
import { tooltipPath, TOOLTIP_H } from "../components/ChartTooltip";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const css = read("app/globals.css");

describe("톤앤매너 12/20 · 디자인 토큰", () => {
  it("Emerald 50~900이 Figma 값 그대로 추가돼 있다", () => {
    const expected = { 50: "#f0f9f5", 100: "#d9f2e8", 200: "#b5ebd6", 300: "#6bd9b5", 400: "#3dcaa0", 500: "#10b981", 600: "#0e9f75", 700: "#0a815e", 800: "#065f46", 900: "#064534" };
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

  it("표정 이모티콘 컬러: 0% Gray300 · 1 Emerald200 · 2 Emerald300 · 3 Emerald300 + 볼터치 Red400 · 100% Yellow500", () => {
    const first = (n: number) => read(`public/icons/emoji/emoji_0${n}.svg`).match(/fill="(#[0-9A-F]{6})"/i)![1].toUpperCase();
    expect([0, 1, 2, 3, 4].map(first)).toEqual(["#D2D6DB", "#B5EBD6", "#6BD9B5", "#6BD9B5", "#F5D75E"]);
    expect(read("public/icons/emoji/emoji_03.svg")).toContain("#E96C6C");
  });
});

describe("Tooltip · 선택 칩 컬러", () => {
  it("공통 Tooltip(Bubble)은 본체·꼬리 모두 Emerald 700 토큰, 글자 White", () => {
    expect(css).toContain("--color-tooltip: var(--color-emerald-700);");
    const b = read("components/Bubble.tsx");
    expect(b).toContain('const TOOLTIP_FILL = "bg-tooltip";');
    expect(b).not.toContain("gray-800");
    expect(b).toContain("text-white");
  });
  it("선택 칩 배경은 Emerald 50, 테두리·글자는 유지", () => {
    expect(css).toContain("--color-chip-selected: var(--color-emerald-50);");
    expect(css).toContain("--color-chip-selected-border: var(--color-emerald-500);");
    expect(css).toContain("--color-chip-selected-ink: var(--color-emerald-600);");
  });
});

describe("버튼 스타일", () => {
  const btn = read("components/Button.tsx");
  it("Primary: Gray 900 Solid, Hover·Pressed Gray 700, Disabled Gray 300, 글자 White", () => {
    expect(btn).toContain('primary: "bg-btn-primary text-white hover:bg-btn-primary-hover active:bg-btn-primary-hover disabled:bg-btn-primary-disabled disabled:text-white"');
    expect(css).toContain("--color-btn-primary-disabled: var(--color-gray-300);");
  });
  it("Secondary: Brand Outline(Emerald 600 → Hover·Pressed Emerald 100 Fill + Emerald 700)", () => {
    expect(css).toContain("--color-btn-secondary-border: var(--color-emerald-600);");
    expect(css).toContain("--color-btn-secondary-ink: var(--color-emerald-600);");
    expect(css).toContain("--color-btn-secondary-hover: var(--color-emerald-100);");
    expect(css).toContain("--color-btn-secondary-hover-border: var(--color-emerald-700);");
    expect(css).toContain("--color-btn-secondary-hover-ink: var(--color-emerald-700);");
    expect(btn).toContain("enabled:hover:bg-btn-secondary-hover");
    expect(btn).toContain("enabled:active:bg-btn-secondary-hover");
  });
  it("Tertiary: Neutral Outline(Gray 400 테두리·Gray 900 글자 → Hover·Pressed Gray 100 Fill + Gray 900 테두리)", () => {
    expect(css).toContain("--color-btn-tertiary-border: var(--color-gray-400);");
    expect(css).toContain("--color-btn-tertiary-ink: var(--color-gray-900);");
    expect(css).toContain("--color-btn-tertiary-hover: var(--color-gray-100);");
    expect(css).toContain("--color-btn-tertiary-hover-border: var(--color-gray-900);");
    expect(btn).toContain("enabled:hover:bg-btn-tertiary-hover");
    expect(btn).toContain("enabled:active:bg-btn-tertiary-hover");
  });
  it("Secondary·Tertiary Disabled는 공통: 배경 없음, Gray 200 테두리, Gray 400 글자", () => {
    expect(css).toContain("--color-btn-outline-disabled-border: var(--color-gray-200);");
    expect(css).toContain("--color-btn-outline-disabled-ink: var(--color-gray-400);");
    expect(btn).toContain("disabled:bg-transparent disabled:text-btn-outline-disabled-ink");
    expect(btn.match(/\$\{OUTLINE_DISABLED\}/g)).toHaveLength(2);
  });
  it("화면별 위계: 추천·시트 실행 버튼 Primary, 홈 + 추가하기 Secondary, 할 일 목록·추천 결과·초기화 Tertiary", () => {
    expect(read("components/DaySection.tsx")).toMatch(/variant="secondary"[^>]*iconLeft=\{<PlusIcon/);
    expect(read("components/RecommendSection.tsx")).toMatch(/variant="tertiary"[\s\S]*?secondary\.label/);
    expect(read("components/ConditionSheet.tsx")).toMatch(/variant="tertiary"[\s\S]*?iconLeft=\{<ResetIcon/);
    expect(read("components/Onboarding.tsx")).toMatch(/<Button size="large"/);
  });
  it("크기·패딩·라운드 정의는 그대로다", () => {
    expect(btn).toContain("h-8 gap-1 rounded-lg px-3");
    expect(btn).toContain("h-[52px] gap-1.5 rounded-xl px-8");
  });
});

describe("2차: 선택형 칩 · Text Button · 작업 가능 시간 값", () => {
  const ui = read("components/ui.tsx");
  const btn = read("components/Button.tsx");

  it("선택 칩은 Emerald 100 배경 / 400 테두리 / 700 글자를 토큰으로 참조하고, Primitive는 그대로다", () => {
    expect(css).toContain("--color-chip-selected: var(--color-emerald-50);");
    expect(css).toContain("--color-chip-selected-border: var(--color-emerald-500);");
    expect(css).toContain("--color-chip-selected-ink: var(--color-emerald-600);");
    expect(css).toContain("--color-emerald-100: #d9f2e8;");
    expect(css).toContain("--color-emerald-400: #3dcaa0;");
    expect(css).toContain("--color-emerald-700: #0a815e;");
    expect(ui).toContain('selected ? "border-chip-selected-border bg-chip-selected font-semibold text-chip-selected-ink" : "border-border bg-white text-secondary"');
    expect(ui).toContain("h-9 whitespace-nowrap rounded-full border px-4"); // 크기·패딩 유지
  });

  it("Text Button: Neutral(Gray 900 → Emerald 600)·Brand(Emerald 500 → 700), Disabled Gray 400, 밑줄 없음", () => {
    expect(css).toContain("--color-link-neutral-hover: var(--color-emerald-600);");
    expect(css).toContain("--color-link-brand: var(--color-emerald-500);");
    expect(css).toContain("--color-link-brand-hover: var(--color-emerald-700);");
    expect(btn).toContain('neutral: "text-ink hover:text-link-neutral-hover active:text-link-neutral-hover disabled:text-disabled"');
    expect(btn).toContain('brand: "text-link-brand hover:text-link-brand-hover active:text-link-brand-hover disabled:text-disabled"');
    expect(btn.slice(btn.indexOf("TEXT_VARIANT"))).not.toMatch(/hover:underline|active:underline/);
    expect(css).toContain("--color-gray-400: #b9bfc7;");
  });

  it("마감 시간 '+ 추가'는 Brand, 전체보기 등 일반 이동은 Neutral, 아이콘은 currentColor", () => {
    expect(read("components/DueSheet.tsx")).toMatch(/<TextButton\s+variant="brand"/);
    expect(read("components/MyPage.tsx")).toMatch(/<TextButton onClick=\{onOpenHistory\}/);
    expect(read("components/icons.tsx")).toContain('fill="currentColor"');
    expect(read("components/MyPage.tsx")).not.toContain("icon_chevron_sm.svg");
  });

  it("추천 결과(읽기 전용)의 작업 가능 시간 값만 Emerald 500", () => {
    const picker = read("components/AvailableTimePicker.tsx");
    expect(picker).toContain('readOnly ? "text-body-lg font-semibold text-primary" : "text-body-md text-subtle"');
    expect(css).toContain("--color-primary: var(--color-emerald-500);");
  });
});

describe("3차: 나의 기록 그래프 말풍선 · 인사이트 강조", () => {
  const chart = read("components/RecordChart.tsx");
  it("말풍선 퍼센트는 Emerald 600, 인사이트 강조는 Emerald 500 전용 토큰이다", () => {
    expect(css).toContain("--color-chart-tooltip-ink: var(--color-emerald-600);");
    expect(css).toContain("--color-insight-em: var(--color-emerald-500);");
    const tip = read("components/ChartTooltip.tsx");
    expect(tip).toContain("text-caption-md font-bold text-chart-tooltip-ink"); // 크기·굵기 유지
    expect(tip).toContain('fill="var(--color-white)" stroke="var(--color-primary-border)"'); // 배경·테두리 유지
    expect(chart).toContain("<ChartTooltip");
    expect(chart).toContain('part.em ? "text-insight-em"');
  });
  it("선택 요일(Emerald 700)과 다른 화면 토큰은 바뀌지 않는다", () => {
    expect(chart).toContain('"font-bold text-primary-ink" : "text-subtle"');
    expect(css).toContain("--color-primary-ink: var(--color-emerald-700);");
    expect(css).toContain("--color-accent-ink: var(--color-emerald-600);");
  });
});

describe("4차: 나의 기록 말풍선 — 본체+꼬리 단일 Path", () => {
  it("하나의 닫힌 윤곽(M 1개, Z 1개)이고 꼬리 끝은 가로 중앙 아래에 있다", () => {
    for (const w of [58, 64, 80.5]) {
      const d = tooltipPath(w);
      expect(d.match(/M/g)).toHaveLength(1);
      expect(d.match(/Z/g)).toHaveLength(1);
      expect(d).toContain(`L${w / 2} ${TOOLTIP_H - 0.5 + 5}L`);
    }
  });
  it("꼬리 양끝이 본체 아래 변(y=31.5) 위에서 시작·종료해 단차가 없다", () => {
    const d = tooltipPath(58);
    expect(d).toContain("H34L29 36.5L24 31.5H"); // 아래 변 → 꼬리 → 아래 변이 같은 y로 이어진다
  });
  it("너비가 늘면 윤곽도 함께 늘어난다(자릿수 가변)", () => {
    expect(tooltipPath(80)).toContain("79.5 9V23"); // 오른쪽 변 x = width - 0.5
    expect(tooltipPath(80)).not.toEqual(tooltipPath(58));
  });
});
