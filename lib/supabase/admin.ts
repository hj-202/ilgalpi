import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isPreview } from "../env";

let admin: SupabaseClient | null = null;

/** 서버 전용(RLS 우회). 의견 저장과 rate limit에만 쓴다. 설정이 없으면 null */
export function getAdminSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || isPreview) return null; // Preview 배포는 운영 DB에 쓰지 않는다
  admin ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return admin;
}
