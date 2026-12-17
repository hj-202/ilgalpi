"use client";

import { useEffect, useRef, useState } from "react";
import type { Effort, Importance, Task } from "@/lib/types";
import { DayMark, DayNumber } from "../Calendar";
import { Metric } from "../MyPage";
import ProgressCard from "../ProgressCard";
import { RankCircle, SummaryNote, TypeBadge } from "../RecommendSection";
import { CheckCircle, ConditionChips } from "../TaskItem";
import { inputClass, MoreIcon } from "../ui";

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
const fadeMask = (height: number) =>
  `linear-gradient(to top, transparent, rgb(0 0 0 / 0.06) ${height * 0.2}px, rgb(0 0 0 / 0.22) ${height * 0.4}px, rgb(0 0 0 / 0.5) ${height * 0.6}px, rgb(0 0 0 / 0.82) ${height * 0.82}px, black ${height}px)`;

/**
 * 컨테이너를 영역 아래쪽에 맞춰 놓는다(설명 문구와의 간격이 단계마다 같다).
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
        style={{ width: WIDTH + BLEED * 2, paddingInline: BLEED, paddingTop: BLEED, transform: `translateX(-50%) scale(${scale})`, maskImage: mask, WebkitMaskImage: mask }}
        className="absolute bottom-0 left-1/2 origin-bottom"
      >
        <div data-preview className={`flex flex-col rounded-3xl bg-white p-5 text-left shadow-[0_6px_20px_rgb(10_57_72/0.06)] ${className}`}>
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

/** 1. 할 일을 적으면 바로 목록에 쌓인다 */
export function TasksPreview() {
  const [first, second] = TASKS;
  return (
    <Frame fade={56} className="pb-8">
      <p className="text-head-sm font-bold">할 일 추가</p>
      <div className={`${inputClass} mt-3 flex items-center`}>{first.title}</div>
      <p className="mt-6 border-t border-line pt-6 text-head-sm font-bold">오늘의 할 일</p>
      <ul className="divide-y divide-line">
        {[first, second].map((t) => (
          <li key={t.id} className="flex items-start gap-3 py-4">
            <CheckCircle checked={false} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-body-lg font-medium">{t.title}</p>
              <ConditionChips task={t} today={SAMPLE_DAY} nowTime="09:00" />
            </div>
            <span className="text-faint">
              <MoreIcon />
            </span>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

/** 2. 우선순위 추천 결과: 순위 · 조건 · 이유 + AI 요약 */
export function RankingPreview() {
  const reasons = ["먼저 시작해야 고칠 부분이 생겨도 오늘 안에 여유 있게 보낼 수 있어요.", "짧게 끝나는 일이라 제안서를 보낸 뒤에 이어서 해도 부담이 적어요."];
  return (
    <Frame fade={56} className="pb-8">
      <div className="flex items-center justify-between gap-2">
        <p className="text-head-sm font-bold">오늘의 우선순위</p>
        <TypeBadge type="ai" />
      </div>
      <ol className="mb-1 divide-y divide-line">
        {TASKS.map((t, i) => (
          <li key={t.id} className="flex items-start gap-2 py-4">
            <RankCircle n={i + 1} done={false} />
            <div className="min-w-0 flex-1">
              <p className="text-body-lg font-semibold">{t.title}</p>
              <ConditionChips task={t} today={SAMPLE_DAY} nowTime="09:00" tone="strong" />
              <p className="mt-2 text-caption-md text-subtle">{reasons[i]}</p>
            </div>
            <CheckCircle checked={false} />
          </li>
        ))}
      </ol>
      <SummaryNote lines={["집중이 필요한 일을 앞에, 가벼운 일을 뒤에 두면 하루 흐름이 편해져요."]} />
    </Frame>
  );
}

const SUN_WEEK = ["일", "월", "화", "수", "목", "금", "토"];

/** 3. 날짜별 원형 달성률 + 선택한 날(오늘, 22일)의 진행 카드. 캘린더와 카드의 수치가 같다 */
export function RecordPreview() {
  const selected = 4;
  const days: Array<[done: number, total: number]> = [[1, 3], [3, 3], [2, 3], [4, 4], [3, 4], [0, 3], [0, 0]];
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
    <Frame fade={56} className="pb-12">
      <div className="grid grid-cols-3 gap-2">
        <Metric value="78%" label="평균 완료율" />
        <Metric value="18개" label="완료한 일" />
        <Metric value="3일" label="모두 완료한 날" />
      </div>
      <p className="mt-5 border-t border-line pt-5 text-head-sm font-bold">얼마나 해냈을까?</p>
      <div className="mt-8 flex h-[110px] items-end gap-2.5 border-b border-line px-1">
        {bars.map((pct, i) => (
          <span key={SUN_WEEK[i]} className="flex h-full min-w-0 flex-1 items-end justify-center">
            <span
              data-bar={i === 4 ? "selected" : undefined}
              className={`block w-full max-w-[32px] ${pct === 0 ? "bg-line" : i === 4 ? "rounded-t-[10px] bg-linear-to-b from-progress-from to-progress-to" : "rounded-t-[10px] bg-bar"}`}
              style={{ height: pct === 0 ? "2px" : `${pct}%` }}
            />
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
    </Frame>
  );
}

export const PREVIEWS = [TasksPreview, RankingPreview, RecordPreview, StatsPreview];
