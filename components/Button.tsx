/*
 * 공통 버튼: Primary = Neutral Solid(Gray 900), Secondary = Brand Outline(Emerald 600), Tertiary = Neutral Outline(Gray 400 테두리).
 * Hover와 Pressed는 같은 스타일이다(hover는 마우스가 있는 환경에서만 적용). 크기·패딩·라운드는 유지하고 컬러만 바뀐다.
 * disabled 속성은 브라우저가 클릭·터치 이벤트를 차단한다.
 */
export type ButtonVariant = "primary" | "secondary" | "tertiary";

/* Outline 계열은 1px inset 그림자로 테두리를 그려 너비·패딩이 변하지 않는다. enabled:가 붙어 Disabled에서는 Hover·Pressed가 적용되지 않는다 */
const OUTLINE_DISABLED =
  "disabled:bg-transparent disabled:text-btn-outline-disabled-ink disabled:shadow-[inset_0_0_0_1px_var(--color-btn-outline-disabled-border)]";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-btn-primary text-white hover:bg-btn-primary-hover active:bg-btn-primary-hover disabled:bg-btn-primary-disabled disabled:text-white",
  secondary: `bg-white text-btn-secondary-ink shadow-[inset_0_0_0_1px_var(--color-btn-secondary-border)] enabled:hover:bg-btn-secondary-hover enabled:hover:text-btn-secondary-hover-ink enabled:hover:shadow-[inset_0_0_0_1px_var(--color-btn-secondary-hover-border)] enabled:active:bg-btn-secondary-hover enabled:active:text-btn-secondary-hover-ink enabled:active:shadow-[inset_0_0_0_1px_var(--color-btn-secondary-hover-border)] ${OUTLINE_DISABLED}`,
  tertiary: `bg-white text-btn-tertiary-ink shadow-[inset_0_0_0_1px_var(--color-btn-tertiary-border)] enabled:hover:bg-btn-tertiary-hover enabled:hover:text-btn-tertiary-hover-ink enabled:hover:shadow-[inset_0_0_0_1px_var(--color-btn-tertiary-hover-border)] enabled:active:bg-btn-tertiary-hover enabled:active:text-btn-tertiary-hover-ink enabled:active:shadow-[inset_0_0_0_1px_var(--color-btn-tertiary-hover-border)] ${OUTLINE_DISABLED}`,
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
 * - neutral: 일반 이동·보조 액션 (Gray 900 → Hover/Pressed Emerald 600)
 * - brand: '+ 추가' 같은 인라인 액션 (Emerald 500 → Hover/Pressed Emerald 700)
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
