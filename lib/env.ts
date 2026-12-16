/*
 * 배포 환경 판별. Preview 배포에서는 운영 데이터(Mixpanel·Supabase)에 아무것도 쓰지 않는다.
 * NEXT_PUBLIC_DEPLOY_ENV는 빌드 시 Vercel의 VERCEL_ENV를 인라인한 값(next.config.ts)이다.
 * 값이 비어 있으면(시스템 환경 변수 미노출) 접속 도메인으로 한 번 더 막는다. localhost는 영향받지 않는다.
 */
export const PRODUCTION_HOST = "ilgalpi.vercel.app";

export function isPreviewDeploy(deployEnv: string | undefined, host: string | undefined): boolean {
  if (deployEnv) return deployEnv === "preview";
  return !!host && host.endsWith(".vercel.app") && host !== PRODUCTION_HOST;
}

/**
 * 운영 Mixpanel 프로젝트로 이벤트를 보내도 되는 환경인지. 실제 운영 배포에서만 true다.
 * - Vercel 운영 빌드(VERCEL_ENV=production)이거나, 환경 값이 비어 있을 때 운영 도메인에서 열린 경우
 * - localhost·127.0.0.1·사설 IP·Preview 배포는 모두 false(로컬 테스트가 운영 지표에 섞이지 않게 한다)
 * Supabase(로그인·동기화)에는 영향을 주지 않으므로 isPreview와 따로 판단한다.
 */
export function shouldCollectAnalytics(deployEnv: string | undefined, host: string | undefined): boolean {
  if (deployEnv) return deployEnv === "production";
  return host === PRODUCTION_HOST;
}

/** QA 표시. `?qa=1`로 접속하면 그 탭(세션)이 끝날 때까지 이동·새로고침 후에도 유지된다 */
export const QA_SESSION_KEY = "ilgalpi:qa-session";

/**
 * QA 세션인지 판별한다. URL에 `qa=1`이 있으면 sessionStorage에 표시를 남겨 같은 탭의 이후 이동·새로고침에서도 유지한다.
 * sessionStorage를 쓸 수 없으면 현재 URL만 본다. 이 함수는 Mixpanel SDK를 불러오기 전에 호출되어야 한다.
 */
export function detectQaSession(
  search: string | undefined,
  storage: Pick<Storage, "getItem" | "setItem"> | undefined,
): boolean {
  const fromUrl = !!search && new URLSearchParams(search).get("qa") === "1";
  try {
    if (fromUrl) storage?.setItem(QA_SESSION_KEY, "1");
    return fromUrl || storage?.getItem(QA_SESSION_KEY) === "1";
  } catch {
    return fromUrl;
  }
}

export const isQaSession = (() => {
  if (typeof window === "undefined") return false;
  let storage: Storage | undefined;
  try {
    storage = window.sessionStorage;
  } catch {
    storage = undefined;
  }
  return detectQaSession(window.location?.search, storage);
})();

export const isPreview = isPreviewDeploy(
  process.env.NEXT_PUBLIC_DEPLOY_ENV,
  typeof window === "undefined" ? undefined : window.location?.hostname,
);

/** 운영 환경이어도 QA 세션(`?qa=1`)이면 수집하지 않는다. 일반 사용자에게는 영향이 없다 */
export const collectAnalytics =
  !isQaSession &&
  shouldCollectAnalytics(process.env.NEXT_PUBLIC_DEPLOY_ENV, typeof window === "undefined" ? undefined : window.location?.hostname);
