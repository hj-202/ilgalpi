/*
 * 공통 버튼 3유형(Figma MVP v1.1) × 4크기. Default / Pressed / Disabled만 정의하며 Hover 스타일은 두지 않는다.
 * disabled 속성은 브라우저가 클릭·터치 이벤트를 차단한다.
 */
export type ButtonVariant = "primary" | "secondary" | "tertiary";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-primary text-white active:bg-primary-pressed disabled:bg-primary-disabled disabled:text-white",
  secondary: "bg-selected text-white active:bg-selected-pressed disabled:bg-border disabled:text-white",
  tertiary: "bg-chip text-selected active:bg-line disabled:bg-line disabled:text-disabled",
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
