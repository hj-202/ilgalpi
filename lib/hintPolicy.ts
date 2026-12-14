/*
 * 프로필 안내 툴팁("나의 기록을 확인해 보세요")의 노출 정책. 체험단 운영 종료 후에는 아래 PROFILE_HINT_POLICY 한 줄만 바꾸면 된다.
 *
 *  - "session": 새로운 접속 세션마다 1회(로그인·비로그인 모두). 나의 일갈피 방문 여부와 무관하다.
 *      세션 = 브라우저 탭의 sessionStorage 기록. 탭·브라우저를 닫으면 사라지고, 새로고침·화면 이동·홈 복귀로는 유지된다.
 *      브라우저의 세션 복원(탭 다시 열기, 재시작 후 이어서 열기)은 sessionStorage를 되살릴 수 있어서,
 *      마지막으로 홈을 본 뒤 idleMs 넘게 지났다면 새 세션으로 본다.
 *  - "daily-until-visited": 하루 1회, 나의 일갈피를 방문하면 더는 노출하지 않는다(이전 정책).
 */
export type ProfileHintPolicy = { mode: "session"; idleMs: number } | { mode: "daily-until-visited" };

export const PROFILE_HINT_POLICY: ProfileHintPolicy = { mode: "session", idleMs: 30 * 60 * 1000 };

export interface HintContext {
  now: number;
  /** 사용자 로컬 날짜 YYYY-MM-DD */
  today: string;
  /** 나의 일갈피 방문 기록(localStorage 별도 키) */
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
