import { runDispatch, type Store, type Sub } from "@/lib/push/dispatch";
import { sendWebPush, pushConfigured } from "@/lib/push/send";
import { qaEnabled, qaUserAllowed, sameOrigin, sessionUserId } from "@/lib/push/server";
import { supabaseStore } from "@/lib/push/store";
import { getAdminSupabase } from "@/lib/supabase/admin";

/*
 * QA 전용(테스트 발송·예약 시각 시뮬레이션). 운영 빌드이거나 허용 목록(PUSH_TEST_USER_IDS)에 없는 계정이면 존재하지 않는 것처럼 404.
 * 일반 사용자에게는 어떤 화면에서도 노출하지 않는다.
 */
const notFound = () => new Response(null, { status: 404 });

const SAMPLES: Record<string, { title: string; body: string }> = {
  due1h: { title: "할 일의 마감 시간이 다가와요", body: "‘테스트 할 일’ 마감까지 1시간 남았어요." },
  date18: { title: "오늘까지 완료해야 할 일이 있어요", body: "오늘 마감 예정인 할 일이 2개 남았어요." },
  date23: { title: "할 일의 마감이 얼마 남지 않았어요", body: "오늘 마감까지 1시간 남은 할 일이 2개 있어요." },
  nodue23: { title: "오늘의 할 일을 확인해 보세요", body: "아직 완료하지 않은 할 일이 3개 있어요." },
  merged23: { title: "오늘의 할 일을 확인해 보세요", body: "오늘 마감 예정인 할 일 2개와 기한 없는 할 일 3개가 남았어요." },
};

async function guard(request: Request) {
  if (!qaEnabled() || !sameOrigin(request)) return null;
  const userId = await sessionUserId();
  return qaUserAllowed(userId) ? userId : null;
}

export async function GET(request: Request) {
  const userId = await guard(request);
  if (!userId) return notFound();
  const admin = getAdminSupabase();
  const { count } = admin ? await admin.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("user_id", userId) : { count: 0 };
  return Response.json({ ok: true, qa: true, devices: count ?? 0, configured: pushConfigured() });
}

export async function POST(request: Request) {
  const userId = await guard(request);
  if (!userId) return notFound();
  const admin = getAdminSupabase();
  if (!admin || !pushConfigured()) return Response.json({ ok: false, code: "NOT_CONFIGURED" }, { status: 503 });

  let body: { action?: string; kind?: string; now?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, code: "INVALID" }, { status: 400 });
  }
  const base = supabaseStore(admin);
  // 내 계정의 구독·할 일만 대상으로 한다(다른 사용자에게는 절대 가지 않는다)
  const mine: Store = {
    ...base,
    async listSubscriptions() {
      const all = await base.listSubscriptions();
      const subs: Sub[] | undefined = all.get(userId);
      return subs ? new Map([[userId, subs]]) : new Map();
    },
  };

  if (body.action === "sample") {
    const s = SAMPLES[body.kind ?? ""];
    if (!s) return Response.json({ ok: false, code: "INVALID" }, { status: 400 });
    const subs = (await mine.listSubscriptions()).get(userId) ?? [];
    const results = await Promise.all(subs.map((sub) => sendWebPush(sub, { ...s, url: "/", tag: `qa-${body.kind}`, kind: body.kind! })));
    return Response.json({ ok: true, devices: subs.length, accepted: results.filter((r) => r.ok).length });
  }
  if (body.action === "reset") {
    await admin.from("notification_log").delete().eq("user_id", userId);
    return Response.json({ ok: true });
  }
  if (body.action === "simulate") {
    const now = typeof body.now === "string" && !Number.isNaN(Date.parse(body.now)) ? new Date(body.now) : new Date();
    const summary = await runDispatch({ store: mine, send: sendWebPush, now });
    return Response.json({ ok: true, summary });
  }
  return Response.json({ ok: false, code: "INVALID" }, { status: 400 });
}
