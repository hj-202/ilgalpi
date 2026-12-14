/**
 * Google 로그인 버튼. 색·테두리·로고는 Google 브랜드 가이드를 따르므로 공통 `Button`의 3유형과 분리해 두고,
 * 크기만 일갈피 체계에 맞춰 나눈다.
 * - start: 시작 화면(56px). 가이드 크기를 비율 1.3배로 키운 기존 디자인
 * - small: 내 기록(40px, r10, 좌우 16). 가이드 크기 그대로(글자 14/20 Medium, 로고 20, 간격 10)
 */
const SIZE = {
  start: { button: "min-h-14 rounded-2xl border-[#747775] text-[#1f1f1f] text-head-xs", logo: 26, label: "ml-[13px]" },
  small: { button: "relative h-10 rounded-[10px] border-gray-600 text-ink text-body-md/5 after:absolute after:inset-x-0 after:-inset-y-[3px] after:content-['']", logo: 20, label: "ml-2.5" },
} as const;

export default function GoogleLoginButton({
  size,
  dimmed,
  className = "",
  ...props
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  size: keyof typeof SIZE;
  /** 비활성처럼 흐리게 보인다 */
  dimmed?: boolean;
}) {
  const s = SIZE[size];
  return (
    <button
      {...props}
      type="button"
      className={`inline-flex w-full items-center justify-center whitespace-nowrap border bg-white px-4 font-medium transition-colors hover:bg-[#f8f8f8] ${s.button} ${dimmed ? "opacity-60" : ""} ${className}`}
    >
      <GoogleG size={s.logo} />
      <span className={s.label}>Google로 계속하기</span>
    </button>
  );
}

/** Google 공식 컬러 "G" 로고 */
function GoogleG({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className="shrink-0" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
