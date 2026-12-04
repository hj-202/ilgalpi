"use client";

import { formatMonthDay } from "@/lib/date";
import type { Project, StoredRecommendation, Task } from "@/lib/types";
import { CompleteCheck, ConditionChips } from "./TaskItem";
import { ChevronIcon, EmptyState, InfoIcon, PrimaryButton, ProgressBar, ProgressCount } from "./ui";

export interface PanelNotice {
  kind: "error";
  message: string;
  canRetry: boolean;
}

/** 추천 방식 구분: 실제 Gemini 호출이 성공한 결과만 'AI 추천' */
export function TypeBadge({ type }: { type: StoredRecommendation["recommendationType"] }) {
  return type === "ai" ? (
    <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-caption-sm text-primary-ink-strong">AI 추천</span>
  ) : (
    <span className="rounded-full bg-chip px-2.5 py-0.5 text-caption-sm text-secondary">기본 추천</span>
  );
}

/** 1순위 진한 Teal / 2순위 중간 Teal Tint / 그 외 아주 연한 Teal Tint. 완료 항목은 순위 숫자를 유지하고 뉴트럴로 */
export function RankCircle({ n, done }: { n: number; done: boolean }) {
  const style = done
    ? "bg-chip text-subtle"
    : n === 1
      ? "bg-primary text-white"
      : n === 2
        ? "bg-rank2 text-rank2-ink"
        : "bg-rank-soft text-rank-soft-ink";
  return (
    <span aria-label={`${n}순위`} className={`flex h-[27px] w-[27px] shrink-0 items-center justify-center rounded-full text-caption-sm font-bold ${style}`}>
      {n}
    </span>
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
  onBack,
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
  onBack: () => void;
  onRetry: () => void;
}) {
  const taskById = new Map(dayTasks.map((t) => [t.id, t]));
  const projectById = new Map(projects.map((p) => [p.id, p]));
  const ranked = rec ? rec.taskRankings.filter((r) => taskById.has(r.taskId)) : [];
  // 완료율은 추천 목록이 아니라 해당 날짜의 전체 할 일 기준이다(재추천으로 목록에서 빠진 완료 작업도 포함)
  const doneCount = dayTasks.filter((t) => t.isCompleted).length;
  const title = selected === today ? "오늘의 우선순위" : `${formatMonthDay(selected)}의 우선순위`;
  const allDone = ranked.length > 0 && doneCount === ranked.length;
  // 홈과 같은 기준: 선택한 날짜의 실제 할 일이 1개 이상이고 모두 완료
  const dayAllDone = dayTasks.length > 0 && dayTasks.every((t) => t.isCompleted);

  return (
    <section aria-labelledby="rec-title" className="pb-2 pt-px">
      <div className="mb-2.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="rec-title" className="text-head-sm font-bold">
              {title}
            </h2>
            {rec && <TypeBadge type={rec.recommendationType} />}
          </div>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full border border-primary-border bg-white pl-2.5 pr-3.5 text-caption-sm text-primary-ink hover:bg-primary-soft"
        >
          <ChevronIcon dir="left" size={14} />
          할 일 목록으로
        </button>
      </div>

      {ranked.length > 0 && (
        <div className="mb-3 mt-1">
          <div className="mb-2 flex items-center justify-between gap-2 text-caption-md text-subtle">
            {dayAllDone ? (
              <span className="font-semibold text-primary-ink">{selected === today ? "오늘 할 일을 모두 마쳤어요. 수고했어요!" : "이 날의 할 일을 모두 마쳤어요."}</span>
            ) : (
              <span>{stale ? "이전 추천 순위가 표시되고 있어요" : "완료해도 추천 순서는 유지돼요"}</span>
            )}
            <span>
              <ProgressCount done={doneCount} total={dayTasks.length} />
            </span>
          </div>
          <ProgressBar done={doneCount} total={dayTasks.length} />
          {(rec?.excludedCompletedCount ?? 0) > 0 && !stale && (
            <p className="mt-2 flex items-center gap-1 text-caption-sm text-secondary">
              <InfoIcon />
              완료한 작업을 제외하고 우선순위를 다시 정했어요.
            </p>
          )}
        </div>
      )}

      {notice && (
        <div role={notice.kind === "error" ? "alert" : "status"} className="mb-2.5 flex items-start justify-between gap-2 rounded-[10px] bg-danger-soft px-3 py-2.5 text-caption-sm text-danger-ink">
          <p className="leading-relaxed">{notice.message}</p>
          {notice.canRetry && (
            <button type="button" onClick={onRetry} className="-my-1 shrink-0 px-1.5 py-1.5 font-bold underline underline-offset-2">
              다시 시도
            </button>
          )}
        </div>
      )}

      <div className="rounded-[18px] border border-rec-line bg-rec-bg px-[15px] pb-3.5 pt-3">
        {stale && (
          <p role="status" className="mb-1 rounded-[10px] bg-danger-soft px-3 py-2.5 text-caption-sm text-danger-ink">
            할 일이나 조건이 변경됐어요. 최신 우선순위를 확인하려면 다시 추천받아 주세요.
          </p>
        )}
        {ranked.length === 0 ? (
          <EmptyState className="border-0 bg-transparent" icon="done" title="추천할 할 일이 없어요" description="새로운 할 일을 추가하면 우선순위를 추천해 드릴게요." />
        ) : (
          <ol>
            {ranked.map((r) => {
              const t = taskById.get(r.taskId)!;
              const project = t.projectId ? projectById.get(t.projectId) : null;
              return (
                <li key={r.taskId} className="flex items-start gap-2.5 border-b border-primary-line py-4 last:border-b-0">
                  <RankCircle n={r.rank} done={t.isCompleted} />
                  <div className="min-w-0 flex-1">
                    <p className={`text-body-lg font-bold ${t.isCompleted ? "text-faint line-through" : ""}`}>{t.title}</p>
                    {project && <p className="text-caption-sm text-subtle">{project.name}</p>}
                    <ConditionChips task={t} today={today} nowTime={nowTime} tone="outline" />
                    <p className={`mt-2 flex items-start gap-1.5 text-body-md ${t.isCompleted ? "text-faint" : "text-secondary"}`}>
                      <span aria-hidden className="text-body-lg text-primary">
                        ✧
                      </span>
                      <span>{r.reason}</span>
                    </p>
                  </div>
                  <div className="pt-0.5">
                    <CompleteCheck task={t} source="recommendation" />
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {allDone && (
          <p role="status" className="mt-2 rounded-[10px] bg-white px-3 py-2.5 text-caption-sm font-semibold text-danger-ink">
            모든 추천 항목을 완료했어요! 캘린더의 별 스탬프도 확인해 보세요.
          </p>
        )}
        {rec && rec.recommendationType === "basic" && (
          <p className="mt-3 text-caption-sm text-subtle">마감·중요도·소요시간을 기준으로 실행 순서를 정리했어요.</p>
        )}
        {rec && rec.warnings.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1">
            {rec.warnings.map((w, i) => (
              <li key={i} className="text-caption-sm text-secondary">
                · {w}
              </li>
            ))}
          </ul>
        )}

        {rec && rec.projectRankings.some((r) => projectById.has(r.projectId)) && (
          <details className="mt-4 rounded-2xl border border-primary-line bg-white p-3.5">
            <summary className="cursor-pointer text-body-md font-semibold">프로젝트별 우선순위</summary>
            <ol className="mt-1 divide-y divide-line">
              {rec.projectRankings
                .filter((r) => projectById.has(r.projectId))
                .map((r) => (
                  <li key={r.projectId} className="flex items-start gap-3 py-3">
                    <RankCircle n={r.rank} done={false} />
                    <div className="min-w-0 flex-1">
                      <p className="text-body-md font-medium">{projectById.get(r.projectId)!.name}</p>
                      <p className="mt-0.5 text-caption-sm text-subtle">{r.reason}</p>
                    </div>
                  </li>
                ))}
            </ol>
          </details>
        )}
      </div>
    </section>
  );
}

/** 단일 CTA(`우선순위 추천받기` / `다시 추천받기`)와 오류 안내 */
export function RecommendCta({
  hasRec,
  incompleteCount,
  tooMany,
  loading,
  notice,
  showNotice,
  onRecommend,
}: {
  hasRec: boolean;
  incompleteCount: number;
  tooMany: boolean;
  loading: boolean;
  notice: PanelNotice | null;
  /** 결과 화면이 아닌 목록 화면에서만 오류 안내를 이 자리에 보인다 */
  showNotice: boolean;
  onRecommend: () => void;
}) {
  // 새 추천은 미완료 2개 이상일 때만. 기존 결과 조회는 이 조건과 별개다.
  const canAnalyze = incompleteCount >= 2 && !tooMany && !loading;
  return (
    <div>
      <PrimaryButton
        type="button"
        onClick={onRecommend}
        disabled={!canAnalyze}
        aria-busy={loading}
        className="mt-[17px] flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[13px] text-body-lg font-bold"
      >
        {loading ? "분석 중" : hasRec ? "다시 추천받기 ↻" : "우선순위 추천받기 →"}
      </PrimaryButton>
      {incompleteCount < 2 && (
        <p className="mt-2 text-center text-caption-md text-subtle">
          {incompleteCount === 1 ? "할 일을 1개 더 추가하면 우선순위를 추천받을 수 있어요." : "할 일을 2개 이상 추가하면 추천받을 수 있어요."}
        </p>
      )}
      {tooMany && (
        <p className="mt-2 text-caption-md text-danger-ink">
          AI 분석은 한 번에 최대 30개까지 가능해요. 완료했거나 필요 없는 작업을 정리해 주세요. (현재 {incompleteCount}개)
        </p>
      )}
      {showNotice && notice && !loading && (
        <div role={notice.kind === "error" ? "alert" : "status"} className="mt-3 flex items-start justify-between gap-2 rounded-[10px] bg-danger-soft px-3 py-2.5 text-caption-sm text-danger-ink">
          <p className="leading-relaxed">{notice.message}</p>
          {notice.canRetry && (
            <button type="button" onClick={onRecommend} className="-my-1 shrink-0 px-1.5 py-1.5 font-bold underline underline-offset-2">
              다시 시도
            </button>
          )}
        </div>
      )}
    </div>
  );
}
