import { describe, expect, it } from "vitest";
import { HINT_DELAY_MS, HINT_FADE_MS, HINT_SHOW_MS, shouldShowProfileHint } from "@/components/ProfileHint";

describe("프로필 안내 툴팁 노출 조건", () => {
  it("나의 일갈피에 방문한 적 없고 오늘 보여준 적 없으면 노출", () => {
    expect(shouldShowProfileHint(false, null, "2026-12-15")).toBe(true);
    expect(shouldShowProfileHint(false, "2026-12-14", "2026-12-15")).toBe(true); // 다음 날 다시
  });
  it("하루 최대 1회", () => {
    expect(shouldShowProfileHint(false, "2026-12-15", "2026-12-15")).toBe(false);
  });
  it("나의 일갈피를 방문하면 이후 노출하지 않는다", () => {
    expect(shouldShowProfileHint(true, null, "2026-12-15")).toBe(false);
    expect(shouldShowProfileHint(true, "2026-12-01", "2026-12-15")).toBe(false);
  });
  it("타이밍: 0.5초 후 나타나 5초 유지, 0.3초 Fade", () => {
    expect([HINT_DELAY_MS, HINT_SHOW_MS, HINT_FADE_MS]).toEqual([500, 5000, 300]);
  });
});
