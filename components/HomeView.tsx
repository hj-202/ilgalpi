"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { setDailyAvailableMinutes, setDailyContext, setRecommendation } from "@/hooks/useAppStore";
import { track, trackPage } from "@/lib/analytics";
import { availableFor, contextFor, staleBaselineFor } from "@/lib/availability";
import { MAX_AI_TASKS } from "@/lib/constants";
import { nowTimeLocal } from "@/lib/date";
import { dayWhen } from "@/lib/progress";
import { isRecommendationStale } from "@/lib/fingerprint";
import { recommendDisabledHint } from "@/lib/hintPolicy";
import { ERROR_MESSAGES } from "@/lib/messages";
import { basicRecommend } from "@/lib/recommend/basic";
import { executeRecommend, type FailureSource } from "@/lib/recommend/execute";
import { failureAction, FALLBACK_FAILED_MESSAGE, hasFreshRec } from "@/lib/recommend/failure";
import { buildRecommendRequest, createStoredRecommendation, getActiveProjects, getIncompleteTasks } from "@/lib/recommend/buildRequest";
import type { AppState, RecommendErrorCode, RecommendResponse } from "@/lib/types";
import AddTaskSheet from "./AddTaskSheet";
import AvailableTimePicker from "./AvailableTimePicker";
import Calendar from "./Calendar";
import ContextSection from "./ContextSection";
import DeadlineBanner from "./DeadlineBanner";
import DaySection, { consumeAddRequest } from "./DaySection";
import ProgressCard from "./ProgressCard";
import RecommendLoading from "./RecommendLoading";
import CompletionToast from "./CompletionToast";
import type { ActiveChoice } from "@/lib/recommend/activeItem";
import { BottomActionBar, RecommendResult, type PanelNotice } from "./RecommendSection";

const CLIENT_TIMEOUT_MS = 23_000;
/** 요청 소요 시간 측정용(이벤트 처리 중에만 호출) */
const clock = () => performance.now();

export default function HomeView({
  app,
  today,
  selected,
  onSelect,
  active,
  listToken = 0,
}: {
  app: AppState;
  today: string;
  selected: string;
  onSelect: (ymd: string) => void;
  /** 홈이 화면에 보이는 중인지. 다른 화면에 가려져 있어도 상태는 유지된다 */
  active: boolean;
  /** 값이 바뀌면 보던 추천 결과 화면을 닫고 오늘의 할 일 목록으로 돌아간다(캘린더도 오늘 주로 되돌린다) */
  listToken?: number;
}) {
  const [viewRec, setViewRec] = useState(false);
  // 요청 중인 계획 날짜. 중복 요청 방지(busy)와 로딩 표시(해당 날짜를 보고 있을 때만)에 쓴다
  const [loadingDate, setLoadingDate] = useState<string | null>(null);
  const [notice, setNotice] = useState<PanelNotice | null>(null);
  const [adding, setAdding] = useState(false);
  const [timeReady, setTimeReady] = useState(false);
  const closeAdd = useCallback(() => setAdding(false), []);
  useEffect(() => {
    // 다른 화면의 '할 일 등록하러 가기'로 들어온 경우
    if (active && consumeAddRequest()) setAdding(true); // eslint-disable-line react-hooks/set-state-in-effect
  }, [active]);
  // state 갱신 전 연속 탭도 막는 동기 가드, 그리고 응답 도착 시점의 선택 날짜
  const inFlight = useRef(false);
  const regionRef = useRef<HTMLDivElement>(null);
  const [prevHeight, setPrevHeight] = useState<number | null>(null);
  const selectedRef = useRef(selected);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);
  // 날짜가 바뀌면 이전 날짜의 결과 화면·안내를 닫는다(데이터는 날짜별로 보존)
  const [prevSelected, setPrevSelected] = useState(selected);
  if (prevSelected !== selected) {
    setPrevSelected(selected);
    setViewRec(false);
    setNotice(null);
  }

  const [prevToken, setPrevToken] = useState(listToken);
  if (prevToken !== listToken) {
    setPrevToken(listToken);
    setViewRec(false);
    setNotice(null);
  }

  const busy = loadingDate !== null;
  const loading = loadingDate === selected;
  const nowTime = nowTimeLocal();
  // 추천과 작업 가능 시간은 선택한 날짜 기준이다. 마감 임박도만 실제 오늘 기준으로 판단한다.
  const dayTasks = app.tasks.filter((t) => t.plannedDate === selected);
  const incomplete = getIncompleteTasks(dayTasks);
  const availableMinutes = availableFor(app, selected);
  const userContext = contextFor(app, selected);
  const rec = app.recommendations[selected] ?? null;
  const stale = rec ? isRecommendationStale(rec, dayTasks, staleBaselineFor(app, selected), today, userContext) : false;
  const tooMany = incomplete.length > MAX_AI_TASKS;
  const showingRec = viewRec && rec !== null && !loading;
  // 추천 결과에서 고른 항목. 그 추천(날짜·생성 시각)에만 유효하고, 날짜를 옮기면 버린다
  const recKey = `${selected}|${rec?.generatedAt ?? ""}`;
  const [picked, setPicked] = useState<{ key: string; choice: ActiveChoice }>({ key: "", choice: undefined });
  if (picked.key && !picked.key.startsWith(`${selected}|`)) setPicked({ key: "", choice: undefined });
  const choose = useCallback((choice: ActiveChoice) => setPicked({ key: recKey, choice }), [recKey]);

  // 완료 축하 토스트: 추천 결과 화면에서 '그날의 모든 할 일'이 마지막 하나의 완료로 100%가 된 순간에만 한 번 띄운다.
  // 직전 상태(날짜·완료·전체 개수)를 항상 따라가므로 첫 렌더·새로고침·날짜 이동·화면 재진입·체크 해제에서는 뜨지 않는다.
  const doneNow = dayTasks.filter((t) => t.isCompleted).length;
  const [seen, setSeen] = useState({ date: selected, done: doneNow, total: dayTasks.length });
  const [toast, setToast] = useState<{ id: number; date: string } | null>(null);
  if (seen.date !== selected || seen.done !== doneNow || seen.total !== dayTasks.length) {
    const sameDay = seen.date === selected;
    setSeen({ date: selected, done: doneNow, total: dayTasks.length });
    if (sameDay && showingRec && doneNow > seen.done && dayTasks.length > 0 && doneNow === dayTasks.length) {
      setToast((t) => ({ id: (t?.id ?? 0) + 1, date: selected }));
    }
  }
  // 날짜를 옮기거나 추천 결과 화면을 벗어나면 토스트를 거두고, 돌아와도 다시 띄우지 않는다
  if (toast && (!showingRec || toast.date !== selected)) setToast(null);
  const hideToast = useCallback(() => setToast(null), []);

  // 홈 목록 ↔ 추천 결과 화면 진입. 같은 화면의 재렌더링으로는 중복 기록되지 않는다
  useEffect(() => {
    if (active) trackPage(showingRec ? "recommendation" : "home");
  }, [showingRec, active]);

  /** 조건 기반 추천을 만들어 저장한다. 만들지 못하면 false */
  const storeBasic = (excludedCompletedCount: number, show: boolean): boolean => {
    if (availableMinutes === null) return false;
    try {
      const result = basicRecommend({
        tasks: incomplete,
        projects: getActiveProjects(app.projects, incomplete),
        availableMinutes,
        today,
        planDate: selected,
        nowTime,
      });
      setRecommendation(selected, createStoredRecommendation(result, "basic", { tasks: incomplete, availableMinutes, date: today, userContext, excludedCompletedCount }));
    } catch {
      return false;
    }
    track("Recommendation Viewed", { recommendation_type: "basic", result_source: "new" });
    // 조건 기반 추천이 정상 제공되면 오류 배너는 띄우지 않는다('기본 추천' 배지가 방식을 알려 준다)
    if (show) setViewRec(true);
    return true;
  };

  const runAI = async () => {
    if (availableMinutes === null || incomplete.length < 2 || tooMany || inFlight.current) return;
    inFlight.current = true;
    setPrevHeight(regionRef.current?.offsetHeight ?? null);
    const startedAt = clock();
    const isRetry = rec !== null;
    track("Recommendation Requested", { task_count: incomplete.length, is_retry: isRetry });
    if (userContext.trim()) track("Context Applied");
    const planDate = selected;
    // 완료한 작업은 추천에서 제외된다. 제외한 개수를 추천 결과와 함께 저장해 안내 문구의 기준으로 쓴다
    const excludedCompletedCount = dayTasks.filter((t) => t.isCompleted).length;
    setLoadingDate(planDate);
    setNotice(null);
    if (rec) setViewRec(true);
    let failure: RecommendErrorCode | null = null;
    let source: FailureSource | undefined;
    let meta: { model: string; attempts: number } | null = null;
    try {
      // 요청 생성·전송 중 어떤 예외가 나도 오류 코드로 돌려받는다(생성 실패는 INVALID_REQUEST). 아래 finally가 로딩을 푼다
      const result = await executeRecommend(
        () => buildRecommendRequest({ tasks: dayTasks, projects: app.projects, availableMinutes, today, planDate, nowTime, userContext }),
        async (request) => {
          const res = await fetch("/api/recommend", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(request),
            signal: AbortSignal.timeout(CLIENT_TIMEOUT_MS),
          });
          return (await res.json()) as RecommendResponse;
        },
      );
      if (!result.ok) {
        failure = result.code;
        source = result.source;
      } else {
        const { request, data } = result;
        meta = data.meta;
        // 분석에 실제로 사용한 입력 스냅샷으로 지문을 만든다(분석 중 수정한 작업은 stale로 표시됨)
        setRecommendation(
          planDate,
          createStoredRecommendation(
            data.recommendation,
            "ai",
            { tasks: request.tasks, availableMinutes: request.availableMinutes, date: request.currentDate, userContext: request.userContext, excludedCompletedCount },
            data.meta.model,
          ),
        );
        track("Recommendation Viewed", { recommendation_type: "ai", result_source: "new" });
      }
    } catch {
      // 결과 저장 단계의 예외(기존과 동일하게 네트워크 오류로 분류)
      failure = "NETWORK_ERROR";
    } finally {
      inFlight.current = false;
      setLoadingDate(null);
    }
    // 요청 중 다른 날짜로 옮겼다면 결과는 저장만 하고 현재 화면은 건드리지 않는다
    const show = selectedRef.current === planDate;
    const duration_ms = Math.round(clock() - startedAt);
    if (!failure) {
      track("Recommendation Completed", { outcome: "ai", duration_ms, is_retry: isRetry, model: meta?.model, attempts: meta?.attempts });
      if (show) setViewRec(true);
      return;
    }
    const info = ERROR_MESSAGES[failure];
    const failed = { duration_ms, is_retry: isRetry, error_code: failure, ...(source && { failure_source: source }) };
    const showError = (message: string, canRetry: boolean) => {
      if (show) setNotice({ kind: "error", message, canRetry });
    };
    // 추천 뒤 마감이 지난 결과는 최신이 아니다. 그대로 두면 화면의 '다시 추천받으면 새로 정리해요'가 지켜지지 않는다
    if (failureAction(failure, hasFreshRec(rec, stale, dayTasks, new Date())) === "error") {
      // 입력 오류이거나, 최신 결과가 이미 있어 오류만으로 대체하거나 지우지 않는 경우
      track("Recommendation Completed", { outcome: "error", ...failed });
      showError(info.message, info.canRetry);
    } else if (storeBasic(excludedCompletedCount, show)) {
      track("Recommendation Completed", { outcome: "fallback", ...failed });
    } else {
      // 조건 기반 추천까지 만들지 못한 최종 실패: 오류 안내와 재시도를 제공한다
      track("Recommendation Completed", { outcome: "error", ...failed });
      showError(FALLBACK_FAILED_MESSAGE, true);
    }
  };

  const doneCount = dayTasks.filter((t) => t.isCompleted).length;
  // 새 추천은 미완료 2개 이상이고 작업 가능 시간이 유효할 때만. 저장된 결과 보기는 이 조건과 별개다.
  const timeOk = showingRec ? availableMinutes !== null : timeReady;
  const canRecommend = incomplete.length >= 2 && !tooMany && !busy && timeOk;
  // 버튼이 꺼진 이유를 말풍선으로 알린다(정책: lib/hintPolicy.ts)
  const disabledHint = recommendDisabledHint({ canRecommend, busy, tooMany, timeOk, total: dayTasks.length, incomplete: incomplete.length, showingRec });
  const showList = () => setViewRec(false);
  const showRec = () => {
    if (!rec) return;
    track("Recommendation Viewed", { recommendation_type: rec.recommendationType, result_source: "saved" });
    setViewRec(true);
  };

  return (
    <>
      <div className="flex flex-col gap-8">
        <Calendar key={listToken} tasks={app.tasks} selected={selected} today={today} onSelect={onSelect} />
        <ProgressCard done={doneCount} total={dayTasks.length} when={dayWhen(selected, today)} motionKey={selected} />
        <DeadlineBanner tasks={app.tasks} selected={selected} />

        <div ref={regionRef}>
          {loading ? (
            <RecommendLoading prevHeight={prevHeight} />
          ) : showingRec ? (
            <RecommendResult
              rec={rec}
              stale={stale}
              dayTasks={dayTasks}
              projects={app.projects}
              selected={selected}
              today={today}
              nowTime={nowTime}
              notice={notice}
              onRetry={runAI}
              choice={picked.key === recKey ? picked.choice : undefined}
              onChoice={choose}
            />
          ) : (
            <DaySection
              tasks={app.tasks}
              projects={app.projects}
              allEmpty={app.tasks.length === 0}
              selected={selected}
              today={today}
              nowTime={nowTime}
              onAdd={() => setAdding(true)}
            />
          )}
        </div>

        {/* 추천 결과 화면에서는 결과 상단의 시간 배분 그래프가 적용 시간을 보여준다 */}
        {!showingRec && <AvailableTimePicker key={`time-${selected}`} value={availableMinutes} onChange={(m) => setDailyAvailableMinutes(selected, m)} onReady={setTimeReady} />}

        {/* 선택한 날짜에 할 일이 1개 이상일 때만 보인다(0개면 숨김. 입력해 둔 값은 store에 그대로 남아, 다시 보이면 채워져 있다) */}
        {!showingRec && dayTasks.length > 0 && <ContextSection key={selected} value={userContext} onChange={(text) => setDailyContext(selected, text)} />}

        {tooMany && (
          <p className="text-caption-md text-danger-ink">
            AI 분석은 한 번에 최대 30개까지 가능해요. 완료했거나 필요 없는 작업을 정리해 주세요. (현재 {incomplete.length}개)
          </p>
        )}
      </div>

      <BottomActionBar
        hasRec={rec !== null}
        showingRec={showingRec}
        canRecommend={canRecommend}
        loading={busy}
        notice={showingRec ? null : notice}
        hint={disabledHint}
        onRecommend={runAI}
        onShowList={showList}
        onShowRec={showRec}
        toast={toast ? <CompletionToast key={toast.id} onDone={hideToast} /> : null}
      />
      {adding && <AddTaskSheet plannedDate={selected} today={today} onClose={closeAdd} />}
    </>
  );
}
