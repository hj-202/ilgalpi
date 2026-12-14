import { describe, expect, it } from "vitest";
import { HINT_DELAY_MS, HINT_FADE_MS, HINT_SHOW_MS } from "@/components/ProfileHint";
import { type HintContext, PROFILE_HINT_POLICY, type ProfileHintPolicy, sessionActive, shouldShowProfileHint } from "@/lib/hintPolicy";

const MIN = 60_000;
const NOW = 1_000_000_000_000;
const ctx = (over: Partial<HintContext> = {}): HintContext => ({ now: NOW, today: "2026-12-15", visited: false, shownDate: null, session: null, ...over });
const SESSION: ProfileHintPolicy = { mode: "session", idleMs: 30 * MIN };

describe("프로필 안내 툴팁: 새로운 접속 세션당 1회", () => {
  it("현재 정책은 세션 기반이다", () => {
    expect(PROFILE_HINT_POLICY.mode).toBe("session");
  });
  it("새 접속 세션(세션 기록 없음)이면 노출 — 로그인 여부와 무관", () => {
    expect(shouldShowProfileHint(SESSION, ctx())).toBe(true);
  });
  it("나의 일갈피 방문 여부와 오늘 노출 여부는 더 이상 영향을 주지 않는다", () => {
    expect(shouldShowProfileHint(SESSION, ctx({ visited: true }))).toBe(true);
    expect(shouldShowProfileHint(SESSION, ctx({ shownDate: "2026-12-15" }))).toBe(true);
    expect(shouldShowProfileHint(SESSION, ctx({ visited: true, shownDate: "2026-12-15" }))).toBe(true);
  });
  it("같은 세션(새로고침·화면 이동·홈 복귀)에서는 다시 노출하지 않는다", () => {
    const session = { shownAt: NOW - 5 * MIN, seenAt: NOW - MIN };
    expect(shouldShowProfileHint(SESSION, ctx({ session }))).toBe(false);
    expect(shouldShowProfileHint(SESSION, ctx({ session, visited: true }))).toBe(false);
  });
  it("세션 복원으로 오래된 세션 기록이 되살아나면(마지막으로 본 뒤 30분 초과) 새 세션으로 본다", () => {
    const stale = { shownAt: NOW - 3 * 60 * MIN, seenAt: NOW - 2 * 60 * MIN };
    expect(sessionActive(stale, NOW, 30 * MIN)).toBe(false);
    expect(shouldShowProfileHint(SESSION, ctx({ session: stale }))).toBe(true);
  });
  it("30분 이내면 같은 세션, 정확히 경계(30분)까지는 같은 세션", () => {
    expect(sessionActive({ shownAt: 0, seenAt: NOW - 30 * MIN }, NOW, 30 * MIN)).toBe(true);
    expect(sessionActive({ shownAt: 0, seenAt: NOW - 30 * MIN - 1 }, NOW, 30 * MIN)).toBe(false);
  });
});

describe("정책 교체(운영 종료 후): 이전 정책도 그대로 쓸 수 있다", () => {
  const daily: ProfileHintPolicy = { mode: "daily-until-visited" };
  it("하루 1회, 방문하면 영구 미노출", () => {
    expect(shouldShowProfileHint(daily, ctx())).toBe(true);
    expect(shouldShowProfileHint(daily, ctx({ shownDate: "2026-12-14" }))).toBe(true);
    expect(shouldShowProfileHint(daily, ctx({ shownDate: "2026-12-15" }))).toBe(false);
    expect(shouldShowProfileHint(daily, ctx({ visited: true }))).toBe(false);
  });
});

describe("타이밍(기존 유지)", () => {
  it("0.5초 후 나타나 5초 유지, 0.3초 Fade", () => {
    expect([HINT_DELAY_MS, HINT_SHOW_MS, HINT_FADE_MS]).toEqual([500, 5000, 300]);
  });
});
