"use client";

import { useEffect, useState } from "react";
import { trackDeadlineBannerShown } from "@/lib/analytics";
import { todayLocal } from "@/lib/date";
import { countDueSoon, deadlineSoonParts } from "@/lib/deadlineSoon";
import type { Task } from "@/lib/types";

/** 분이 바뀔 때마다 갱신되는 현재 시각(서버 호출 없음). 탭이 다시 보이면 즉시 맞춘다 */
function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(new Date());
      timer = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50); // 다음 분 경계 직후
    };
    timer = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
    const onVisible = () => {
      if (document.visibilityState === "visible") setNow(new Date());
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, []);
  return now;
}

/** 20px Fill 시계 아이콘. 색은 현재 글자색(진한 Yellow 토큰)을 따르고 시침·분침은 배너 배경색으로 비워 보이게 한다 */
function ClockFillIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden className="shrink-0 text-highlight-ink">
      <circle cx="10" cy="10" r="10" fill="currentColor" />
      <path d="M10 5.2V10.2L13.4 12.2" stroke="var(--color-highlight)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * 마감 임박 안내(홈, 캘린더 아래·오늘의 할 일 위). 오늘을 보고 있을 때만, 해당 할 일이 있을 때만 보인다.
 * 단순 공지(이동·닫기 없음). 할 일 변경과 시간 경과에 따라 문구의 개수가 바로 바뀐다.
 */
export default function DeadlineBanner({ tasks, selected }: { tasks: readonly Task[]; selected: string }) {
  const now = useMinuteClock();
  const today = todayLocal(now);
  const visible = selected === today && countDueSoon(tasks, now) > 0;
  useEffect(() => {
    if (visible) trackDeadlineBannerShown(today);
  }, [visible, today]);
  if (!visible) return null;
  const count = countDueSoon(tasks, now);
  const [before, num, after] = deadlineSoonParts(count);
  return (
    <div role="status" data-deadline-banner className="-mt-2 -mb-4 flex items-center gap-2 rounded-xl bg-highlight px-4 py-3">
      <ClockFillIcon />
      <p className="text-body-md font-normal text-ink">
        {before}
        <strong className="font-semibold">{num}</strong>
        {after}
      </p>
    </div>
  );
}
