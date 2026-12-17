"use client";

import { useEffect, useState } from "react";
import { todayLocal } from "@/lib/date";
import { countDueSoon, deadlineSoonText } from "@/lib/deadlineSoon";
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

/**
 * 마감 임박 안내(홈, 캘린더 아래·오늘의 할 일 위). 오늘을 보고 있을 때만, 해당 할 일이 있을 때만 보인다.
 * 단순 공지(이동·닫기 없음). 할 일 변경과 시간 경과에 따라 문구의 개수가 바로 바뀐다.
 */
export default function DeadlineBanner({ tasks, selected }: { tasks: readonly Task[]; selected: string }) {
  const now = useMinuteClock();
  if (selected !== todayLocal(now)) return null;
  const count = countDueSoon(tasks, now);
  if (count <= 0) return null;
  return (
    <p role="status" className="-my-2 rounded-xl bg-highlight px-4 py-3 text-body-md text-highlight-ink">
      {deadlineSoonText(count)}
    </p>
  );
}
