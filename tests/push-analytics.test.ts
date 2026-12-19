import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { runDispatch, type Sender, type Store, type Sub } from "@/lib/push/dispatch";
import { pushAnalyticsEnabled, reportNotificationSent } from "@/lib/push/analytics";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("푸시 발송 성공 분석 수집 조건", () => {
  it("운영 배포 + 토큰이 있을 때만 켜진다(Preview·로컬·QA 모드 차단)", () => {
    const base = { NEXT_PUBLIC_MIXPANEL_TOKEN: "tok" };
    expect(pushAnalyticsEnabled({ ...base, NEXT_PUBLIC_DEPLOY_ENV: "production" })).toBe(true);
    expect(pushAnalyticsEnabled({ ...base, NEXT_PUBLIC_DEPLOY_ENV: "preview" })).toBe(false);
    expect(pushAnalyticsEnabled({ ...base })).toBe(false);
    expect(pushAnalyticsEnabled({ NEXT_PUBLIC_DEPLOY_ENV: "production" })).toBe(false);
    expect(pushAnalyticsEnabled({ ...base, NEXT_PUBLIC_DEPLOY_ENV: "production", PUSH_QA_MODE: "1" })).toBe(false);
  });

  it("허용 환경에서는 유형·시도·기기 수만 보내고 제목·이메일·IP는 보내지 않는다", async () => {
    vi.stubEnv("NEXT_PUBLIC_DEPLOY_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_MIXPANEL_TOKEN", "tok");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    await reportNotificationSent({ userId: "u1", kind: "due1h", attempts: 1, deviceCount: 2, logId: "log1" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("api.mixpanel.com/track");
    const [ev] = JSON.parse(init.body);
    expect(ev.event).toBe("Notification Sent");
    expect(Object.keys(ev.properties).sort()).toEqual(
      ["$insert_id", "$user_id", "attempts", "device_count", "distinct_id", "environment", "ip", "notification_type", "time", "token", "user_type"].sort(),
    );
    expect(ev.properties).toMatchObject({ notification_type: "due1h", attempts: 1, device_count: 2, ip: 0, $insert_id: "push-log1", distinct_id: "u1", $user_id: "u1" });
  });

  it("Preview·알 수 없는 유형은 네트워크 요청 자체를 하지 않는다", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NEXT_PUBLIC_MIXPANEL_TOKEN", "tok");
    vi.stubEnv("NEXT_PUBLIC_DEPLOY_ENV", "preview");
    await reportNotificationSent({ userId: "u1", kind: "due1h", attempts: 1, deviceCount: 1, logId: "l" });
    vi.stubEnv("NEXT_PUBLIC_DEPLOY_ENV", "production");
    await reportNotificationSent({ userId: "u1", kind: "weird", attempts: 1, deviceCount: 1, logId: "l" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("수집 실패는 삼키고 던지지 않는다", async () => {
    vi.stubEnv("NEXT_PUBLIC_DEPLOY_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_MIXPANEL_TOKEN", "tok");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("net")));
    await expect(reportNotificationSent({ userId: "u1", kind: "date18", attempts: 1, deviceCount: 1, logId: "l" })).resolves.toBeUndefined();
  });
});

describe("dispatch onAccepted 훅", () => {
  const sub: Sub = { id: "s1", userId: "u1", endpoint: "https://p/1", p256dh: "k", auth: "a", timezone: "Asia/Seoul" };
  const NOW = new Date("2026-12-20T14:10:00+09:00");
  const task = { id: "t1", title: "제안서", plannedDate: "2026-12-20", dueDate: "2026-12-20", dueTime: "15:00", isCompleted: false, dueSetAt: "2026-12-19T10:00:00+09:00", createdAt: "2026-12-19T10:00:00+09:00" };
  function store(): Store {
    const logs = new Map<string, { id: string; userId: string; dedupeKey: string; status: "sending"; attempts: number; deliveredSubIds: string[] }>();
    return {
      listSubscriptions: async () => new Map([["u1", [sub]]]),
      listOpenTasks: async () => new Map([["u1", [task]]]),
      claim: async (userId, key) => {
        if (logs.has(key)) return null;
        const r = { id: `log-${key}`, userId, dedupeKey: key, status: "sending" as const, attempts: 0, deliveredSubIds: [] };
        logs.set(key, r);
        return r;
      },
      finish: async () => {},
      deleteSubscription: async () => {},
      listPending: async () => [],
    };
  }

  it("성공(accepted)한 알림마다 한 번만, 유형과 함께 호출한다(재실행·실패에는 호출 없음)", async () => {
    const onAccepted = vi.fn();
    const st = store();
    const ok: Sender = async () => ({ ok: true });
    await runDispatch({ store: st, send: ok, now: NOW, onAccepted });
    await runDispatch({ store: st, send: ok, now: NOW, onAccepted }); // 같은 회차 재실행
    expect(onAccepted).toHaveBeenCalledTimes(1);
    expect(onAccepted.mock.calls[0][0]).toMatchObject({ userId: "u1", kind: "due1h", attempts: 1, deviceCount: 1 });

    const failed = vi.fn();
    const bad: Sender = async () => ({ ok: false, gone: false, transient: false, error: "http-400" });
    await runDispatch({ store: store(), send: bad, now: NOW, onAccepted: failed });
    expect(failed).not.toHaveBeenCalled();
  });

  it("훅이 던져도 발송 처리는 정상 완료된다", async () => {
    const r = await runDispatch({ store: store(), send: async () => ({ ok: true }), now: NOW, onAccepted: () => { throw new Error("x"); } });
    expect(r.accepted).toBe(1);
  });
});

describe("소스 규칙: 개인정보·중복", () => {
  it("추가 상황 이벤트는 속성이 없고 요청당 한 번 호출 지점이 하나다", () => {
    const home = readFileSync("components/HomeView.tsx", "utf8");
    expect(home.match(/track\("Context Applied"\)/g)).toHaveLength(1);
    expect(readFileSync("components/DeadlineBanner.tsx", "utf8")).toContain("trackDeadlineBannerShown(today)");
  });
});
