/* 달성률 카드의 구간과 문구(Figma MVP v1.1 `프로그레스바_00~04`) */

export type ProgressTier = "start" | "early" | "middle" | "near" | "done";
export type DayWhen = "today" | "future" | "past";

/** 0% 시작 전 / 50% 미만 / 75% 미만 / 100% 미만 / 전체 완료. 반올림하지 않은 비율로 판단한다 */
export function progressTier(done: number, total: number): ProgressTier {
  if (total <= 0 || done <= 0) return "start";
  if (done >= total) return "done";
  const ratio = done / total;
  return ratio < 0.5 ? "early" : ratio < 0.75 ? "middle" : "near";
}

export function dayWhen(date: string, today: string): DayWhen {
  return date === today ? "today" : date > today ? "future" : "past";
}

type Copy = readonly [title: string, sub: string];

/** 오늘: 시안 문구 그대로 */
const TODAY: Record<ProgressTier, Copy> = {
  start: ["오늘도 가볍게 시작해 볼까요?", "지금 필요한 일부터 하나씩 해봐요"],
  early: ["좋은 시작이에요!", "이 흐름 그대로 다음으로 이어가요"],
  middle: ["어느새 절반이나 해냈어요!", "지금 페이스면 아주 충분해요"],
  near: ["거의 다 왔어요!", "조금만 더 하면 오늘도 끝이에요"],
  done: ["오늘 할 일을 모두 끝냈어요!", "이제 마음 편히 쉬어도 좋아요"],
};

/** 앞으로의 날짜: '오늘'이 들어간 문구만 바꾼다 */
const FUTURE: Record<ProgressTier, Copy> = {
  ...TODAY,
  start: ["이날도 가볍게 시작해 볼까요?", TODAY.start[1]],
  near: [TODAY.near[0], "조금만 더 하면 이날도 끝이에요"],
  done: ["이날 할 일을 모두 끝냈어요!", TODAY.done[1]],
};

/** 지난 날짜: 지금 실행을 독려하지 않고 기록을 설명한다 */
const PAST: Record<ProgressTier, Copy> = {
  start: ["이날은 완료한 일이 없어요", "이날 계획했던 일을 확인해 보세요"],
  early: ["첫걸음을 뗀 날이에요", "해낸 일이 기록으로 남았어요"],
  middle: ["절반 이상 해낸 날이에요", "해낸 일이 기록으로 남았어요"],
  near: ["거의 다 해낸 날이에요", "해낸 일이 기록으로 남았어요"],
  done: ["이날 할 일을 모두 끝냈어요!", "차곡차곡 해낸 하루였어요"],
};

export function progressCopy(done: number, total: number, when: DayWhen): Copy {
  return { today: TODAY, future: FUTURE, past: PAST }[when][progressTier(done, total)];
}
