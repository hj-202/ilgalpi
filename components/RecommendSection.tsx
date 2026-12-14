"use client";

import { useEffect, useRef, useState } from "react";
import { useScrollable } from "@/hooks/useScrollable";
import { formatMonthDay } from "@/lib/date";
import { fitNote } from "@/lib/recommend/overview";
import type { Project, StoredRecommendation, Task } from "@/lib/types";
import Button from "./Button";
import { AssetIcon, ResetIcon } from "./icons";
import { CompleteCheck, ConditionChips } from "./TaskItem";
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
  const style = type === "ai" ? "bg-highlight text-highlight-ink" : "bg-chip text-secondary";
  return <span className={`whitespace-nowrap rounded-full px-3 py-0.5 text-caption-md font-medium ${style}`}>{type === "ai" ? "AI 추천" : "기본 추천"}</span>;
}

/** 1순위 Teal 600 + 흰 숫자 / 2순위 Teal 200 / 3순위 Teal 100 / 4순위 이상 Gray. 완료 항목은 순위 숫자를 유지하고 뉴트럴로 */
export function RankCircle({ n, done }: { n: number; done: boolean }) {
  const style = done
    ? "bg-chip text-subtle"
    : n === 1
      ? "bg-rank1 text-white"
      : n === 2
        ? "bg-rank2 text-rank-ink"
        : n === 3
          ? "bg-rank3 text-rank-ink"
          : "bg-rank-rest text-rank-rest-ink";
  return (
    <span aria-label={`${n}순위`} className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-caption-md font-bold ${style}`}>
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
}) {
  const taskById = new Map(dayTasks.map((t) => [t.id, t]));
  const projectById = new Map(projects.map((p) => [p.id, p]));
  const ranked = rec ? rec.taskRankings.filter((r) => taskById.has(r.taskId)) : [];
  const title = selected === today ? "오늘의 우선순위" : `${formatMonthDay(selected)}의 우선순위`;
  const summary = !rec
    ? []
    : rec.recommendationType === "basic"
      ? ["마감·중요도·소요시간을 기준으로 실행 순서를 정리했어요.", ...(rec.userContext ? [CONTEXT_NOT_APPLIED] : []), ...rec.warnings]
      : fitNote(rec.warnings); // 이전에 저장한 긴 안내도 같은 한도로 보여준다

  return (
    <section aria-labelledby="rec-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="rec-title" className="text-head-sm font-bold">
          {title}
        </h2>
        {rec && <TypeBadge type={rec.recommendationType} />}
      </div>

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
        <div className="rounded-2xl border border-line bg-white p-4">
          <ol className="divide-y divide-line">
            {ranked.map((r) => {
              const t = taskById.get(r.taskId)!;
              const project = t.projectId ? projectById.get(t.projectId) : null;
              return (
                <li key={r.taskId} className="flex items-start gap-2 py-4 first:pt-0 last:pb-0">
                  <RankCircle n={r.rank} done={t.isCompleted} />
                  <div className="min-w-0 flex-1">
                    <p className={`text-body-lg font-semibold ${t.isCompleted ? "text-faint line-through" : "text-ink"}`}>{t.title}</p>
                    {project && <p className="text-caption-sm text-subtle">{project.name}</p>}
                    <ConditionChips task={t} today={today} nowTime={nowTime} tone="strong" />
                    <p className={`mt-2 text-caption-md ${t.isCompleted ? "text-faint" : "text-subtle"}`}>{r.reason}</p>
                  </div>
                  <CompleteCheck task={t} source="recommendation" />
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {summary.length > 0 && <SummaryNote lines={stale ? ["아래 안내는 변경 전 추천 기준이라 최신 정보가 아니에요.", ...summary] : summary} />}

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
 * 버튼이 2개면 왼쪽 보조 113 : 오른쪽 주 232(시안 비율).
 */
/**
 * 추천 버튼 위 안내 말풍선(Figma `Tooltip/Tooltip` 242:18527 프레임).
 * 좌우 12 · 상하 8 · r8 · 14/19.6 Medium · 자간 0 · Gray 50, 꼬리 17.887×5.927(영역 높이 8), 버튼 상단에 간격 0으로 붙는다.
 * 배경은 시안 레이어 그대로 Teal 800 88% 위에 Primary/Normal(#0066FF) 5% + 배경 흐림 32px. 아래 화면의 터치는 가로채지 않는다.
 */
const TOOLTIP_FILL = "bg-teal-800/88 bg-linear-to-b from-[#0066ff]/5 to-[#0066ff]/5 backdrop-blur-[32px]";

/** Figma 꼬리(`Arrow`, 17.887×5.927) 아랫변 윤곽. 오른쪽 위 모서리(17.887,0)에서 시작해 왼쪽 위 모서리(0,0)로 끝난다 */
const TAIL_PATH =
  "C16.8045 0 16.2631 0 15.7602 0.133056 C15.3146 0.250961 14.8927 0.445007 14.5132 0.706626 C14.0848 1.00186 13.7325 1.41289 13.0279 2.23493 L11.3732 4.16544 C10.5362 5.14193 10.1177 5.63017 9.61973 5.80906 C9.18264 5.96607 8.70453 5.96607 8.26744 5.80906 C7.76944 5.63017 7.35095 5.14193 6.51397 4.16545 L4.85924 2.23494 C4.15463 1.41289 3.80232 1.00187 3.37402 0.706626 C2.99448 0.445007 2.57258 0.250961 2.12695 0.133056 C1.62405 0 1.0827 0 0 0";
const TAIL_W = 17.8872;
const TAIL_BOX_H = 8; // 꼬리 영역 높이(꼬리 5.927 + 아래 여백)

/** 꼬리 윤곽 좌표를 (dx, dy)만큼 옮긴다(숫자 쌍은 x, y 순서) */
function shiftTail(d: string, dx: number, dy: number): string {
  let i = 0;
  return d.replace(/-?\d+(?:\.\d+)?/g, (n) => String(+(Number(n) + (i++ % 2 === 0 ? dx : dy)).toFixed(4)));
}

/** 캡슐(w×h)과 아래 가운데 꼬리를 하나로 이은 외곽선. 본체와 꼬리 사이에 이음매가 없다 */
export function tooltipPath(w: number, h: number): string {
  const r = h / 2;
  const tx = w / 2 - TAIL_W / 2;
  return `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${+(tx + TAIL_W).toFixed(4)}${shiftTail(TAIL_PATH, tx, h)}H${r}A${r} ${r} 0 0 1 ${r} 0Z`;
}

/**
 * 하단 CTA 영역 가운데에서 버튼 줄 바로 위(`top-4` = 영역 위 패딩 16px)에 놓이는 캡슐 말풍선.
 * 반투명 배경·블러는 요소 하나에 한 번만 적용하고, 본체+꼬리를 이은 SVG 경로를 마스크로 써서 한 덩어리로 그린다
 * (두 레이어를 겹칠 때 생기는 경계선·색 겹침이 없다). 크기는 렌더된 요소를 측정해 경로를 만든다.
 */
function CtaTooltip({ id, children }: { id: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize((prev) => (prev && prev.w === r.width && prev.h === r.height ? prev : { w: r.width, h: r.height }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const mask = size
    ? `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${size.w}' height='${size.h}' viewBox='0 0 ${size.w} ${size.h}'><path d='${tooltipPath(size.w, size.h - TAIL_BOX_H)}'/></svg>`)}")`
    : undefined;
  return (
    <div id={id} role="tooltip" className="pointer-events-none absolute left-1/2 top-4 w-max max-w-64 -translate-x-1/2 -translate-y-full select-none">
      <div
        ref={ref}
        className={`min-w-16 px-4 pb-4 pt-2 text-center text-body-md font-medium tracking-[0em] text-gray-50 ${TOOLTIP_FILL}`}
        style={{
          visibility: size ? "visible" : "hidden",
          maskImage: mask,
          WebkitMaskImage: mask,
          maskSize: size ? `${size.w}px ${size.h}px` : undefined,
          WebkitMaskSize: size ? `${size.w}px ${size.h}px` : undefined,
          maskRepeat: "no-repeat",
          WebkitMaskRepeat: "no-repeat",
        }}
      >
        {children}
      </div>
    </div>
  );
}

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
  // 오류 안내가 같은 자리에 있으면 겹치지 않도록 말풍선은 띄우지 않는다
  // 완료 축하 토스트가 떠 있는 동안에도 겹치지 않도록 말풍선은 숨긴다
  const tooltip = !canRecommend && !loading && !notice && !toast ? hint : null;
  const secondary = loading ? null : showingRec ? { label: "할 일 목록", onClick: onShowList } : hasRec ? { label: "추천 결과", onClick: onShowRec } : null;
  return (
    <div
      data-bottom-bar
      className={`fixed bottom-0 left-1/2 z-30 w-full max-w-[480px] -translate-x-1/2 bg-white px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-4 ${scrollable ? "shadow-[0_0_6px_rgba(0,0,0,0.12)]" : ""}`}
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
          <Button variant="tertiary" size="large" onClick={secondary.onClick} className="min-w-0 flex-[113] px-5!">
            {secondary.label}
          </Button>
        )}
        <div className="flex min-w-0 flex-[232]">
          <Button
            size="large"
            iconRight={hasRec && !loading ? <ResetIcon /> : undefined}
            onClick={onRecommend}
            disabled={!canRecommend}
            aria-busy={loading}
            aria-describedby={tooltip ? "recommend-tooltip" : undefined}
            // 두 버튼의 너비 비율을 유지하도록 좌우 패딩을 같게 둔다(너비가 정해져 있어 모양은 같다)
            className="w-full px-5!"
          >
            {loading ? "분석 중" : hasRec ? "다시 추천받기" : "우선순위 추천받기"}
          </Button>
        </div>
      </div>
      {tooltip && <CtaTooltip id="recommend-tooltip">{tooltip}</CtaTooltip>}
    </div>
  );
}
