import type { AppState } from "./types";

/** 사용자가 해당 날짜에 설정한 작업 가능 시간(분). 설정한 적이 없으면 null(미선택) */
export function availableFor(app: AppState, date: string): number | null {
  return app.dailyAvailableMinutes[date] ?? null;
}

/** 해당 날짜의 '추가 상황'. 입력한 적이 없으면 그 날짜 추천에 썼던 값, 그것도 없으면 빈 문자열 */
export function contextFor(app: AppState, date: string): string {
  const draft = app.dailyContext?.[date];
  return typeof draft === "string" ? draft : (app.recommendations[date]?.userContext ?? "");
}

/**
 * 저장된 추천의 변경 여부를 판정할 때 비교하는 값. 날짜별 값이 없으면 이전 기본값으로 비교해,
 * 기본값으로 만들어 둔 기존 추천이 갑자기 '변경됨'이 되지 않게 한다. 화면 표시·추천 요청에는 쓰지 않는다.
 */
export function staleBaselineFor(app: AppState, date: string): number {
  return app.dailyAvailableMinutes[date] ?? app.preferences.availableMinutes;
}
