#!/usr/bin/env node
/*
 * 푸시 알림 QA 환경 자동 설정(무료 플랜 한도 안에서만, 운영과 분리).
 *
 * 사전 준비: `supabase login`, `vercel login`(브라우저 로그인) 상태여야 한다. 토큰은 쓰지 않는다.
 *   .env.push-qa.local  (git 제외) QA_SUPABASE_REF, VAPID 키, PUSH_CRON_SECRET 등
 *   PREVIEW_URL         (선택) 브랜치 고정 Preview 주소. 기본값은 ilgalpi-git-feat-web-push-hj-202.vercel.app
 *
 * 사용: node scripts/push-qa-setup.mjs          # 점검만(dry-run, 아무것도 바꾸지 않음)
 *       node scripts/push-qa-setup.mjs --apply  # 실제 적용
 *
 * 하는 일: ① 운영 프로젝트가 아닌지 확인 ② QA DB에 마이그레이션 적용 + pg_cron/pg_net 활성화 + 매분 실행 등록
 *          ③ Vercel Preview 환경 변수를 feat/web-push 브랜치 범위로만 등록.
 * 하지 않는 일: 프로젝트 생성·플랜 변경·결제 설정, 운영 DB·운영 환경 변수 변경. 비밀 값은 출력하지 않는다.
 */
import fs from "node:fs";
import { execFileSync } from "node:child_process";

const APPLY = process.argv.includes("--apply");
const BRANCH = "feat/web-push";
const VERCEL_PROJECT = "ilgalpi";
const VERCEL_SCOPE = process.env.VERCEL_SCOPE || "hj-202";

const fail = (m) => {
  console.error("✗ " + m);
  process.exit(1);
};
const ok = (m) => console.log("✓ " + m);
const run = (cmd, args, input) =>
  execFileSync("npx", ["--yes", cmd === "sb" ? "supabase@latest" : "vercel@latest", ...args], { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });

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
const ref = push.QA_SUPABASE_REF;
if (!ref) fail(".env.push-qa.local에 QA_SUPABASE_REF가 없습니다.");
if (!prodRef) fail(".env.local에서 운영 프로젝트 ref를 읽지 못해 안전 확인을 할 수 없습니다. 중단합니다.");
if (ref === prodRef) fail("QA 프로젝트가 운영 프로젝트와 같습니다. 운영 DB는 건드리지 않습니다.");
for (const k of ["NEXT_PUBLIC_VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "PUSH_CRON_SECRET"]) if (!push[k]) fail(`.env.push-qa.local에 ${k}가 없습니다`);
const previewHost = (process.env.PREVIEW_URL || "https://ilgalpi-git-feat-web-push-hj-202.vercel.app").replace(/\/$/, "");
if (!/^https:\/\//.test(previewHost) || previewHost.includes("ilgalpi.vercel.app")) fail("PREVIEW_URL은 운영 주소가 아닌 Preview 주소(https)여야 합니다.");

// ---- 점검(읽기 전용) ----
const projects = JSON.parse(run("sb", ["projects", "list", "-o", "json"]));
const qa = projects.find((p) => p.ref === ref);
if (!qa) fail("QA 프로젝트를 찾지 못했습니다.");
ok(`QA Supabase 프로젝트: ${qa.name} (${qa.region}, ${qa.status}) — 운영 프로젝트와 다름`);
console.log(`  - 계정의 Supabase 프로젝트 ${projects.length}개 (무료 플랜 활성 한도 2개)`);
const whoami = run("vc", ["whoami", "--scope", VERCEL_SCOPE]).trim().split("\n").pop();
ok(`Vercel 로그인: ${whoami}`);

const keys = JSON.parse(run("sb", ["projects", "api-keys", `--remote=${ref}`, "--reveal", "-o", "json"]));
const list = Array.isArray(keys) ? keys : keys.keys;
const anon = list.find((k) => k.name === "anon")?.api_key;
const service = list.find((k) => k.name === "service_role")?.api_key;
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
console.log("  - QA DB(" + ref.slice(0, 6) + "…): 0001_init.sql(테이블이 없을 때만) → 0002_push.sql → pg_cron/pg_net 활성화 → 매분 실행 등록");
console.log(`  - Vercel Preview 환경 변수 ${Object.keys(vars).length}개(이름): ${Object.keys(vars).join(", ")}  (브랜치 ${BRANCH} 범위만)`);
console.log(`  - 매분 호출 대상: ${previewHost}/api/push/dispatch`);
console.log("  - 수동으로 남는 것: Google 로그인 설정(QA 프로젝트), 테스트 계정 id를 PUSH_TEST_USER_IDS에 추가");
if (!APPLY) {
  console.log("\n(dry-run) 아무것도 바꾸지 않았습니다. 적용하려면 --apply");
  process.exit(0);
}

// ---- 적용 ----
const q = (sql) => run("sb", ["db", "query", `--remote=${ref}`, "--yes", sql]);
const qf = (file) => run("sb", ["db", "query", `--remote=${ref}`, "--yes", "-f", file]);
const exists = run("sb", ["db", "query", `--remote=${ref}`, "--read-only", "select to_regclass('public.tasks') is not null as ok"]);
if (!/true/.test(exists)) {
  qf("supabase/migrations/0001_init.sql");
  ok("0001_init.sql 적용");
} else ok("기본 테이블이 이미 있어 0001은 건너뜀");
qf("supabase/migrations/0002_push.sql");
ok("0002_push.sql 적용");
q("create extension if not exists pg_cron; create extension if not exists pg_net;");
ok("pg_cron·pg_net 활성화");

const esc = (s) => s.replace(/'/g, "''");
q(`
  delete from vault.secrets where name = 'push_cron_secret';
  select vault.create_secret('${esc(push.PUSH_CRON_SECRET)}', 'push_cron_secret');
  select cron.unschedule(jobid) from cron.job where jobname = 'push-dispatch';
  select cron.schedule('push-dispatch', '* * * * *', $job$
    select net.http_post(
      url := '${esc(previewHost)}/api/push/dispatch',
      headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret'), 'Content-Type', 'application/json'),
      body := '{}'::jsonb
    ) where public.push_has_work();
  $job$);
`);
ok("매분 실행 등록(대상이 있을 때만 호출)");

for (const [key, value] of Object.entries(vars)) {
  run("vc", ["env", "add", key, "--environment", "preview", "--git-branch", BRANCH, "--force", "--yes", "-p", VERCEL_PROJECT, "--scope", VERCEL_SCOPE, ...(key.startsWith("NEXT_PUBLIC_") ? ["--no-sensitive"] : ["--sensitive"])], value);
}
ok(`Vercel Preview 환경 변수 ${Object.keys(vars).length}개 등록(브랜치 ${BRANCH} 범위)`);
console.log("\n완료. Preview를 다시 배포하면 환경 변수가 반영됩니다.");
