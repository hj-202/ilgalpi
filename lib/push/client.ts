/*
 * 브라우저 쪽 푸시 상태 판단·구독 도우미.
 *
 * 정책(계정 설정 vs 기기 상태):
 * - 알림은 "기기 단위"로 켠다. 토글 ON = 이 기기가 (시스템 권한 허용 + 푸시 구독 + 서버에 현재 계정으로 연결)된 상태.
 * - 계정에 기기가 여러 대여도 서로 독립이다. 한 기기를 꺼도(구독 삭제) 다른 기기는 계속 받는다.
 * - 권한이 없거나 구독이 없으면 항상 OFF로 보인다(받을 수 없는데 ON으로 보이지 않는다). 권한 요청은 토글을 누른 때만 한다.
 */

export type PushUiState =
  | "checking" // 확인 중
  | "login-required" // 비로그인
  | "unsupported" // 브라우저·OS가 웹 푸시를 지원하지 않음
  | "ios-install" // iOS 일반 브라우저: 홈 화면에 추가해야 함
  | "unconfigured" // 서버 설정 없음
  | "denied" // 시스템 권한 거부
  | "off"
  | "on";

export interface PushEnv {
  loggedIn: boolean;
  configured: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
  permission: NotificationPermission | "unsupported";
  isIOS: boolean;
  standalone: boolean;
  /** 이 기기에 푸시 구독이 있고 서버에 현재 계정으로 연결돼 있는가 */
  subscribedAndBound: boolean | null; // null = 아직 확인 전
}

export function pushState(e: PushEnv): PushUiState {
  if (!e.loggedIn) return "login-required";
  // iOS는 홈 화면에 추가한 웹 앱에서만 웹 푸시가 가능하다. 일반 Safari 탭에서는 API 자체가 없을 수 있어 먼저 판단한다
  if (e.isIOS && !e.standalone) return "ios-install";
  if (!e.hasServiceWorker || !e.hasPushManager || !e.hasNotification) return "unsupported";
  if (!e.configured) return "unconfigured";
  if (e.permission === "denied") return "denied";
  if (e.subscribedAndBound === null) return "checking";
  return e.permission === "granted" && e.subscribedAndBound ? "on" : "off";
}

/** 브라우저의 실제 환경에서 PushEnv를 읽는다(클라이언트 전용) */
export function readPushEnv(loggedIn: boolean, bound: boolean | null): PushEnv {
  const hasNotification = typeof Notification !== "undefined";
  return {
    loggedIn,
    configured: Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY),
    hasServiceWorker: "serviceWorker" in navigator,
    hasPushManager: "PushManager" in window,
    hasNotification,
    permission: hasNotification ? Notification.permission : "unsupported",
    isIOS: isIOSDevice(navigator.userAgent, navigator.maxTouchPoints, navigator.platform),
    standalone: window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true,
    subscribedAndBound: bound,
  };
}

/** 알림을 켤 수 있는 기기인가(최초 안내를 보여줄지 판단): 지원되고 권한을 아직 묻지 않았을 때만 */
export function canOfferPush(): boolean {
  const e = readPushEnv(true, false);
  return pushState(e) === "off" && e.permission === "default";
}

export const PUSH_GUIDE: Partial<Record<PushUiState, string>> = {
  "login-required": "로그인하면 알림을 받을 수 있어요.",
  unsupported: "이 브라우저에서는 알림을 지원하지 않아요.",
  "ios-install": "아이폰은 공유 버튼에서 ‘홈 화면에 추가’한 뒤 앱으로 열어 알림을 켤 수 있어요.",
  unconfigured: "지금은 알림을 사용할 수 없어요.",
  denied: "알림이 차단돼 있어요. 브라우저(또는 기기) 설정에서 허용한 뒤 다시 켜 주세요.",
};

export function isIOSDevice(ua: string, maxTouchPoints = 0, platform = ""): boolean {
  return /iPad|iPhone|iPod/.test(ua) || (platform === "MacIntel" && maxTouchPoints > 1); // iPadOS는 Mac으로 보고한다
}

export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

export const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

// ---------- 알림 클릭 이동 주소 ----------

export interface OpenTarget {
  date: string | null;
  taskId: string | null;
  type: "due1h" | "date18" | "date23" | "nodue23" | "merged23" | "unknown";
}

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const TYPES = ["due1h", "date18", "date23", "nodue23", "merged23"] as const;

/** 알림 주소(`/?d=날짜&t=할일ID&n=유형`)에서 이동 대상을 읽는다. 알림이 아닌 주소면 null */
export function parseOpenTarget(search: string): OpenTarget | null {
  const q = new URLSearchParams(search);
  const n = q.get("n");
  if (!n) return null;
  const d = q.get("d");
  const t = q.get("t");
  return {
    date: d && YMD.test(d) ? d : null,
    taskId: t && t.length <= 64 ? t : null,
    type: (TYPES as readonly string[]).includes(n) ? (n as OpenTarget["type"]) : "unknown",
  };
}

// ---------- 서버·브라우저 동작 ----------

async function post(method: "POST" | "PUT" | "DELETE", body: unknown): Promise<Response> {
  return fetch("/api/push/subscribe", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
}

const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  } catch {
    return null;
  }
}

/** 이 기기의 현재 구독이 서버에 현재 계정으로 연결돼 있는지 확인한다. 다른 계정에 묶여 있으면 기기 쪽 구독을 정리한다 */
export async function checkBound(reg: ServiceWorkerRegistration): Promise<boolean> {
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return false;
  try {
    const r = await post("PUT", { endpoint: sub.endpoint, timezone: tz() });
    const j = (await r.json()) as { ok?: boolean; bound?: boolean };
    if (j.ok && j.bound) return true;
    if (j.ok && !j.bound) await sub.unsubscribe().catch(() => {}); // 다른 계정(또는 해제된) 구독 — 이 계정은 선택한 적 없으므로 OFF
    return false;
  } catch {
    return false; // 네트워크 오류: 받을 수 있다고 단정하지 않는다
  }
}

export type EnableResult = "on" | "denied" | "dismissed" | "failed";

/** 반드시 사용자의 클릭 핸들러에서 호출한다(권한 요청은 직접 조작이 있어야 한다) */
export async function enableThisDevice(): Promise<EnableResult> {
  const permission = await Notification.requestPermission();
  if (permission === "denied") return "denied";
  if (permission !== "granted") return "dismissed";
  try {
    const reg = (await registerServiceWorker()) ?? (await navigator.serviceWorker.ready);
    await navigator.serviceWorker.ready;
    const existing = await reg.pushManager.getSubscription();
    const sub = existing ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) }));
    const r = await post("POST", { subscription: sub.toJSON(), timezone: tz() });
    if (!r.ok) {
      await sub.unsubscribe().catch(() => {});
      return "failed";
    }
    return "on";
  } catch {
    return "failed";
  }
}

/** 이 기기의 알림을 끈다: 서버 연결 삭제 + 브라우저 구독 해지(서버가 실패해도 구독은 해지해 더는 받지 않게 한다) */
export async function disableThisDevice(): Promise<boolean> {
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return true;
    let serverOk = true;
    try {
      serverOk = (await post("DELETE", { endpoint: sub.endpoint })).ok;
    } catch {
      serverOk = false;
    }
    await sub.unsubscribe().catch(() => {});
    return serverOk;
  } catch {
    return false;
  }
}
