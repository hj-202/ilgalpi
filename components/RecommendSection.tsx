"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useScrollable } from "@/hooks/useScrollable";
import { formatMonthDay } from "@/lib/date";
import { type ActiveChoice, resolveActive } from "@/lib/recommend/activeItem";
import { allocationSegments } from "@/lib/recommend/allocation";
import { currentNotes, EXPIRED_REASON, expiredSince } from "@/lib/recommend/display";
import { fitNote } from "@/lib/recommend/overview";
import type { Project, StoredRecommendation, Task } from "@/lib/types";
import Bubble, { TAIL_TIP_INSET } from "./Bubble";
import Button, { SECONDARY_CTA } from "./Button";
import { AssetIcon, ResetIcon } from "./icons";
import { CompleteCheck, ConditionChips } from "./TaskItem";
import TimeAllocation from "./TimeAllocation";
import { EmptyState } from "./ui";

export interface PanelNotice {
  kind: "error";
  message: string;
  canRetry: boolean;
}

/** 추천 결과의 안내 문구(변경 경고·AI 요약) 공통 글자 스타일: Figma Caption/MD/Medium */
const NOTE_TEXT = "text-caption-md font-medium";

export const STALE_MESSAGE = "할 일이나 조건이 변경됐어요. 최신 우선순위를 확인하려면 다시 추천받아 주세요.";

/** 기본 추천은 자유 입력을 해석하지 못한다 */
export const CONTEXT_NOT_APPLIED = "입력한 추가 상황은 이번 기본 추천에 반영하지 못했어요. 다시 추천받으면 AI 추천을 시도해요.";

/** 추천 방식 구분: 실제 Gemini 호출이 성공한 결과만 'AI 추천' */
export function TypeBadge({ type }: { type: StoredRecommendation["recommendationType"] }) {
  const ai = type === "ai";
  return (
    <span className={`inline-flex h-6 items-center whitespace-nowrap rounded-full px-3 text-caption-md ${ai ? "bg-ai-chip font-semibold text-ai-chip-ink" : "bg-chip font-medium text-secondary"}`}>
      {ai ? "AI 추천" : "기본 추천"}
    </span>
  );
}

/** 1순위 Blue 500 + 흰 숫자 / 2순위 Blue 200 / 3순위 Violet 200 / 4순위 이상 Gray. 완료 항목은 순위 숫자를 유지하고 뉴트럴로.
 *  onFocus(강조 카드) 위에서는 1순위가 아니면 흰 원으로 배경과 구분한다 */
export function RankCircle({ n, done, onFocus = false }: { n: number; done: boolean; onFocus?: boolean }) {
  const style = done
    ? "bg-chip text-faint"
    : n === 1
      ? "bg-rank1 text-white"
      : onFocus
        ? "bg-white text-rank-ink"
        : n === 2
          ? "bg-rank2 text-rank-ink"
          : n === 3
            ? "bg-rank3 text-rank-ink"
            : "bg-rank-rest text-rank-rest-ink";
  return (
    <span aria-label={`${n}순위`} className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-caption-md font-bold transition-[background-color] duration-200 motion-reduce:transition-none ${style}`}>
      {n}
    </span>
  );
}

/** 카드 밖의 AI 종합 안내(Light Gray Fill + Sparkle) */
export function SummaryNote({ lines }: { lines: string[] }) {
  return (
    <div className="flex items-start gap-1 rounded-xl bg-chip px-4 py-3">
      <AssetIcon name="icon_ai_sparkle" size={16} className="mt-px" />
      <ul className={`min-w-0 text-secondary ${NOTE_TEXT}`}>
        {lines.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * 우선순위 한 줄. 미완료 카드 전체를 눌러 고르고(제목 버튼의 덮개), 체크박스는 그 위에서 따로 동작한다.
 * 활성화(`active`)되면 Blue 100 카드와 추천 이유가 함께 열린다. 온보딩 미리보기도 이 컴포넌트를 쓴다.
 * 구분선은 border가 아닌 가상 요소다: border를 켜고 끄면 전환 중 기본색(본문색)이 선으로 번쩍인다.
 */
export function RankItem({
  rank,
  task,
  project,
  today,
  nowTime,
  active,
  divider,
  reason,
  onToggle,
  check,
}: {
  rank: number;
  task: Task;
  project?: string | null;
  today: string;
  nowTime: string;
  active: boolean;
  divider: boolean;
  reason: string;
  onToggle?: () => void;
  check: React.ReactNode;
}) {
  const done = task.isCompleted;
  const title = `block text-body-lg font-semibold ${done ? "text-faint line-through" : "text-ink"}`;
  return (
    <li
      data-rank-item
      data-active={active || undefined}
      className={`relative flex items-start gap-2 rounded-2xl px-3 py-4 transition-[background-color] duration-200 motion-reduce:transition-none ${active ? "bg-rank-focus" : "bg-transparent"} ${
        divider ? "before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-line" : ""
      }`}
    >
      <RankCircle n={rank} done={done} onFocus={active} />
      <div className="min-w-0 flex-1">
        {done ? (
          <p className={title}>{task.title}</p>
        ) : (
          <button type="button" aria-expanded={active} onClick={onToggle} className="block w-full text-left after:absolute after:inset-0 after:rounded-2xl after:content-['']">
            <span className={title}>{task.title}</span>
          </button>
        )}
        {project && <p className="text-caption-sm text-subtle">{project}</p>}
        <ConditionChips task={task} today={today} nowTime={nowTime} tone={active ? "white" : "strong"} />
        {reason && (
          <div className={`grid transition-[grid-template-rows,visibility] duration-200 motion-reduce:transition-none ${active ? "visible grid-rows-[1fr]" : "invisible grid-rows-[0fr]"}`}>
            <div className="min-h-0 overflow-hidden">
              <p data-reason className="pt-2 text-caption-md text-secondary">
                {reason}
              </p>
            </div>
          </div>
        )}
      </div>
      <div className="relative z-10">{check}</div>
    </li>
  );
}

/** 추천 결과 화면. 기본 할 일 목록을 같은 자리에서 대체한다 */
export function RecommendResult({
  rec,
  stale,
  dayTasks,
  projects,
  selected,
  today,
  nowTime,
  notice,
  onRetry,
  choice,
  onChoice,
}: {
  rec: StoredRecommendation | null;
  stale: boolean;
  dayTasks: Task[];
  projects: Project[];
  selected: string;
  today: string;
  nowTime: string;
  notice: PanelNotice | null;
  onRetry: () => void;
  /** 사용자가 고른 항목(화면을 다시 그려도 유지되도록 상위가 보관한다) */
  choice: ActiveChoice;
  onChoice: (choice: ActiveChoice) => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // 로딩을 보이려고 내려간 화면에서 결과 제목이 헤더 뒤에 남지 않게 한다(이미 보이면 움직이지 않는다)
  // 본문을 중괄호로 감싼다: 최신 브라우저의 scrollIntoView는 Promise를 돌려주는데, effect가 그것을 반환하면 화면이 사라질 때 앱이 죽는다
  useEffect(() => {
    heading.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const taskById = new Map(dayTasks.map((t) => [t.id, t]));
  const projectById = new Map(projects.map((p) => [p.id, p]));
  const ranked = rec ? rec.taskRankings.filter((r) => taskById.has(r.taskId)) : [];
  const title = selected === today ? "오늘의 우선순위" : `${formatMonthDay(selected)}의 우선순위`;
  // 펼침과 하늘색 카드는 같은 값(activeId) 하나로만 정한다. 순위·정렬·그래프는 이 선택과 무관하다
  const { activeId, choice: nextChoice } = resolveActive(choice, ranked.filter((r) => !taskById.get(r.taskId)!.isCompleted).map((r) => r.taskId));
  useLayoutEffect(() => {
    if (nextChoice !== choice) onChoice(nextChoice); // 자동으로 옮겨 간 항목도 '현재 선택'으로 남긴다
  }, [nextChoice, choice, onChoice]);
  const expired = rec ? expiredSince(rec, dayTasks, new Date(`${today}T${nowTime}:00`)) : new Set<string>();
  const summary = !rec
    ? []
    : rec.recommendationType === "basic"
      ? ["마감·중요도·소요시간을 기준으로 실행 순서를 정리했어요.", ...currentNotes(rec.warnings, rec.taskRankings, dayTasks, expired)]
      : currentNotes(fitNote(rec.warnings), rec.taskRankings, dayTasks, expired); // 이전에 저장한 긴 안내도 같은 한도로 보여준다

  return (
    <section aria-labelledby="rec-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 ref={heading} id="rec-title" className="scroll-mt-20 text-head-sm font-bold">
          {title}
        </h2>
        {rec && <TypeBadge type={rec.recommendationType} />}
      </div>

      {rec && ranked.length > 0 && (
        <div className="mb-1 mt-2">
          <TimeAllocation minutes={rec.availableMinutes} segments={allocationSegments(rec)} />
        </div>
      )}

      {rec?.recommendationType === "basic" && rec.userContext && <p className="-mt-1 text-caption-md text-subtle">{CONTEXT_NOT_APPLIED}</p>}

      {notice && (
        <div role="alert" className="flex items-start justify-between gap-2 rounded-xl bg-danger-soft px-4 py-3 text-caption-md text-danger-ink">
          <p>{notice.message}</p>
          {notice.canRetry && (
            <button type="button" onClick={onRetry} className="-my-3 min-h-11 shrink-0 px-1.5 font-bold underline underline-offset-2">
              다시 시도
            </button>
          )}
        </div>
      )}

      {stale && (
        <div role="status" className={`flex items-start gap-1.5 rounded-xl bg-danger-soft px-4 py-3 text-stale ${NOTE_TEXT}`}>
          <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-stale" />
          <p>{STALE_MESSAGE}</p>
        </div>
      )}

      {ranked.length === 0 ? (
        <EmptyState icon="done" title="추천할 할 일이 없어요" description="새로운 할 일을 추가하면 우선순위를 추천해 드릴게요." />
      ) : (
        <ol>
          {ranked.map((r, i) => {
            const task = taskById.get(r.taskId)!;
            const active = r.taskId === activeId;
            // 구분선은 흰 항목 사이에만 둔다(활성화 카드의 위·아래에는 없다)
            const divider = i > 0 && !active && ranked[i - 1].taskId !== activeId;
            return (
              <RankItem
                key={r.taskId}
                rank={r.rank}
                task={task}
                project={task.projectId ? (projectById.get(task.projectId)?.name ?? null) : null}
                today={today}
                nowTime={nowTime}
                active={active}
                divider={divider}
                reason={expired.has(r.taskId) ? EXPIRED_REASON : r.reason}
                onToggle={() => onChoice(active ? null : r.taskId)}
                check={<CompleteCheck task={task} source="recommendation" onActive={active} />}
              />
            );
          })}
        </ol>
      )}

      {/* 마지막 카드의 아래 패딩(16px)이 조건 칩과의 간격이라 section의 gap을 상쇄한다. 마지막 카드가 펼쳐져 있으면 하늘색 면이 붙지 않게 gap을 유지한다 */}
      {summary.length > 0 && (
        <div className={ranked.length > 0 && ranked[ranked.length - 1].taskId !== activeId ? "-mt-3" : undefined}>
          <SummaryNote lines={stale ? ["아래 안내는 변경 전 추천 기준이라 최신 정보가 아니에요.", ...summary] : summary} />
        </div>
      )}

      {rec && rec.projectRankings.some((r) => projectById.has(r.projectId)) && (
        <details className="rounded-2xl border border-line bg-white p-4">
          <summary className="cursor-pointer text-body-md font-semibold">프로젝트별 우선순위</summary>
          <ol className="mt-1 divide-y divide-line">
            {rec.projectRankings
              .filter((r) => projectById.has(r.projectId))
              .map((r) => (
                <li key={r.projectId} className="flex items-start gap-2 py-3">
                  <RankCircle n={r.rank} done={false} />
                  <div className="min-w-0 flex-1">
                    <p className="text-body-md font-medium">{projectById.get(r.projectId)!.name}</p>
                    <p className="mt-0.5 text-caption-md text-subtle">{r.reason}</p>
                  </div>
                </li>
              ))}
          </ol>
        </details>
      )}
    </section>
  );
}

/**
 * 하단 고정 CTA(52px, r12, 좌우 20 · 상 16 · 하 12 · 간격 8 + Safe Area).
 * 버튼이 2개면 왼쪽 보조는 시트와 같은 고정 너비(`SECONDARY_CTA`), 오른쪽 주 버튼이 나머지를 채운다.
 */
/** 꼬리 끝과 안내 대상 버튼 윗면 사이의 시각적 간격(px) */
const TIP_GAP = 4;
/** 말풍선 본체가 하단 영역 가장자리에서 떨어져야 하는 최소 거리(px) */
const EDGE_MARGIN = 8;

/**
 * 안내 대상 버튼(`anchorRef`) 중앙을 가리키는 추천 안내 말풍선. 하단 영역(`barRef`) 안에서 위치를 계산한다.
 * 본체는 버튼 중앙에 두되 좌우가 잘리면 안쪽으로 밀고, 꼬리는 항상 버튼 중앙을 가리킨다.
 * 세로는 컴포넌트 프레임이 아니라 실제 꼬리 끝이 버튼 윗면에서 `TIP_GAP`만큼 떨어지도록 맞춘다.
 */
function CtaTooltip({
  id,
  anchorRef,
  barRef,
  children,
}: {
  id: string;
  anchorRef: React.RefObject<HTMLElement | null>;
  barRef: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}) {
  const elRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; tailFromRight: number } | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const bar = barRef.current;
      const anchor = anchorRef.current;
      const el = elRef.current;
      if (!bar || !anchor || !el) return;
      const b = bar.getBoundingClientRect();
      const a = anchor.getBoundingClientRect();
      const w = el.offsetWidth;
      const cx = a.left + a.width / 2 - b.left;
      const left = Math.max(EDGE_MARGIN, Math.min(cx - w / 2, b.width - EDGE_MARGIN - w));
      const next = { left, top: a.top - b.top + TAIL_TIP_INSET - TIP_GAP, tailFromRight: left + w - cx };
      setPos((prev) => (prev && prev.left === next.left && prev.top === next.top && prev.tailFromRight === next.tailFromRight ? prev : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    for (const node of [barRef.current, anchorRef.current, elRef.current]) if (node) ro.observe(node);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [anchorRef, barRef, children]);
  return (
    <div
      ref={elRef}
      id={id}
      role="tooltip"
      data-cta-tooltip
      className="pointer-events-none absolute w-max max-w-64 -translate-y-full select-none"
      style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? "visible" : "hidden" }}
    >
      <Bubble tailFromRight={pos?.tailFromRight}>{children}</Bubble>
    </div>
  );
}

// 그림자는 화면보다 넓은 가상 요소에 그린 뒤 화면 폭에서 잘라낸다.
// 양끝까지 농도가 같고 좌우·하단으로는 번지지 않는다. 막대 위의 말풍선·토스트는 잘리지 않는다.
const BAR_SHADOW =
  "before:pointer-events-none before:absolute before:-inset-x-6 before:inset-y-0 before:-z-10 before:shadow-[0_0_12px_rgba(0,0,0,0.12)] before:[clip-path:inset(-24px_24px_0)]";

export function BottomActionBar({
  hasRec,
  showingRec,
  canRecommend,
  loading,
  notice,
  hint,
  onRecommend,
  onShowList,
  onShowRec,
  toast,
}: {
  /** 완료 축하 토스트(없으면 null) */
  toast?: React.ReactNode;
  hasRec: boolean;
  showingRec: boolean;
  canRecommend: boolean;
  loading: boolean;
  /** 목록 화면에서만 오류 안내를 버튼 위에 보인다 */
  notice: PanelNotice | null;
  /** 추천 버튼이 꺼진 이유. 있으면 버튼 위에 안내 말풍선을 띄운다 */
  hint: string | null;
  onRecommend: () => void;
  onShowList: () => void;
  onShowRec: () => void;
}) {
  const scrollable = useScrollable();
  const barRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<HTMLDivElement>(null);
  // 오류 안내가 같은 자리에 있으면 겹치지 않도록 말풍선은 띄우지 않는다
  // 완료 축하 토스트가 떠 있는 동안에도 겹치지 않도록 말풍선은 숨긴다
  const tooltip = !canRecommend && !loading && !notice && !toast ? hint : null;
  const secondary = loading ? null : showingRec ? { label: "할 일 목록", onClick: onShowList } : hasRec ? { label: "추천 결과", onClick: onShowRec } : null;
  return (
    <div
      ref={barRef}
      data-bottom-bar
      className={`fixed bottom-0 left-1/2 z-30 w-full max-w-[480px] -translate-x-1/2 bg-white px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-4 ${scrollable ? BAR_SHADOW : ""}`}
    >
      {toast}
      {notice && !loading && (
        <div role="alert" className="mb-2 flex items-start justify-between gap-2 rounded-xl bg-danger-soft px-4 py-3 text-caption-md text-danger-ink">
          <p>{notice.message}</p>
          {notice.canRetry && (
            <button type="button" onClick={onRecommend} className="-my-3 min-h-11 shrink-0 px-1.5 font-bold underline underline-offset-2">
              다시 시도
            </button>
          )}
        </div>
      )}
      <div className="flex gap-2">
        {secondary && (
          <Button variant="tertiary" size="large" onClick={secondary.onClick} className={SECONDARY_CTA}>
            {secondary.label}
          </Button>
        )}
        <div ref={targetRef} className="flex min-w-0 flex-1">
          <Button
            size="large"
            iconRight={hasRec && !loading ? <ResetIcon /> : undefined}
            onClick={onRecommend}
            disabled={!canRecommend}
            aria-busy={loading}
            aria-describedby={tooltip ? "recommend-tooltip" : undefined}
            // 좁은 화면에서도 라벨이 잘리지 않게 좌우 패딩을 줄인다(너비가 정해져 있어 모양은 같다)
            className="w-full px-5!"
          >
            {loading ? "분석 중" : hasRec ? "다시 추천받기" : "우선순위 추천받기"}
          </Button>
        </div>
      </div>
      {tooltip && (
        <CtaTooltip id="recommend-tooltip" anchorRef={targetRef} barRef={barRef}>
          {tooltip}
        </CtaTooltip>
      )}
    </div>
  );
}
