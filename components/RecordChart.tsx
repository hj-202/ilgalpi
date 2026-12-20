"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { WEEKDAYS } from "@/lib/date";
import { dayFeedback, weekFeedback, type Feedback } from "@/lib/recordFeedback";
import { buildPeriod, defaultBarIndex, type RecordMode } from "@/lib/stats";
import type { StoredRecommendation, Task } from "@/lib/types";
import FaceEmoji from "./FaceEmoji";
import { EmptyState, Segmented } from "./ui";

const NAV_BTN = "relative grid size-10 place-items-center rounded-full active:bg-chip after:absolute after:-inset-0.5 after:content-['']";

/** 주간/월간 완료율 막대그래프 `얼마나 해냈을까?` — 선택 막대·말풍선·하단 상세·데이터 기반 피드백 */
export default function RecordChart({
  tasks,
  recommendations,
  anchor,
  onPeriod,
}: {
  tasks: Task[];
  recommendations: Record<string, StoredRecommendation>;
  /** 오늘(사용자 로컬 날짜) */
  anchor: string;
  /** 조회 기간이 바뀔 때 상단 요약 지표가 같이 바뀌도록 상위에 알린다 */
  onPeriod: (mode: RecordMode, offset: number) => void;
}) {
  const [mode, setMode] = useState<RecordMode>("week");
  const [offset, setOffset] = useState(0);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const group = useRef<HTMLDivElement>(null);

  const period = buildPeriod(tasks, mode, anchor, offset, anchor);
  const picked = pickedKey ? period.bars.findIndex((b) => b.key === pickedKey) : -1;
  const idx = picked >= 0 ? picked : defaultBarIndex(period.bars, anchor);
  // 주간: 좌우 여백 안쪽을 7개 동일한 슬롯으로 나누고 막대·라벨을 각 슬롯 중앙에 둔다(막대 사이 간격 동일, 양끝 말풍선 여백 확보)
  const slots = mode === "week";
  const sel = idx >= 0 ? period.bars[idx] : null;

  const change = (m: RecordMode, o: number) => {
    setMode(m);
    setOffset(o);
    setPickedKey(null);
    onPeriod(m, o);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next = Math.min(period.bars.length - 1, Math.max(0, (idx < 0 ? 0 : idx) + (e.key === "ArrowRight" ? 1 : -1)));
    setPickedKey(period.bars[next].key);
    requestAnimationFrame(() => group.current?.querySelectorAll<HTMLElement>("[data-bar]")[next]?.focus());
  };

  // 선택한 막대의 기록 라벨과 규칙 기반 피드백(주간=하루, 월간=한 주)
  let label = "";
  let feedback: Feedback | null = null;
  if (sel) {
    if (mode === "week") {
      label = sel.key === anchor ? "오늘 기록" : `${WEEKDAYS[idx]}요일 기록`;
      feedback = dayFeedback({ tasks, recommendations, date: sel.key, today: anchor });
    } else {
      label = `${sel.label} 기록`;
      feedback = weekFeedback({ tasks, recommendations, from: sel.from, to: sel.to, today: anchor });
    }
  }

  return (
    <section aria-labelledby="chart-title" className="flex flex-col rounded-[20px] border border-line bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
      <div className="flex items-center justify-between gap-1.5">
        <h2 id="chart-title" className="text-head-sm font-bold text-ink">
          얼마나 해냈을까?
        </h2>
        <Segmented
          label="조회 방식"
          value={mode}
          options={[
            ["week", "주간"],
            ["month", "월간"],
          ]}
          onChange={(key) => {
            if (key !== mode) track("History Period Changed", { period_type: key === "week" ? "weekly" : "monthly" });
            change(key, 0);
          }}
        />
      </div>

      <div className="mt-2 flex items-center justify-between gap-1.5">
        <span className="text-caption-md text-subtle">{period.heading}</span>
        <div className="-mr-2 flex items-center gap-1">
          <button type="button" className={NAV_BTN} onClick={() => change(mode, offset - 1)} aria-label={mode === "week" ? "이전 주" : "이전 달"}>
            <Image src="/icons/icon_chevron_left_gray.svg" width={20} height={20} alt="" aria-hidden unoptimized />
          </button>
          <button type="button" className={NAV_BTN} onClick={() => change(mode, offset + 1)} aria-label={mode === "week" ? "다음 주" : "다음 달"}>
            <Image src="/icons/icon_chevron_right_gray.svg" width={20} height={20} alt="" aria-hidden unoptimized />
          </button>
        </div>
      </div>

      {period.hasRecords ? (
        <>
          <div ref={group} role="group" aria-label="완료율 막대그래프" onKeyDown={onKey} className={`mt-[54px] flex h-[174px] items-end border-b border-line min-[461px]:h-[196px] ${slots ? "px-2" : "gap-2.5"}`}>
            {period.bars.map((b, i) => {
              const h = b.pct === null ? "2px" : b.pct === 0 ? "6px" : `${b.pct}%`;
              const state = b.future ? "아직 도래하지 않음" : b.pct === null ? "기록 없음" : `완료율 ${b.pct}%, ${b.done}/${b.total} 완료`;
              return (
                <button
                  key={b.key}
                  type="button"
                  data-bar
                  aria-pressed={idx === i}
                  aria-label={`${b.label} ${state}`}
                  onClick={() => setPickedKey(b.key)}
                  className="relative flex h-full min-w-0 flex-1 items-end justify-center"
                >
                  <span
                    className={`block rounded-t-[10px] transition-[height,background] duration-200 ${slots ? "w-[calc(100%-12.3px)] max-w-[42px]" : "w-full max-w-[69px]"} ${
                      b.pct === null ? "rounded-none bg-line" : idx === i ? "bg-linear-to-b from-progress-from to-progress-to" : "bg-bar"
                    }`}
                    style={{ height: h }}
                  />
                  {idx === i && b.pct !== null && (
                    <span
                      className="absolute left-1/2 z-[1] flex h-8 w-[58px] -translate-x-1/2 items-center justify-center rounded-[9px] border border-primary-border bg-white text-caption-md font-bold text-chart-tooltip-ink shadow-[0_2px_6px_rgba(0,0,0,0.07)] after:absolute after:-bottom-[6px] after:left-1/2 after:h-[9px] after:w-[9px] after:-translate-x-1/2 after:rotate-45 after:border-b after:border-r after:border-primary-border after:bg-white after:content-['']"
                      style={{ bottom: `calc(${h} + 11px)` }}
                      aria-hidden
                    >
                      {b.pct}%
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className={`mt-2 flex ${slots ? "px-2" : "gap-2.5"}`} aria-hidden>
            {period.bars.map((b, i) => (
              <span key={b.key} className={`flex-1 whitespace-nowrap text-center text-caption-sm ${idx === i ? "font-bold text-primary-ink" : "text-subtle"}`}>
                {b.label}
              </span>
            ))}
          </div>

          {sel && feedback && (
            <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4" aria-live="polite">
              <div className="flex items-center justify-between gap-2">
                <span className="text-caption-md font-medium text-faint">{label}</span>
                {sel.total > 0 && !sel.future && (
                  <span className="flex items-baseline gap-0.5 text-body-md">
                    <b className="font-bold text-ink">{sel.done}</b>
                    <span className="text-faint">/ {sel.total}개</span>
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="text-body-lg font-bold text-ink">
                    {feedback.main.map((part, i) => (
                      <span key={i} className={part.em ? "text-insight-em" : undefined}>
                        {part.text}
                      </span>
                    ))}
                  </p>
                  {feedback.sub && <p className="text-body-md text-gray-700">{feedback.sub}</p>}
                </div>
                {feedback.face !== null && (
                  <span className="grid size-11 shrink-0 place-items-center">
                    <FaceEmoji level={feedback.face} size={40} />
                  </span>
                )}
              </div>
            </div>
          )}
        </>
      ) : (
        <EmptyState className="mt-3" icon="history" title="이 기간에는 기록이 없어요" description="할 일을 완료하거나 다른 기간을 선택해 보세요." />
      )}
    </section>
  );
}
