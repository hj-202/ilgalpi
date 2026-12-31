/*
 * 공통 버튼: Primary = Brand Solid(Blue 500), Secondary = Brand Outline(Blue 500), Tertiary = Neutral Fill(Gray 100), Danger = Red(할 일 삭제 확인은 Primary를 쓴다).
 * Hover와 Pressed는 같은 스타일이다(hover는 마우스가 있는 환경에서만 적용). Secondary만 1px inset 그림자 테두리라 너비·패딩이 변하지 않는다.
 * disabled 속성은 브라우저가 클릭·터치 이벤트를 차단한다. enabled:가 붙어 Disabled에서는 Hover·Pressed가 적용되지 않는다.
 */
export type ButtonVariant = "primary" | "secondary" | "tertiary" | "danger";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-btn-primary text-white enabled:hover:bg-btn-primary-hover enabled:active:bg-btn-primary-hover disabled:bg-btn-primary-disabled disabled:text-btn-primary-disabled-ink",
  secondary: "bg-white text-btn-secondary-ink shadow-[inset_0_0_0_1px_var(--color-btn-secondary-border)] enabled:hover:bg-btn-secondary-hover enabled:hover:text-btn-secondary-hover-ink enabled:hover:shadow-[inset_0_0_0_1px_var(--color-btn-secondary-hover-border)] enabled:active:bg-btn-secondary-hover enabled:active:text-btn-secondary-hover-ink enabled:active:shadow-[inset_0_0_0_1px_var(--color-btn-secondary-hover-border)] disabled:text-btn-secondary-disabled-ink disabled:shadow-[inset_0_0_0_1px_var(--color-btn-secondary-disabled-border)]",
  tertiary: "bg-btn-tertiary text-btn-tertiary-ink enabled:hover:bg-btn-tertiary-hover enabled:active:bg-btn-tertiary-hover disabled:bg-btn-tertiary-disabled disabled:text-btn-tertiary-disabled-ink",
  danger: "bg-btn-danger text-white enabled:hover:bg-btn-danger-hover enabled:active:bg-btn-danger-hover",
};

/** 시각적 높이는 유지하면서 위아래의 투명 영역으로 터치 높이 44px를 확보한다 */
const HIT = "relative after:absolute after:inset-x-0 after:min-w-11 after:content-['']";

/** 너비는 기본 Hug. 채우려면 호출하는 쪽에서 `w-full`·`flex-1`을 준다 */
const SIZE = {
  xsmall: `h-8 gap-1 rounded-lg px-3 text-caption-md ${HIT} after:-inset-y-1.5`,
  small: `h-10 gap-1.5 rounded-[10px] px-4 text-body-md ${HIT} after:-inset-y-0.5`,
  medium: "h-12 gap-1.5 rounded-xl px-6 text-body-lg",
  large: "h-[52px] gap-1.5 rounded-xl px-8 text-head-xs/[26px]", // Label/lg-semibold의 행간 26
} as const;

export type ButtonSize = keyof typeof SIZE;

/** 하단 CTA가 두 개일 때 왼쪽 보조 버튼(초기화·취소·할 일 목록·추천 결과)의 공통 너비 */
export const SECONDARY_CTA = "w-[113px] shrink-0 px-5!";

function buttonClass(variant: ButtonVariant, size: ButtonSize) {
  return `inline-flex items-center justify-center whitespace-nowrap font-semibold disabled:cursor-not-allowed ${SIZE[size]} ${VARIANT[variant]}`;
}

export default function Button({
  variant = "primary",
  size = "medium",
  iconLeft,
  iconRight,
  className = "",
  type = "button",
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** 아이콘 크기: XSmall 16px, 그 외 20px (Figma 컴포넌트). 없으면 영역과 간격도 생기지 않는다 */
  iconLeft?: React.ReactNode;
  iconRight?: React.ReactNode;
}) {
  return (
    <button {...props} type={type} className={`${buttonClass(variant, size)} ${className}`}>
      {iconLeft}
      {children}
      {iconRight}
    </button>
  );
}

/*
 * Text Button: 크기·패딩·아이콘 위치는 호출하는 쪽의 className이 정한다(이 컴포넌트는 컬러·상태만 담당).
 * 글자와 함께 쓰는 아이콘은 currentColor라 같은 상태 컬러를 따른다. Hover·Pressed 밑줄은 없다.
 * hover는 마우스가 있는 환경에서만 적용되어 모바일에서 터치 후 Hover 색이 남지 않는다.
 * - neutral: 일반 이동·보조 액션 (Gray 900 → Hover/Pressed Blue 500)
 * - brand: '+ 추가' 같은 인라인 액션 (Blue 500 → Hover/Pressed Blue 700)
 */
export type TextButtonVariant = "neutral" | "brand";

const TEXT_VARIANT: Record<TextButtonVariant, string> = {
  neutral: "text-ink hover:text-link-neutral-hover active:text-link-neutral-hover disabled:text-disabled",
  brand: "text-link-brand hover:text-link-brand-hover active:text-link-brand-hover disabled:text-disabled",
};

export function TextButton({
  variant = "neutral",
  className = "",
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: TextButtonVariant }) {
  return <button {...props} type={type} className={`${TEXT_VARIANT[variant]} disabled:cursor-not-allowed ${className}`} />;
}
