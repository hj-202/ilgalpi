import { after } from "next/server";
import { isValidTimeZone, DEFAULT_TZ } from "@/lib/push/zone";
import { pushConfigured } from "@/lib/push/send";
import { sameOrigin, sessionUserId } from "@/lib/push/server";
import { getAdminSupabase } from "@/lib/supabase/admin";

const MAX_PER_USER = 10;

function fail(status: number, code: string) {
  return Response.json({ ok: false, code }, { status });
}

/** 이 기기(구독)를 로그인한 계정에 연결한다. 같은 기기가 다른 계정에 묶여 있었다면 현재 계정으로 옮긴다 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail(403, "FORBIDDEN");
  const admin = getAdminSupabase();
  if (!admin || !pushConfigured()) return fail(503, "NOT_CONFIGURED");
  const userId = await sessionUserId();
  if (!userId) return fail(401, "UNAUTHENTICATED");

  let body: { subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }; timezone?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail(400, "INVALID");
  }
  const s = body.subscription;
  const endpoint = s?.endpoint;
  const p256dh = s?.keys?.p256dh;
  const auth = s?.keys?.auth;
  if (typeof endpoint !== "string" || !endpoint.startsWith("https://") || endpoint.length > 1000 || typeof p256dh !== "string" || typeof auth !== "string" || p256dh.length > 200 || auth.length > 100) {
    return fail(400, "INVALID");
  }
  const timezone = isValidTimeZone(body.timezone) ? body.timezone : DEFAULT_TZ;
  const ua = (request.headers.get("user-agent") ?? "").slice(0, 120);

  const { error } = await admin
    .from("push_subscriptions")
    .upsert({ user_id: userId, endpoint, p256dh, auth, timezone, user_agent: ua, last_seen_at: new Date().toISOString() }, { onConflict: "endpoint" });
  if (error) return fail(502, "SAVE_FAILED");

  // 기기 수 상한 정리는 응답 뒤에 처리한다(토글 응답 시간을 줄인다)
  after(async () => {
    const { data } = await admin.from("push_subscriptions").select("id").eq("user_id", userId).order("last_seen_at", { ascending: false });
    const extra = (data ?? []).slice(MAX_PER_USER).map((r) => r.id);
    if (extra.length) await admin.from("push_subscriptions").delete().in("id", extra);
  });
  return Response.json({ ok: true });
}

/** 이 기기의 구독을 해제한다(알림 OFF·로그아웃). 본인 소유인 것만 지운다 */
export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return fail(403, "FORBIDDEN");
  const admin = getAdminSupabase();
  if (!admin) return fail(503, "NOT_CONFIGURED");
  const userId = await sessionUserId();
  if (!userId) return fail(401, "UNAUTHENTICATED");
  let endpoint: unknown;
  try {
    endpoint = (await request.json()).endpoint;
  } catch {
    return fail(400, "INVALID");
  }
  if (typeof endpoint !== "string") return fail(400, "INVALID");
  const { error } = await admin.from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", userId);
  return error ? fail(502, "SAVE_FAILED") : Response.json({ ok: true });
}

/** 이 기기의 구독이 현재 계정에 연결돼 있는지 확인하고(연결돼 있으면 시간대·확인 시각 갱신) 결과만 알려준다 */
export async function PUT(request: Request) {
  if (!sameOrigin(request)) return fail(403, "FORBIDDEN");
  const admin = getAdminSupabase();
  if (!admin) return fail(503, "NOT_CONFIGURED");
  const userId = await sessionUserId();
  if (!userId) return fail(401, "UNAUTHENTICATED");
  let body: { endpoint?: unknown; timezone?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail(400, "INVALID");
  }
  if (typeof body.endpoint !== "string") return fail(400, "INVALID");
  const timezone = isValidTimeZone(body.timezone) ? body.timezone : DEFAULT_TZ;
  const { data, error } = await admin
    .from("push_subscriptions")
    .update({ timezone, last_seen_at: new Date().toISOString() })
    .eq("endpoint", body.endpoint)
    .eq("user_id", userId)
    .select("id");
  if (error) return fail(502, "SAVE_FAILED");
  return Response.json({ ok: true, bound: (data ?? []).length > 0 });
}
