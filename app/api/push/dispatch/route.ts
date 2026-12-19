import { runDispatch } from "@/lib/push/dispatch";
import { reportNotificationSent } from "@/lib/push/analytics";
import { sendWebPush, pushConfigured } from "@/lib/push/send";
import { cronAuthorized, qaEnabled } from "@/lib/push/server";
import { supabaseStore } from "@/lib/push/store";
import { getAdminSupabase } from "@/lib/supabase/admin";

export const maxDuration = 60;

/** Supabase pg_cron이 매분(할 일이 있을 때만) 호출한다. 비밀 토큰이 없으면 거부 */
export async function POST(request: Request) {
  if (!cronAuthorized(request)) return Response.json({ ok: false }, { status: 401 });
  const admin = getAdminSupabase();
  if (!admin || !pushConfigured()) return Response.json({ ok: false, code: "NOT_CONFIGURED" }, { status: 503 });

  let now = new Date();
  // QA 전용: 예약 시각을 앞당겨 시험한다. 운영 빌드에서는 무시된다
  if (qaEnabled()) {
    try {
      const body = await request.json();
      if (typeof body?.now === "string" && !Number.isNaN(Date.parse(body.now))) now = new Date(body.now);
    } catch {
      /* 본문 없음 */
    }
  }
  try {
    const summary = await runDispatch({ store: supabaseStore(admin), send: sendWebPush, now, onAccepted: qaEnabled() ? undefined : reportNotificationSent });
    return Response.json({ ok: true, summary });
  } catch {
    return Response.json({ ok: false, code: "DISPATCH_FAILED" }, { status: 500 });
  }
}
