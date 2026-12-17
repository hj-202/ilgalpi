/*
 * 일갈피 Service Worker — 푸시 알림 전용.
 * 캐시·오프라인·fetch 가로채기는 하지 않는다(페이지 캐시·업데이트에 영향을 주지 않기 위해).
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = typeof data.title === "string" && data.title ? data.title : "일갈피";
  const options = {
    body: typeof data.body === "string" ? data.body : "",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    tag: typeof data.tag === "string" ? data.tag : undefined,
    data: { url: typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/", kind: data.kind || "" },
  };
  // userVisibleOnly 구독이므로 푸시를 받으면 항상 알림을 보여준다
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const existing = wins.find((c) => new URL(c.url).origin === self.location.origin);
      if (existing) {
        // 열려 있는 창을 재사용한다. 앱이 메시지를 받아 해당 날짜·할 일로 이동한다
        await existing.focus();
        existing.postMessage({ type: "ilgalpi:push-open", url: target });
        return;
      }
      await self.clients.openWindow(target);
    })(),
  );
});
