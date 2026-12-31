import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLOVER_STAGES } from "../components/cloverAssets";
import { tooltipPath, TOOLTIP_H } from "../components/ChartTooltip";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const css = read("app/globals.css");

const pairs = (map: Record<string, string>) => {
  for (const [token, ref] of Object.entries(map)) expect(css, token).toContain(`--color-${token}: var(--color-${ref});`);
};
const palette = (name: string, values: string) => values.split(" ").forEach((v, i) => expect(css).toContain(`--color-${name}-${[50, 100, 200, 300, 400, 500, 600, 700, 800, 900][i]}: ${v};`));

describe("Blue 톤앤매너 · 디자인 토큰", () => {
  it("Blue·Violet·Orange 50~900이 지정한 값이다", () => {
    palette("blue", "#f0f9ff #c9ebff #98ddff #55beff #2693ff #106bff #0050d6 #003ead #003184 #08255d");
    palette("violet", "#f6f5ff #eeecff #d6d0ff #b9afff #9187ed #7567de #5f50c4 #4c3da4 #3b3082 #2b235f");
    palette("orange", "#fff3e3 #ffe8c4 #ffd18a #ffb34d #ffa51f #ff8a00 #ef7000 #bd5000 #933c00 #702d06");
  });
  it("브랜드 시맨틱 토큰은 Blue를 참조하고 Emerald를 참조하지 않는다", () => {
    pairs({ primary: "blue-500", "progress-from": "blue-400", "progress-to": "blue-500", "progress-track": "gray-200", bar: "blue-200", "progress-card": "gray-100", "progress-card-done": "blue-50" });
    expect(css).not.toContain("var(--color-emerald-");
  });
  it("시맨틱 상태 컬러(오류·마감 임박)는 브랜드와 분리된 채 유지된다", () => {
    pairs({ danger: "red-600", highlight: "orange-50", "highlight-ink": "orange-600" });
  });
  it("시간 배분 그래프는 Blue 500 · Blue 300 · Violet 300 · Gray 300이며 Orange를 쓰지 않는다", () => {
    pairs({ "alloc-1": "blue-500", "alloc-2": "blue-300", "alloc-3": "violet-300", "alloc-rest": "gray-300" });
  });
});

describe("클로버 에셋", () => {
  it("5단계가 있고 100%에만 파티클 3개가 개별 요소로 분리돼 있다", () => {
    expect(CLOVER_STAGES).toHaveLength(5);
    expect(CLOVER_STAGES.map((s) => s.particles.length)).toEqual([0, 0, 0, 0, 3]);
    for (const s of CLOVER_STAGES) expect(s.viewBox).toBe("0 0 52 52");
  });

  it("원본 Blue 컬러를 쓰고 이전 Teal(#1AA3C1 계열)이 섞여 있지 않다", () => {
    const all = CLOVER_STAGES.map((s) => s.body + s.particles.join("")).join("");
    expect(all).not.toMatch(/#1AA3C1|#72CDDF|#117E99/i);
    expect(CLOVER_STAGES[4].body).toContain("#55BEFF");
    expect(CLOVER_STAGES[4].particles.join("")).toContain("#FFB34D");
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

  it("표정 이모티콘 컬러는 Figma 값: Gray → Blue → 100% Orange 300", () => {
    const first = (n: number) => read(`public/icons/emoji/emoji_0${n}.svg`).match(/fill="(#[0-9A-F]{6})"/i)![1].toUpperCase();
    expect([0, 1, 2, 3, 4].map(first)).toEqual(["#D2D6DB", "#98DDFF", "#55BEFF", "#55BEFF", "#FFB34D"]);
  });
});

describe("Tooltip · 선택 칩 컬러", () => {
  it("공통 Tooltip(Bubble)은 본체·꼬리 모두 Gray 800 토큰, 글자 White", () => {
    pairs({ tooltip: "gray-800" });
    const b = read("components/Bubble.tsx");
    expect(b).toContain('const TOOLTIP_FILL = "bg-tooltip";');
    expect(b).toContain("text-white");
  });
  it("선택 칩은 Blue 50 배경 / Blue 500 테두리·글자, 크기·패딩은 그대로다", () => {
    pairs({ "chip-selected": "blue-50", "chip-selected-border": "blue-500", "chip-selected-ink": "blue-500" });
    const ui = read("components/ui.tsx");
    expect(ui).toContain('selected ? "border-chip-selected-border bg-chip-selected font-semibold text-chip-selected-ink" : "border-border bg-white text-secondary"');
    expect(ui).toContain("h-9 whitespace-nowrap rounded-full border px-4");
  });
});

describe("버튼 스타일", () => {
  const btn = read("components/Button.tsx");
  it("Primary: Blue 500 Solid → Hover·Pressed Blue 600, Disabled Blue 100 + White", () => {
    pairs({ "btn-primary": "blue-500", "btn-primary-hover": "blue-600", "btn-primary-disabled": "blue-100", "btn-primary-disabled-ink": "white" });
    expect(btn).toContain("disabled:bg-btn-primary-disabled disabled:text-btn-primary-disabled-ink");
  });
  it("Secondary(Brand Outline): White + Blue 500 → Hover·Pressed Blue 100 + Blue 600, Disabled Gray 200·400", () => {
    pairs({ "btn-secondary-ink": "blue-500", "btn-secondary-border": "blue-500", "btn-secondary-hover": "blue-100", "btn-secondary-hover-ink": "blue-600", "btn-secondary-hover-border": "blue-600", "btn-secondary-disabled-ink": "gray-400", "btn-secondary-disabled-border": "gray-200" });
  });
  it("Tertiary: Gray 100 Fill → Hover·Pressed Gray 200, Disabled Gray 50 + Gray 400, 테두리 없음", () => {
    pairs({ "btn-tertiary": "gray-100", "btn-tertiary-hover": "gray-200", "btn-tertiary-disabled": "gray-50", "btn-tertiary-disabled-ink": "gray-400" });
    expect(btn.match(/tertiary: "[^"]*"/)?.[0]).not.toMatch(/border/);
  });
  it("화면별 위계: 추천·시트 실행 버튼 Primary, 홈 + 추가하기 Secondary, 할 일 목록·추천 결과·초기화 Tertiary", () => {
    expect(read("components/DaySection.tsx")).toMatch(/variant="secondary"[^>]*iconLeft=\{<PlusIcon/);
    expect(read("components/RecommendSection.tsx")).toMatch(/variant="tertiary"[\s\S]*?secondary\.label/);
    expect(read("components/RecommendSection.tsx")).not.toContain('variant={hasRec');
    expect(read("components/TaskItem.tsx")).toContain('<Button variant="primary" onClick={confirmDelete}');
    expect(read("components/ConditionSheet.tsx")).toMatch(/variant="tertiary"[\s\S]*?iconLeft=\{<ResetIcon/);
    expect(read("components/Onboarding.tsx")).toMatch(/<Button size="large"/);
  });
  it("크기·패딩·라운드 정의는 그대로다", () => {
    expect(btn).toContain("h-8 gap-1 rounded-lg px-3");
    expect(btn).toContain("h-[52px] gap-1.5 rounded-xl px-8");
  });
});

describe("2차: 선택형 칩 · Text Button · 작업 가능 시간 값", () => {
  const btn = read("components/Button.tsx");

  it("Text Button: Neutral(Gray 900 → Blue 500)·Brand(Blue 500 → 700), Disabled Gray 400, 밑줄 없음", () => {
    pairs({ "link-neutral-hover": "blue-500", "link-brand": "blue-500", "link-brand-hover": "blue-700" });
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

  it("추천 결과의 작업 가능 시간 값은 Blue 500", () => {
    expect(read("components/TimeAllocation.tsx")).toContain("text-body-lg font-semibold text-primary");
  });
});

describe("3차: 나의 기록 그래프 말풍선 · 인사이트 강조", () => {
  const chart = read("components/RecordChart.tsx");
  it("말풍선 퍼센트·인사이트 강조는 Blue 500 전용 토큰이다", () => {
    expect(css).toContain("--color-chart-tooltip-ink: var(--color-blue-500);");
    expect(css).toContain("--color-insight-em: var(--color-blue-500);");
    const tip = read("components/ChartTooltip.tsx");
    expect(tip).toContain("text-caption-md font-bold text-chart-tooltip-ink"); // 크기·굵기 유지
    expect(tip).toContain('fill="var(--color-white)" stroke="var(--color-primary-border)"'); // 배경·테두리 유지
    expect(chart).toContain("<ChartTooltip");
    expect(chart).toContain('part.em ? "text-insight-em"');
  });
  it("선택 요일(Blue 600)과 다른 화면 토큰은 바뀌지 않는다", () => {
    expect(chart).toContain('"font-bold text-primary-ink" : "text-subtle"');
    expect(css).toContain("--color-primary-ink: var(--color-blue-600);");
    expect(css).toContain("--color-accent-ink: var(--color-blue-500);");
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
