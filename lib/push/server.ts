import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { timingSafeEqual } from "node:crypto";

/** 로그인한 사용자(쿠키 세션)의 id. 없거나 확인 실패면 null */
export async function sessionUserId(): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const store = await cookies();
  const sb = createServerClient(url, key, { cookies: { getAll: () => store.getAll(), setAll: () => {} } });
  const { data } = await sb.auth.getUser();
  return data.user?.id ?? null;
}

export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

export function cronAuthorized(request: Request): boolean {
  const secret = process.env.PUSH_CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = request.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  const a = Buffer.from(given);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** QA 전용 기능(테스트 발송·시간 조정)이 열려 있는가: 운영 빌드에서는 항상 닫힌다 */
export function qaEnabled(): boolean {
  return process.env.PUSH_QA_MODE === "1" && process.env.NEXT_PUBLIC_DEPLOY_ENV !== "production";
}

export function qaUserAllowed(userId: string | null): boolean {
  if (!userId) return false;
  return (process.env.PUSH_TEST_USER_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean).includes(userId);
}
