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

export const isPreview = isPreviewDeploy(
  process.env.NEXT_PUBLIC_DEPLOY_ENV,
  typeof window === "undefined" ? undefined : window.location?.hostname,
);

export const collectAnalytics = shouldCollectAnalytics(
  process.env.NEXT_PUBLIC_DEPLOY_ENV,
  typeof window === "undefined" ? undefined : window.location?.hostname,
);
