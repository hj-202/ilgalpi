"use client";

import { useEffect, useRef, useState } from "react";
import type { AllocationSegment } from "@/lib/recommend/allocation";
import type { Effort, Importance, Task } from "@/lib/types";
import { DayMark, DayNumber } from "../Calendar";
import ConditionFields, { DEFAULT_CONDITION, type ConditionValue } from "../ConditionFields";
import ChartTooltip from "../ChartTooltip";
import { Metric } from "../MyPage";
import ProgressCard from "../ProgressCard";
import { RankItem } from "../RecommendSection";
import { CheckCircle } from "../TaskItem";
import TimeAllocation from "../TimeAllocation";
import { inputClass } from "../ui";

/*
 * 온보딩 1~4의 시각화 영역. 실제 서비스의 컴포넌트와 토큰을 그대로 쓰고, 노출 개수와 배치만 줄인 미리보기다.
 * 단계마다 테두리 없는 흰 컨테이너 하나에 담고, 아래쪽은 마스크로 지워 온보딩 배경에 스며들게 한다.
 * - 아래 샘플 데이터는 이 파일 안에서만 쓰며 스토어·localStorage·Supabase·Gemini와 연결되지 않는다.
 * - 전체가 inert라 포커스·클릭·읽기 대상이 되지 않는다.
 */

/** 설계 크기. 네 단계가 같은 배율을 써서 컨테이너 너비가 단계마다 달라지지 않는다 */
const WIDTH = 345;
const HEIGHT = 420;
/** 설계 크기보다 줄여 보여주는 비율. 393px 화면에서 좌우 여백이 9px씩 늘고, 안의 글자·아이콘·그래프도 같은 비율로 줄어든다 */
const SHRINK = 327 / WIDTH;
/** 카드 그림자가 들어갈 여백(px). 마스크 안에 있어야 그림자가 잘리지 않고 카드와 함께 사라진다 */
const BLEED = 24;

/** 아래에서부터 height만큼 서서히 사라지는 마스크. 직선 구간이 경계처럼 보이지 않도록 여러 단계로 완만하게 한다 */
const fadeMask = (height: number) => {
  const at = (ratio: number) => `${BLEED + height * ratio}px`;
  return `linear-gradient(to top, transparent ${BLEED}px, rgb(0 0 0 / 0.06) ${at(0.2)}, rgb(0 0 0 / 0.22) ${at(0.4)}, rgb(0 0 0 / 0.5) ${at(0.6)}, rgb(0 0 0 / 0.82) ${at(0.82)}, black ${at(1)})`;
};

/**
 * 컨테이너를 공통 이미지 영역의 세로 중앙에 놓는다(단계마다 높이가 달라도 문구 위치는 영역 밖이라 변하지 않는다).
 * fade는 아래에서부터 서서히 사라지는 높이. 흰색을 덮지 않고 컨테이너 자체를 투명하게 해 배경 그라데이션이 비친다.
 */
function Frame({ children, fade, className = "" }: { children: React.ReactNode; fade: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(SHRINK);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      if (el.clientHeight) setScale(Math.min(1, el.clientHeight / HEIGHT, el.clientWidth / WIDTH) * SHRINK);
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const mask = fadeMask(fade);
  return (
    <div ref={box} aria-hidden inert className="relative h-full w-full select-none">
      <div
        style={{ width: WIDTH + BLEED * 2, paddingInline: BLEED, paddingBlock: BLEED, transform: `translate(-50%, -50%) scale(${scale})`, maskImage: mask, WebkitMaskImage: mask }}
        className="absolute left-1/2 top-1/2"
      >
        <div data-preview className={`flex flex-col rounded-3xl bg-white p-5 text-left shadow-[0_6px_20px_rgb(8_37_93/0.06)] ${className}`}>
          {children}
        </div>
      </div>
    </div>
  );
}

const SAMPLE_DAY = "2026-01-22";

function sample(id: string, title: string, importance: Importance, effort: Effort | null, dueDate: string | null = null): Task {
  const at = `${SAMPLE_DAY}T00:00:00.000Z`;
  return { id, projectId: null, title, plannedDate: SAMPLE_DAY, dueDate, dueTime: null, importance, effort, legacyMinutes: null, isCompleted: false, completedAt: null, createdAt: at, updatedAt: at };
}

const TASKS = [
  sample("a", "고객사 제안서 수정 및 전달", "high", "medium", SAMPLE_DAY),
  sample("b", "회의 자료 준비하기", "high", "short"),
];

const SAMPLE_CONDITION: ConditionValue = { ...DEFAULT_CONDITION, importance: "high", effort: "medium" };
const noop = () => {};

/** 1. 할 일 추가 바텀시트. 닫기(X)·안내 상자·'미정' 칩·완료 기한·하단 버튼은 미리보기에서만 뺀다 */
export function TasksPreview() {
  return (
    <Frame fade={24} className="gap-3 pb-8">
      <p className="text-head-sm font-bold">할 일 추가</p>
      <div className="flex flex-col gap-2">
        <p className="text-body-lg font-semibold">할 일</p>
        <div className={`${inputClass} flex items-center`}>{TASKS[0].title}</div>
      </div>
      <div className="h-px shrink-0 bg-line" />
      <p className="text-body-lg font-semibold">
        추천 조건 <span className="text-body-md font-normal text-subtle">(선택)</span>
      </p>
      <div className="flex flex-col gap-3">
        <ConditionFields value={SAMPLE_CONDITION} onChange={noop} today={SAMPLE_DAY} onOpenDue={noop} hideUnknownEffort hideDue />
      </div>
    </Frame>
  );
}

/** 온보딩 그래프 예시: 3시간(180분)을 네 구간으로 나눈다. 아래 목록은 2순위까지만 보인다 */
const SAMPLE_SEGMENTS: AllocationSegment[] = [
  { label: "1순위", tone: 0, weight: 70 },
  { label: "2순위", tone: 1, weight: 50 },
  { label: "3순위", tone: 2, weight: 35 },
  { label: "4순위", tone: 3, weight: 25 },
];

/** 2. 우선순위 추천 결과: 시간 배분 그래프 · 순위 · 조건 · 이유 */
export function RankingPreview() {
  return (
    <Frame fade={56} className="pb-8">
      <TimeAllocation minutes={180} segments={SAMPLE_SEGMENTS} legendGap="gap-x-[9px]" />
      <ol className="mt-3">
        {TASKS.map((t, i) => (
          <RankItem
            key={t.id}
            rank={i + 1}
            task={t}
            today={SAMPLE_DAY}
            nowTime="09:00"
            active={i === 0}
            divider={false}
            reason="오늘 마감이고 중요도가 높아 가장 먼저 처리하는 것이 좋아요."
            check={<CheckCircle checked={false} onActive={i === 0} />}
          />
        ))}
      </ol>
    </Frame>
  );
}

const SUN_WEEK = ["일", "월", "화", "수", "목", "금", "토"];

/** 3. 날짜별 원형 달성률 + 선택한 날(오늘, 22일)의 전체 완료 카드. 캘린더와 카드의 수치가 같다 */
export function RecordPreview() {
  const selected = 4;
  const days: Array<[done: number, total: number]> = [[1, 3], [3, 3], [2, 3], [4, 4], [4, 4], [0, 3], [0, 0]];
  const [done, total] = days[selected];
  return (
    <Frame fade={56} className="gap-4 pb-12">
      <div className="grid grid-cols-7 justify-items-center gap-y-2">
        {SUN_WEEK.map((w) => (
          <span key={w} className="text-caption-sm text-subtle">
            {w}
          </span>
        ))}
        {days.map(([d, t], i) => (
          <span key={i} className="flex flex-col items-center gap-1">
            {/* 미리보기에서만 심볼을 약 12% 줄인다. 자리(40px 그래픽 기준)는 그대로라 요일·날짜 정렬은 변하지 않는다 */}
            <span data-mark className="flex size-10 items-center justify-center *:scale-[0.875]">
              <DayMark stat={{ done: d, total: t }} />
            </span>
            <DayNumber day={18 + i} selected={i === selected} today={i === selected} />
          </span>
        ))}
      </div>
      <ProgressCard done={done} total={total} when="today" />
    </Frame>
  );
}

/** 4. 내 기록의 핵심 통계 + 완료율 막대그래프 */
export function StatsPreview() {
  const bars = [60, 100, 75, 50, 100, 80, 0];
  return (
    <Frame fade={56} className="gap-3 bg-surface-muted! pb-12">
      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-4">
        <Metric value="18개" label="완료한 일" />
        <Metric value="3일" label="모두 완료한 날" />
        <Metric value="78%" label="평균 완료율" />
      </div>
      <div className="rounded-[20px] bg-white p-4">
        <p className="text-head-sm font-bold">얼마나 해냈을까?</p>
        <div className="mt-12 flex h-[110px] items-end gap-2.5 border-b border-line px-1">
          {bars.map((pct, i) => (
            <span key={SUN_WEEK[i]} className="relative flex h-full min-w-0 flex-1 items-end justify-center">
              <span
                data-bar={i === 4 ? "selected" : undefined}
                className={`block w-full max-w-[32px] ${pct === 0 ? "bg-line" : i === 4 ? "rounded-t-[10px] bg-linear-to-b from-progress-from to-progress-to" : "rounded-t-[10px] bg-bar"}`}
                style={{ height: pct === 0 ? "2px" : `${pct}%` }}
              />
              {i === 4 && <ChartTooltip style={{ bottom: `calc(${pct}% + 11px)` }}>{pct}%</ChartTooltip>}
            </span>
          ))}
        </div>
        <div className="mt-[7px] flex gap-2.5 px-1">
          {SUN_WEEK.map((w, i) => (
            <span key={w} className={`flex-1 text-center text-caption-sm ${i === 4 ? "font-bold text-primary-ink" : "text-subtle"}`}>
              {w}
            </span>
          ))}
        </div>
      </div>
    </Frame>
  );
}

export const PREVIEWS = [TasksPreview, RankingPreview, RecordPreview, StatsPreview];
