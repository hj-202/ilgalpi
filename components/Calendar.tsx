"use client";

import { useRef, useState } from "react";
import { addDays, addMonths, formatYearMonth, monthGrid, WEEKDAY_SHORT_SUN_FIRST, weekDays } from "@/lib/date";
import { computeDayStats, ratePct, type DayStat } from "@/lib/stats";
import type { Task } from "@/lib/types";
import { CompleteBadge } from "./icons";
import { ChevronIcon, Segmented } from "./ui";

export type DayState = "none" | "untouched" | "partial" | "complete";

/** 계획 없음(none)은 Gray 100 채움 원, 계획이 있고 완료 0개(untouched)는 Gray 200 테두리 원 */
export function dayState(stat: DayStat | undefined): DayState {
  if (!stat || stat.total === 0) return "none";
  if (stat.done === 0) return "untouched";
  return stat.done >= stat.total ? "complete" : "partial";
}

/**
 * 날짜별 완료 비율 원형 그래프(40px, 두께 3.5는 36 기준 비율로 함께 확대) / 계획만 있으면 빈 테두리 / 전체 완료는 체크 배지.
 * `showRate`이면 할 일이 있는 날(전체 완료 제외) 원 중앙에 완료율(숫자 12px + % 10px, Medium, Gray 600)을 한 묶음으로 보여준다(0~99%).
 * 완료율은 기존 계산(`ratePct`)을 그대로 쓴다. 온보딩 미리보기 등에서는 켜지 않는다.
 */
export function DayMark({ stat, showRate = false }: { stat: DayStat | undefined; showRate?: boolean }) {
  const state = dayState(stat);
  if (state === "complete") return <CompleteBadge />;
  const r = 16.25;
  const rate = showRate && (state === "partial" || state === "untouched") ? (state === "untouched" ? 0 : ratePct(stat!.done, stat!.total)) : null;
  const graph = (
    <svg width="40" height="40" viewBox="0 0 36 36" aria-hidden data-state={state}>
      {state === "partial" ? (
        <>
          <circle cx="18" cy="18" r={r} fill="none" stroke="var(--color-chip)" strokeWidth="3.5" />
          <circle
            cx="18"
            cy="18"
            r={r}
            fill="none"
            stroke="var(--color-primary)"
            strokeWidth="3.5"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${(stat!.done / stat!.total) * 100} 100`}
            transform="rotate(-90 18 18)"
          />
        </>
      ) : state === "untouched" ? (
        <circle cx="18" cy="18" r={r} fill="none" stroke="var(--color-line)" strokeWidth="3.5" />
      ) : (
        <circle cx="18" cy="18" r="18" fill="var(--color-chip)" />
      )}
    </svg>
  );
  if (rate === null) return graph;
  return (
    <span className="relative flex size-10 shrink-0">
      {graph}
      <span aria-hidden data-rate className="pointer-events-none absolute inset-0 flex items-center justify-center [-webkit-text-size-adjust:100%] [text-size-adjust:100%]">
        {/* 숫자 12px · % 10px: 각각 크기·굵기·색을 직접 지정해 상속·브라우저 글자 보정으로 바뀌지 않게 한다. 베이스라인 정렬 */}
        <span className="flex items-baseline">
          <span className="text-[12px] font-medium leading-none text-subtle">{rate}</span>
          <span className="text-[10px] font-medium leading-none text-subtle">%</span>
        </span>
      </span>
    </span>
  );
}

/** 날짜 숫자: 선택 = Dark Gray 캡슐, 선택되지 않은 오늘 = Emerald 글자 */
export function DayNumber({ day, selected, today }: { day: number; selected: boolean; today: boolean }) {
  return (
    <span
      className={`flex h-[22px] w-8 items-center justify-center rounded-full ${
        selected ? "bg-selected text-caption-md font-semibold text-white" : today ? "text-body-md font-bold text-accent-ink" : "text-body-md font-medium text-ink"
      }`}
    >
      {day}
    </span>
  );
}

function DayCell({
  ymd,
  selected,
  today,
  stat,
  onSelect,
}: {
  ymd: string;
  selected: boolean;
  today: string;
  stat: DayStat | undefined;
  onSelect: (ymd: string) => void;
}) {
  const isToday = ymd === today;
  const state = dayState(stat);
  const summary =
    state === "none"
      ? "할 일 없음"
      : state === "complete"
        ? `모두 완료 ${stat!.done}/${stat!.total}`
        : `${stat!.done}/${stat!.total} 완료, 완료율 ${ratePct(stat!.done, stat!.total)}%`; 
  return (
    <button
      type="button"
      onClick={() => onSelect(ymd)}
      aria-pressed={selected}
      aria-label={`${ymd.replaceAll("-", ".")}${isToday ? " 오늘" : ""}, ${summary}`}
      className="flex min-h-[62px] w-full flex-col items-center gap-1"
    >
      <DayMark stat={stat} showRate />
      <DayNumber day={Number(ymd.slice(8))} selected={selected} today={isToday} />
    </button>
  );
}

export default function Calendar({
  tasks,
  selected,
  today,
  onSelect,
}: {
  tasks: Task[];
  selected: string;
  today: string;
  onSelect: (ymd: string) => void;
}) {
  const [mode, setMode] = useState<"week" | "month">("week");
  const [anchor, setAnchor] = useState(selected);
  const [prevSelected, setPrevSelected] = useState(selected);
  // 선택 날짜가 바깥(예: 지난 기록에서 이동)에서 바뀌면 표시 구간도 따라간다
  if (prevSelected !== selected) {
    setPrevSelected(selected);
    setAnchor(selected);
  }

  const stats = computeDayStats(tasks);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const move = (dir: 1 | -1) => setAnchor((a) => (mode === "week" ? addDays(a, dir * 7) : addMonths(a, dir)));

  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
  };

  const navBtn = "relative flex h-6 w-6 items-center justify-center text-subtle after:absolute after:-inset-2.5 after:content-['']";
  const weeks = mode === "week" ? [weekDays(anchor) as Array<string | null>] : monthGrid(anchor);
  const cols = "grid grid-cols-[repeat(7,40px)] justify-between";

  return (
    <section aria-label="캘린더" className="flex flex-col gap-3">
      <div className="flex h-10 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1">
          <button type="button" onClick={() => move(-1)} className={navBtn} aria-label={mode === "week" ? "이전 주" : "이전 달"}>
            <ChevronIcon dir="left" />
          </button>
          <h2 className="whitespace-nowrap text-head-xs font-semibold">{formatYearMonth(anchor)}</h2>
          <button type="button" onClick={() => move(1)} className={navBtn} aria-label={mode === "week" ? "다음 주" : "다음 달"}>
            <ChevronIcon dir="right" />
          </button>
        </div>
        <Segmented
          label="보기 방식"
          value={mode}
          options={[
            ["week", "주간"],
            ["month", "월간"],
          ]}
          onChange={setMode}
        />
      </div>

      <div className="flex touch-pan-y flex-col gap-2" onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })} onTouchEnd={onTouchEnd}>
        <div className={`${cols} text-center text-caption-sm text-subtle`}>
          {WEEKDAY_SHORT_SUN_FIRST.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        {weeks.map((week, i) => (
          <div key={i} className={cols}>
            {week.map((ymd, j) =>
              ymd ? <DayCell key={ymd} ymd={ymd} selected={ymd === selected} today={today} stat={stats.get(ymd)} onSelect={onSelect} /> : <span key={`e${j}`} />,
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
