import * as webpush from "web-push";
import type { PushPayload, SendResult, Sender, Sub } from "./dispatch";

let configured = false;
function configure(): boolean {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  if (!configured) {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://ilgalpi.vercel.app", pub, priv);
    configured = true;
  }
  return true;
}

export const pushConfigured = () => configure();

/** 오래 지난 "N분 남았어요"가 뒤늦게 뜨지 않도록 푸시 서비스 보관 시간을 15분으로 제한한다 */
const TTL_SECONDS = 15 * 60;

export const sendWebPush: Sender = async (sub: Sub, payload: PushPayload): Promise<SendResult> => {
  if (!configure()) return { ok: false, gone: false, transient: false, error: "vapid-not-configured" };
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), { TTL: TTL_SECONDS, urgency: "high" });
    return { ok: true };
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return { ok: false, gone: true, transient: false, error: `http-${status}` };
    if (status === undefined || status === 429 || status >= 500) return { ok: false, gone: false, transient: true, error: status ? `http-${status}` : "network" };
    return { ok: false, gone: false, transient: false, error: `http-${status}` };
  }
};
