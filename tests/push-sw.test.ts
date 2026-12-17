import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

/** public/sw.js를 가짜 `self`로 실행해 푸시 표시·클릭 이동 동작을 확인한다 */
function load() {
  const handlers: Record<string, (e: unknown) => void> = {};
  const shown: Array<{ title: string; options: Record<string, unknown> }> = [];
  const posted: unknown[] = [];
  const opened: string[] = [];
  const state = { windows: [] as Array<{ url: string; focus: () => Promise<void>; postMessage: (m: unknown) => void }> };
  const self = {
    location: { origin: "https://ilgalpi.vercel.app" },
    skipWaiting: () => {},
    addEventListener: (t: string, f: (e: unknown) => void) => (handlers[t] = f),
    registration: { showNotification: (title: string, options: Record<string, unknown>) => (shown.push({ title, options }), Promise.resolve()) },
    clients: {
      claim: () => Promise.resolve(),
      matchAll: () => Promise.resolve(state.windows),
      openWindow: (u: string) => (opened.push(u), Promise.resolve()),
    },
  };
  runInNewContext(readFileSync("public/sw.js", "utf8"), { self, URL, Promise });
  const wait = async (fn: (e: unknown) => void, e: Record<string, unknown>) => {
    let p: Promise<unknown> = Promise.resolve();
    fn({ ...e, waitUntil: (x: Promise<unknown>) => (p = x) });
    await p;
  };
  return { handlers, shown, posted, opened, state, wait, posts: posted };
}

describe("Service Worker", () => {
  it("푸시를 받으면 제목·본문·아이콘과 함께 알림을 보여준다", async () => {
    const sw = load();
    await sw.wait(sw.handlers.push, { data: { json: () => ({ title: "오늘의 할 일을 확인해 보세요", body: "아직 완료하지 않은 할 일이 2개 있어요.", url: "/?d=2026-12-20&n=nodue23", tag: "t" }) } });
    expect(sw.shown).toHaveLength(1);
    expect(sw.shown[0].title).toBe("오늘의 할 일을 확인해 보세요");
    expect(sw.shown[0].options).toMatchObject({ body: "아직 완료하지 않은 할 일이 2개 있어요.", icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", tag: "t" });
  });
  it("본문이 비정상이어도 알림은 항상 보여주고(서비스명 기본값), 외부 주소는 앱 홈으로 바꾼다", async () => {
    const sw = load();
    await sw.wait(sw.handlers.push, { data: { json: () => { throw new Error("bad"); } } });
    expect(sw.shown[0].title).toBe("일갈피");
    await sw.wait(sw.handlers.push, { data: { json: () => ({ title: "x", body: "y", url: "https://evil.example/" }) } });
    expect((sw.shown[1].options.data as { url: string }).url).toBe("/");
  });
  it("알림을 누르면 열린 창이 없을 때 새 창을, 있으면 그 창을 재사용한다", async () => {
    const sw = load();
    const notification = { close: () => {}, data: { url: "/?d=2026-12-20&t=abc&n=due1h" } };
    await sw.wait(sw.handlers.notificationclick, { notification });
    expect(sw.opened).toEqual(["https://ilgalpi.vercel.app/?d=2026-12-20&t=abc&n=due1h"]);

    const msgs: unknown[] = [];
    let focused = false;
    sw.state.windows = [{ url: "https://ilgalpi.vercel.app/", focus: async () => void (focused = true), postMessage: (m) => msgs.push(m) }];
    await sw.wait(sw.handlers.notificationclick, { notification });
    expect(focused).toBe(true);
    expect(msgs).toEqual([{ type: "ilgalpi:push-open", url: "https://ilgalpi.vercel.app/?d=2026-12-20&t=abc&n=due1h" }]);
    expect(sw.opened).toHaveLength(1); // 새 창은 더 열지 않았다
  });
});
