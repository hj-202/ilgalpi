/*
 * 프로필 안내 툴팁("나의 기록을 확인해 보세요")의 노출 정책. 체험단 운영 종료 후에는 아래 PROFILE_HINT_POLICY 한 줄만 바꾸면 된다.
 *
 *  - "session": 새로운 접속 세션마다 1회(로그인·비로그인 모두). 나의 기록 방문 여부와 무관하다.
 *      세션 = 브라우저 탭의 sessionStorage 기록. 탭·브라우저를 닫으면 사라지고, 새로고침·화면 이동·홈 복귀로는 유지된다.
 *      브라우저의 세션 복원(탭 다시 열기, 재시작 후 이어서 열기)은 sessionStorage를 되살릴 수 있어서,
 *      마지막으로 홈을 본 뒤 idleMs 넘게 지났다면 새 세션으로 본다.
 *  - "daily-until-visited": 하루 1회, 나의 기록을 방문하면 더는 노출하지 않는다(이전 정책).
 */
export type ProfileHintPolicy = { mode: "session"; idleMs: number } | { mode: "daily-until-visited" };

export const PROFILE_HINT_POLICY: ProfileHintPolicy = { mode: "session", idleMs: 30 * 60 * 1000 };

export interface HintContext {
  now: number;
  /** 사용자 로컬 날짜 YYYY-MM-DD */
  today: string;
  /** 나의 기록 방문 기록(localStorage 별도 키) */
  visited: boolean;
  /** 마지막 노출 날짜(localStorage 별도 키) */
  shownDate: string | null;
  /** 이 탭 세션의 기록: 마지막 노출 시각, 마지막으로 홈을 본 시각(없으면 아직 이 세션에서 본 적 없음) */
  session: { shownAt: number; seenAt: number } | null;
}

/** 이 접속 세션이 아직 유효한가(같은 세션이면 반복 노출하지 않는다) */
export function sessionActive(session: HintContext["session"], now: number, idleMs: number): boolean {
  return !!session && now - session.seenAt <= idleMs;
}

export function shouldShowProfileHint(policy: ProfileHintPolicy, ctx: HintContext): boolean {
  if (policy.mode === "daily-until-visited") return !ctx.visited && ctx.shownDate !== ctx.today;
  return !sessionActive(ctx.session, ctx.now, policy.idleMs);
}

export const HINT_NEED_TWO = "할 일 2개부터 추천받을 수 있어요";
export const HINT_LAST_ONE = "이제 마지막 할 일만 남았어요";
export const HINT_PICK_TIME = "나에게 주어진 시간을 선택해 주세요";

/**
 * 하단 추천 버튼이 꺼진 이유 안내(말풍선 문구). 안내가 필요 없으면 null.
 * - 미완료 2개 이상: 시간을 고르지 않았을 때만 시간 안내
 * - 미완료 1개: 완료한 일이 있으면 '마지막 할 일', 없으면 '2개부터'
 * - 미완료 0개: 등록된 할 일을 모두 완료했으면 안내 없음, 할 일이 없으면 '2개부터'
 * 추천 결과 화면에서는 새 안내를 만들지 않는다(할 일이 2개 미만으로 등록된 기존 경우만 유지).
 */
export function recommendDisabledHint(s: {
  canRecommend: boolean;
  busy: boolean;
  tooMany: boolean;
  timeOk: boolean;
  total: number;
  incomplete: number;
  showingRec: boolean;
}): string | null {
  if (s.canRecommend || s.busy || s.tooMany) return null;
  if (s.incomplete >= 2) return s.timeOk ? null : HINT_PICK_TIME;
  if (s.showingRec) return s.total < 2 ? HINT_NEED_TWO : null;
  const done = s.total - s.incomplete;
  if (s.total === 0) return HINT_NEED_TWO;
  if (s.incomplete === 0) return null; // 모두 완료
  return done > 0 ? HINT_LAST_ONE : HINT_NEED_TWO;
}
