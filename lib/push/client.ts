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

export const PUSH_GUIDE: Partial<Record<PushUiState, string>> = {
  "login-required": "로그인하면 알림을 받을 수 있어요.",
  unsupported: "이 브라우저에서는 알림을 지원하지 않아요.",
  "ios-install": "아이폰은 공유 버튼에서 ‘홈 화면에 추가’한 뒤 앱으로 열어 알림을 켤 수 있어요.",
  unconfigured: "지금은 알림을 사용할 수 없어요.",
  denied: "알림이 차단돼 있어요. 브라우저(또는 기기) 설정에서 허용한 뒤 다시 켜 주세요.",
};

export const PUSH_SUB_DEFAULT = "할 일을 놓치지 않도록 알려드려요.";
export const PUSH_SUB_LOGIN = "로그인하면 알림을 받을 수 있어요.";
export const PUSH_SUB_IOS_INSTALL = "홈 화면에 추가하면 알림을 켤 수 있어요.";

/**
 * 알림 행의 기본 서브 문구. 비로그인은 로그인 안내, 로그인한 아이폰 일반 브라우저는 홈 화면 추가 안내,
 * 그 외(지원 환경·홈 화면 웹앱·기타 미지원 환경)는 기본 문구. 미지원·차단 등은 별도 안내 줄(PUSH_GUIDE)이 그대로 맡는다.
 */
export function pushSubText(loggedIn: boolean, state: PushUiState): string {
  if (!loggedIn) return PUSH_SUB_LOGIN;
  return state === "ios-install" ? PUSH_SUB_IOS_INSTALL : PUSH_SUB_DEFAULT;
}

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
  // keepalive: 토글 직후 앱·탭을 닫아도 요청이 끝까지 전달되게 한다
  return fetch("/api/push/subscribe", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body), keepalive: true });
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

/** 권한이 아직 정해지지 않았을 때만 묻는다. 반드시 사용자의 클릭 핸들러에서 호출한다 */
export async function ensurePermission(): Promise<"granted" | "denied" | "dismissed"> {
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  const permission = await Notification.requestPermission();
  return permission === "granted" ? "granted" : permission === "denied" ? "denied" : "dismissed";
}

/** 권한이 허용된 기기에서 이 기기의 구독을 만들고(이미 있으면 재사용) 서버에 현재 계정으로 연결한다 */
export async function bindThisDevice(): Promise<"on" | "denied" | "failed"> {
  if (Notification.permission !== "granted") return "denied";
  try {
    const reg = (await navigator.serviceWorker.getRegistration("/")) ?? (await registerServiceWorker()) ?? (await navigator.serviceWorker.ready);
    const existing = await reg.pushManager.getSubscription();
    const sub = existing ?? (await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) }));
    const r = await post("POST", { subscription: sub.toJSON(), timezone: tz() });
    if (!r.ok) {
      if (!existing) await sub.unsubscribe().catch(() => {}); // 새로 만든 구독만 되돌린다
      return "failed";
    }
    return "on";
  } catch {
    return "failed";
  }
}

/**
 * 이 기기의 알림을 끈다: 서버 연결 삭제.
 * `dropSubscription`이 true(로그아웃)면 브라우저 구독도 해지한다. 토글 OFF에서는 구독을 남겨 두어
 * 다시 켤 때 구독을 새로 만드는 시간(수 초)을 아낀다 — 서버에 연결이 없으면 알림은 오지 않는다.
 */
export async function disableThisDevice(dropSubscription = true): Promise<boolean> {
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
    if (dropSubscription) await sub.unsubscribe().catch(() => {}); // 서버 실패와 무관하게 이 기기는 더 받지 않게 한다
    return serverOk;
  } catch {
    return false;
  }
}

// ---------- 아직 서버에 반영하지 못한 토글 의도 ----------
// 토글 직후 앱이 종료돼 요청이 유실되더라도, 다음에 열 때 사용자가 마지막으로 고른 상태로 맞추기 위해 기기에 잠시 보관한다
const INTENT_KEY = "ilgalpi:push-intent";
const INTENT_TTL_MS = 24 * 60 * 60 * 1000;

export function saveIntent(want: boolean, now = Date.now()): void {
  try {
    localStorage.setItem(INTENT_KEY, JSON.stringify({ want, at: now }));
  } catch {
    /* 저장 불가: 서버 상태만 사용 */
  }
}
export function clearIntent(): void {
  try {
    localStorage.removeItem(INTENT_KEY);
  } catch {
    /* noop */
  }
}
export function readIntent(now = Date.now()): boolean | null {
  try {
    const v = JSON.parse(localStorage.getItem(INTENT_KEY) ?? "null") as { want?: unknown; at?: unknown } | null;
    if (!v || typeof v.want !== "boolean" || typeof v.at !== "number" || now - v.at > INTENT_TTL_MS) return null;
    return v.want;
  } catch {
    return null;
  }
}
