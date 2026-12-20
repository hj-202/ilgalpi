import Image from "next/image";

/* Figma MVP v1.1에서 내보낸 커스텀 아이콘(public/icons). 형태·컬러·그라데이션을 바꾸지 않고 크기만 지정한다 */
export type AssetName = "icon_empty_task" | "icon_empty_history" | "icon_ai_sparkle" | "icon_calendar";

export function AssetIcon({ name, size, className = "" }: { name: AssetName; size: number; className?: string }) {
  return <Image src={`/icons/${name}.svg`} width={size} height={size} alt="" aria-hidden unoptimized loading="eager" className={`shrink-0 ${className}`} />;
}

/** 워드마크 `일갈피.` (Figma 벡터 원본, 75×24) */
export function Logo({ height = 24, className = "" }: { height?: number; className?: string }) {
  return <Image src="/logo.svg" width={(height * 75) / 24} height={height} alt="일갈피." unoptimized loading="eager" className={className} />;
}

/** 전체 완료 날짜의 Emerald 체크 배지 (Figma DayCell `전체완료`) */
export function CompleteBadge({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden>
      <path
        d="M15.4055 1.21099C16.9006 -0.0630632 19.0994 -0.0630636 20.5945 1.21099L22.8313 3.11717C23.4719 3.66313 24.2685 3.99308 25.1075 4.06003L28.0371 4.29381C29.9951 4.45006 31.5499 6.00491 31.7062 7.96294L31.94 10.8925C32.0069 11.7315 32.3369 12.5281 32.8828 13.1687L34.789 15.4055C36.0631 16.9006 36.0631 19.0994 34.789 20.5945L32.8828 22.8313C32.3369 23.4719 32.0069 24.2685 31.94 25.1075L31.7062 28.0371C31.5499 29.9951 29.9951 31.5499 28.0371 31.7062L25.1075 31.94C24.2685 32.0069 23.4719 32.3369 22.8313 32.8828L20.5945 34.789C19.0994 36.0631 16.9006 36.0631 15.4055 34.789L13.1687 32.8828C12.5281 32.3369 11.7315 32.0069 10.8925 31.94L7.96295 31.7062C6.00491 31.5499 4.45006 29.9951 4.29381 28.0371L4.06003 25.1075C3.99308 24.2685 3.66313 23.4719 3.11717 22.8313L1.21099 20.5945C-0.0630632 19.0994 -0.0630636 16.9006 1.21099 15.4055L3.11717 13.1687C3.66313 12.5281 3.99308 11.7315 4.06003 10.8925L4.29381 7.96295C4.45006 6.00491 6.00491 4.45006 7.96294 4.29381L10.8925 4.06003C11.7315 3.99308 12.5281 3.66313 13.1687 3.11717L15.4055 1.21099Z"
        fill="var(--color-primary)"
      />
      <path d="M10.5 18.3501L15.3 23.1501L24.5 13.3501" stroke="var(--color-white)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** 초기화·다시 추천받기 공통 아이콘 (Figma `리셋아이콘` 원본, 20px · 1.4 stroke) */
export function ResetIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" className="shrink-0" aria-hidden>
      <path d="M9.48211 2.5169C5.34985 2.80285 2.23181 6.38452 2.51777 10.5168C2.80372 14.649 6.38539 17.7671 10.5176 17.4811C14.6499 17.1952 17.7679 13.6135 17.482 9.48124C17.2924 6.74094 15.6534 4.44667 13.3656 3.29533" />
      <path d="M16.875 2.8125H13.125V6.5625" strokeLinejoin="round" />
    </svg>
  );
}

export function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
      <path d="M8 3v10M3 8h10" />
    </svg>
  );
}


/** 작은 �divron(Figma 원본 icon_chevron_sm 경로, 16px). 색은 currentColor라 Text Button 상태 컬러를 따른다. 기본은 왼쪽을 향하며 `flip`이면 오른쪽 */
export function ChevronSmIcon({ flip = false }: { flip?: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden className={`shrink-0 ${flip ? "-scale-x-100" : ""}`}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M10.1381 3.52827C10.3984 3.78862 10.3984 4.21073 10.1381 4.47108L6.60948 7.99967L10.1381 11.5283C10.3984 11.7886 10.3984 12.2107 10.1381 12.4711C9.87772 12.7314 9.45561 12.7314 9.19526 12.4711L5.19526 8.47108C4.93491 8.21073 4.93491 7.78862 5.19526 7.52827L9.19526 3.52827C9.45561 3.26792 9.87772 3.26792 10.1381 3.52827Z"
        fill="currentColor"
      />
    </svg>
  );
}
