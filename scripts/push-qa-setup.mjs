#!/usr/bin/env node
/*
 * 푸시 알림 QA 환경 자동 설정(무료 플랜 한도 안에서만, 운영과 분리).
 *
 * 사전 준비(값은 채팅에 붙여넣지 말고 본인 터미널 환경 변수로만 지정):
 *   SUPABASE_ACCESS_TOKEN  Supabase 계정의 Personal Access Token (대시보드 → Account → Access Tokens)
 *   QA_SUPABASE_REF        QA용 Supabase 프로젝트 ref(무료 프로젝트, 운영과 다른 것)
 *   VERCEL_TOKEN           Vercel 토큰 (Account Settings → Tokens). 팀 소속이면 VERCEL_TEAM_ID도
 *   PREVIEW_URL            이 브랜치의 Preview 주소(예: https://ilgalpi-git-feat-web-push-<팀>.vercel.app)
 *   .env.push-qa.local     (저장소에서 git 제외) VAPID 키·PUSH_CRON_SECRET — 이미 생성돼 있다
 *
 * 사용: node scripts/push-qa-setup.mjs          # 점검만(dry-run, 아무것도 바꾸지 않음)
 *       node scripts/push-qa-setup.mjs --apply  # 실제 적용
 *
 * 하는 일: ① 운영 프로젝트가 아닌지 확인 ② QA DB에 마이그레이션 적용 + pg_cron/pg_net 활성화 + 매분 실행 등록
 *          ③ Vercel Preview 환경 변수를 feat/web-push 브랜치 범위로만 등록.
 * 하지 않는 일: 프로젝트 생성·플랜 변경·결제 설정, 운영 DB·운영 환경 변수 변경. 비밀 값은 출력하지 않는다.
 */
import fs from "node:fs";

const APPLY = process.argv.includes("--apply");
const BRANCH = "feat/web-push";
const VERCEL_PROJECT = process.env.VERCEL_PROJECT_NAME || "ilgalpi";

const env = (k) => process.env[k]?.trim() || "";
const fail = (m) => {
  console.error("✗ " + m);
  process.exit(1);
};
const ok = (m) => console.log("✓ " + m);

function readEnvFile(path) {
  const out = {};
  if (!fs.existsSync(path)) return out;
  for (const line of fs.readFileSync(path, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

const local = readEnvFile(".env.local");
const push = readEnvFile(".env.push-qa.local");
const prodRef = (local.NEXT_PUBLIC_SUPABASE_URL || "").match(/https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1];

const need = ["SUPABASE_ACCESS_TOKEN", "QA_SUPABASE_REF", "VERCEL_TOKEN", "PREVIEW_URL"].filter((k) => !env(k));
if (need.length) fail("환경 변수가 없습니다: " + need.join(", ") + " (값은 터미널에서만 지정하세요)");
for (const k of ["NEXT_PUBLIC_VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "PUSH_CRON_SECRET"]) if (!push[k]) fail(`.env.push-qa.local에 ${k}가 없습니다`);

const ref = env("QA_SUPABASE_REF");
if (prodRef && ref === prodRef) fail("QA_SUPABASE_REF가 운영 프로젝트와 같습니다. 운영 DB는 건드리지 않습니다.");
const previewUrl = env("PREVIEW_URL").replace(/\/$/, "");
if (!/^https:\/\//.test(previewUrl) || previewUrl.includes("ilgalpi.vercel.app")) fail("PREVIEW_URL은 운영 주소가 아닌 Preview 주소(https)여야 합니다.");

const sb = async (path, init = {}) => {
  const r = await fetch("https://api.supabase.com" + path, { ...init, headers: { authorization: `Bearer ${env("SUPABASE_ACCESS_TOKEN")}`, "content-type": "application/json", ...(init.headers || {}) } });
  const text = await r.text();
  if (!r.ok) throw new Error(`Supabase ${path} → ${r.status}`);
  return text ? JSON.parse(text) : null;
};
const sql = (query) => sb(`/v1/projects/${ref}/database/query`, { method: "POST", body: JSON.stringify({ query }) });

const team = env("VERCEL_TEAM_ID") ? `teamId=${env("VERCEL_TEAM_ID")}&` : "";
const vc = async (path, init = {}) => {
  const r = await fetch("https://api.vercel.com" + path, { ...init, headers: { authorization: `Bearer ${env("VERCEL_TOKEN")}`, "content-type": "application/json", ...(init.headers || {}) } });
  const text = await r.text();
  if (!r.ok) throw new Error(`Vercel ${path.split("?")[0]} → ${r.status}`);
  return text ? JSON.parse(text) : null;
};

// ---- 점검 ----
const project = await sb(`/v1/projects/${ref}`).catch(() => fail("QA Supabase 프로젝트를 읽지 못했습니다(ref·토큰 확인)."));
ok(`QA Supabase 프로젝트 확인: ${project.name ?? "(이름 비공개)"} / 운영 프로젝트와 다름`);
const projects = await sb("/v1/projects");
console.log(`  - 이 계정의 Supabase 프로젝트 ${projects.length}개 (무료 플랜 활성 프로젝트 한도는 2개. 초과하면 중단하세요)`);
const vproj = await vc(`/v9/projects/${VERCEL_PROJECT}?${team}`).catch(() => fail("Vercel 프로젝트를 읽지 못했습니다(토큰·팀 확인)."));
ok(`Vercel 프로젝트 확인: ${vproj.name}`);

const keys = await sb(`/v1/projects/${ref}/api-keys`);
const anon = keys.find((k) => k.name === "anon")?.api_key;
const service = keys.find((k) => k.name === "service_role")?.api_key;
if (!anon || !service) fail("QA 프로젝트의 API 키를 읽지 못했습니다.");

const vars = {
  NEXT_PUBLIC_SUPABASE_URL: `https://${ref}.supabase.co`,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: anon,
  SUPABASE_SERVICE_ROLE_KEY: service,
  NEXT_PUBLIC_ALLOW_PREVIEW_SUPABASE: "1",
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: push.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY: push.VAPID_PRIVATE_KEY,
  PUSH_CRON_SECRET: push.PUSH_CRON_SECRET,
  PUSH_QA_MODE: "1",
};

console.log("\n적용 예정:");
console.log("  - QA DB: 0001_init.sql(테이블이 없을 때만) → 0002_push.sql → pg_cron/pg_net 활성화 → 매분 실행 등록");
console.log(`  - Vercel Preview 환경 변수 ${Object.keys(vars).length}개(이름): ${Object.keys(vars).join(", ")}  (브랜치 ${BRANCH} 범위만)`);
console.log("  - 수동으로 남는 것: Google 로그인 설정(QA 프로젝트), 테스트 계정 id를 PUSH_TEST_USER_IDS에 추가");
if (!APPLY) {
  console.log("\n(dry-run) 아무것도 바꾸지 않았습니다. 적용하려면 --apply");
  process.exit(0);
}

// ---- 적용 ----
const exists = await sql("select to_regclass('public.tasks') is not null as ok");
if (!exists?.[0]?.ok) {
  await sql(fs.readFileSync("supabase/migrations/0001_init.sql", "utf8"));
  ok("0001_init.sql 적용");
} else ok("기본 테이블이 이미 있어 0001은 건너뜀");
await sql(fs.readFileSync("supabase/migrations/0002_push.sql", "utf8"));
ok("0002_push.sql 적용");
await sql("create extension if not exists pg_cron; create extension if not exists pg_net;");
ok("pg_cron·pg_net 활성화");

const q = (s) => s.replace(/'/g, "''");
await sql(`
  delete from vault.secrets where name = 'push_cron_secret';
  select vault.create_secret('${q(push.PUSH_CRON_SECRET)}', 'push_cron_secret');
  select cron.unschedule(jobid) from cron.job where jobname = 'push-dispatch';
  select cron.schedule('push-dispatch', '* * * * *', $job$
    select net.http_post(
      url := '${q(previewUrl)}/api/push/dispatch',
      headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret'), 'Content-Type', 'application/json'),
      body := '{}'::jsonb
    ) where public.push_has_work();
  $job$);
`);
ok("매분 실행 등록(대상이 있을 때만 호출)");

for (const [key, value] of Object.entries(vars)) {
  await vc(`/v10/projects/${VERCEL_PROJECT}/env?${team}upsert=true`, {
    method: "POST",
    body: JSON.stringify({ key, value, type: key.startsWith("NEXT_PUBLIC_") ? "plain" : "encrypted", target: ["preview"], gitBranch: BRANCH }),
  });
}
ok(`Vercel Preview 환경 변수 ${Object.keys(vars).length}개 등록(브랜치 ${BRANCH} 범위)`);
console.log("\n완료. Preview를 다시 배포하면 환경 변수가 반영됩니다.");
