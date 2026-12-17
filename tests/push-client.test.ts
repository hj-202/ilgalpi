import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearIntent, isIOSDevice, parseOpenTarget, pushState, readIntent, saveIntent, type PushEnv } from "@/lib/push/client";
const base: PushEnv = { loggedIn: true, configured: true, hasServiceWorker: true, hasPushManager: true, hasNotification: true, permission: "default", isIOS: false, standalone: false, subscribedAndBound: false };
const st = (o: Partial<PushEnv>) => pushState({ ...base, ...o });

describe("토글 표시 상태(받을 수 있을 때만 ON)", () => {
  it("권한 전·구독 없음은 OFF", () => {
    expect(st({})).toBe("off");
    expect(st({ permission: "granted", subscribedAndBound: false })).toBe("off");
  });
  it("권한 허용 + 구독 + 서버 연결일 때만 ON", () => {
    expect(st({ permission: "granted", subscribedAndBound: true })).toBe("on");
    // 구독은 있어도 권한이 회수되면 ON이 아니다
    expect(st({ permission: "default", subscribedAndBound: true })).toBe("off");
  });
  it("권한 거부는 denied(안내)", () => {
    expect(st({ permission: "denied" })).toBe("denied");
  });
  it("비로그인·미지원·서버 설정 없음은 각각의 안내 상태", () => {
    expect(st({ loggedIn: false })).toBe("login-required");
    expect(st({ hasPushManager: false })).toBe("unsupported");
    expect(st({ hasNotification: false })).toBe("unsupported");
    expect(st({ configured: false })).toBe("unconfigured");
  });
  it("iOS 일반 브라우저는 홈 화면 추가 안내, 홈 화면 앱이면 정상 판단", () => {
    expect(st({ isIOS: true, standalone: false, hasPushManager: false })).toBe("ios-install");
    expect(st({ isIOS: true, standalone: true })).toBe("off");
  });
  it("확인 전에는 checking(ON으로 단정하지 않는다)", () => {
    expect(st({ subscribedAndBound: null })).toBe("checking");
  });
  it("iOS·iPadOS 감지", () => {
    expect(isIOSDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe(true);
    expect(isIOSDevice("Mozilla/5.0 (Macintosh)", 5, "MacIntel")).toBe(true);
    expect(isIOSDevice("Mozilla/5.0 (Macintosh)", 0, "MacIntel")).toBe(false);
    expect(isIOSDevice("Mozilla/5.0 (Linux; Android 14)")).toBe(false);
  });
});

describe("알림 클릭 주소", () => {
  it("날짜·할 일·유형을 읽는다", () => {
    expect(parseOpenTarget("?d=2026-12-20&t=abc&n=due1h")).toEqual({ date: "2026-12-20", taskId: "abc", type: "due1h" });
    expect(parseOpenTarget("?d=2026-12-20&n=merged23")).toEqual({ date: "2026-12-20", taskId: null, type: "merged23" });
  });
  it("알림 주소가 아니면 null, 잘못된 값은 무시한다", () => {
    expect(parseOpenTarget("")).toBeNull();
    expect(parseOpenTarget("?auth=ok")).toBeNull();
    expect(parseOpenTarget("?d=bad&n=zzz")).toEqual({ date: null, taskId: null, type: "unknown" });
  });
});

describe("토글 의도 보관(앱 종료 대비)", () => {
  const store: Record<string, string> = {};
  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k];
    vi.stubGlobal("localStorage", { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => (store[k] = v), removeItem: (k: string) => delete store[k] });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("저장한 의도를 읽고, 지우면 null이다", () => {
    expect(readIntent()).toBeNull();
    saveIntent(false);
    expect(readIntent()).toBe(false);
    saveIntent(true);
    expect(readIntent()).toBe(true);
    clearIntent();
    expect(readIntent()).toBeNull();
  });
  it("24시간이 지난 의도는 무시한다", () => {
    saveIntent(false, 1000);
    expect(readIntent(1000 + 24 * 60 * 60 * 1000 + 1)).toBeNull();
    expect(readIntent(1000 + 60 * 1000)).toBe(false);
  });
  it("손상된 값은 무시한다", () => {
    store["ilgalpi:push-intent"] = "{broken";
    expect(readIntent()).toBeNull();
    store["ilgalpi:push-intent"] = JSON.stringify({ want: "yes", at: 1 });
    expect(readIntent()).toBeNull();
  });
});
