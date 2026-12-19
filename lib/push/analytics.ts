/*
 * 푸시 발송 성공(서버) 분석. 발송은 서버에서만 일어나므로 Mixpanel HTTP 수집 API로 직접 보낸다(추가 비용 없음).
 * - 실제 운영 배포(NEXT_PUBLIC_DEPLOY_ENV=production)에서만 보낸다. Preview·로컬·QA 모드(PUSH_QA_MODE)에서는 운영 프로젝트로 보내지 않는다.
 * - 속성은 알림 유형·시도 횟수·기기 수뿐이다. 할 일 제목·마감 시각·이메일은 보내지 않고, IP는 기록하지 않는다(ip=0).
 * - distinct_id·$user_id는 클라이언트 identify와 같은 Supabase 내부 사용자 ID다(Mixpanel 간소화 ID 병합: 같은 사용자로 연결). $insert_id로 같은 알림의 중복 수집을 막는다.
 * - 실패·시간 초과는 조용히 무시한다.
 */
import type { AcceptedHook } from "./dispatch";
import { qaEnabled } from "./server";

const KINDS = ["due1h", "date18", "date23", "nodue23", "merged23"] as const;
type Kind = (typeof KINDS)[number];

export function pushAnalyticsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.NEXT_PUBLIC_DEPLOY_ENV === "production" && !!env.NEXT_PUBLIC_MIXPANEL_TOKEN?.trim() && env.PUSH_QA_MODE !== "1";
}

export const reportNotificationSent: AcceptedHook = async ({ userId, kind, attempts, deviceCount, logId }) => {
  if (!pushAnalyticsEnabled() || qaEnabled()) return;
  if (!(KINDS as readonly string[]).includes(kind)) return;
  const token = process.env.NEXT_PUBLIC_MIXPANEL_TOKEN!.trim();
  const event = {
    event: "Notification Sent",
    properties: {
      token,
      distinct_id: userId,
      $user_id: userId,
      time: Date.now(),
      $insert_id: `push-${logId}`,
      ip: 0,
      environment: "production",
      user_type: "account",
      notification_type: kind as Kind,
      attempts,
      device_count: deviceCount,
    },
  };
  try {
    await fetch("https://api.mixpanel.com/track?ip=0", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify([event]),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    /* 무시 */
  }
};
