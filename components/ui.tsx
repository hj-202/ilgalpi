"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from "react";
import { ratePct } from "@/lib/stats";
import { AssetIcon } from "./icons";

/**
 * 공통 Input(Figma `input_text`): 40px · r8 · 좌우 16 · Gray 300 1px. 포커스 테두리는 globals.css에서 한 겹으로 그린다.
 * 글자는 시안(14/20)과 달리 16px이다: iOS가 16px 미만 입력창을 자동 확대하기 때문(의도한 예외).
 */
export const inputClass = "h-10 rounded-lg border border-border bg-white px-4 text-body-lg text-ink placeholder:text-faint";

/** 정보 태그(읽기 전용): Light Gray Fill. strong은 추천 결과의 진한 글자 */
export function Chip({
  children,
  tone = "default",
}: {
  children: ReactNode;
  tone?: "default" | "strong" | "warn";
}) {
  const style = tone === "warn" ? "bg-danger-soft text-danger-ink" : tone === "strong" ? "bg-chip text-secondary" : "bg-chip text-subtle";
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-3 py-1 text-caption-md ${style}`}>{children}</span>;
}

/** 선택 칩(조건·작업 가능 시간 공용). 36px, 투명 영역으로 터치 높이 44px */
export function OptionChip({
  selected,
  onClick,
  children,
  disabled,
}: {
  selected: boolean;
  onClick: () => void;
  /** 너비 계산에 그대로 쓰므로 문자열만 받는다 */
  children: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={`relative h-9 whitespace-nowrap rounded-full border px-4 text-caption-md transition-colors after:absolute after:-inset-y-1 after:inset-x-0 after:content-[''] disabled:opacity-40 ${
        selected ? "border-primary bg-primary-soft font-semibold text-primary-ink" : "border-border bg-white text-secondary"
      }`}
    >
      {/* 두 상태(Regular·SemiBold) 중 넓은 글자 너비를 보이지 않게 확보해, 선택이 바뀌어도 칩이 움직이지 않는다.
          띄어쓰기가 있는 라벨은 Regular가 더 넓을 수 있어 둘 다 겹쳐 둔다 */}
      <span
        data-label={children}
        className="grid justify-items-center before:invisible before:col-start-1 before:row-start-1 before:h-0 before:font-semibold before:content-[attr(data-label)] after:invisible after:col-start-1 after:row-start-1 after:h-0 after:font-normal after:content-[attr(data-label)]"
      >
        <span className="col-start-1 row-start-1">{children}</span>
      </span>
    </button>
  );
}

/** 주간/월간 전환 */
export function Segmented<K extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: K;
  options: ReadonlyArray<readonly [K, string]>;
  onChange: (key: K) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex shrink-0 gap-0.5 rounded-full bg-chip p-1">
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`relative h-8 whitespace-nowrap rounded-full px-3 text-caption-md after:absolute after:-inset-y-1.5 after:inset-x-0 after:content-[''] ${
            value === key ? "bg-white font-semibold text-ink shadow-[0_1px_5px_rgba(0,0,0,0.05)]" : "text-subtle"
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function HomeIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M10.7 3.2a2 2 0 0 1 2.6 0l7 6a2 2 0 0 1 .7 1.5V19a2 2 0 0 1-2 2h-3.500a1 1 0 0 1-1-1v-4.500a1 1 0 0 0-1-1h-3a1 1 0 0 0-1 1V20a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2v-8.300a2 2 0 0 1 .7-1.500z" />
    </svg>
  );
}

/** 내 기록 메뉴: 기록·통계를 연상시키는 막대 아이콘 */
export function RecordIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <rect x="3" y="11" width="5" height="10" rx="1.500" />
      <rect x="9.500" y="7" width="5" height="14" rx="1.500" />
      <rect x="16" y="3" width="5" height="18" rx="1.500" />
    </svg>
  );
}

export function CloseIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

/** 바텀시트·모달 헤더의 닫기 버튼: 아이콘 24px, 터치 영역 44px. 아이콘 오른쪽 끝이 헤더 오른쪽 패딩 선에 오도록 음수 여백을 둔다 */
export function HeaderCloseButton({ onClick, className = "-mr-2.5 grid h-11 w-11 place-items-center text-subtle" }: { onClick: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label="닫기" className={className}>
      <CloseIcon size={24} />
    </button>
  );
}

export function ChevronIcon({ dir, size = 20 }: { dir: "left" | "right" | "down" | "up"; size?: number }) {
  const d = { left: "M15 18 9 12l6-6", right: "M9 18l6-6-6-6", down: "M6 9l6 6 6-6", up: "M6 15l6-6 6 6" }[dir];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

/** 더보기(···) 아이콘: 둥근 Fill 점 3개 */
export function MoreIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <circle cx="5" cy="12" r="2.2" />
      <circle cx="12" cy="12" r="2.2" />
      <circle cx="19" cy="12" r="2.2" />
    </svg>
  );
}

/** 수정하기(연필) Rounded Fill 아이콘 */
export function EditFillIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M14.9 4.6a2.4 2.4 0 0 1 3.4 0l1.1 1.1a2.4 2.4 0 0 1 0 3.4l-9.2 9.2a3 3 0 0 1-1.4.8l-3.6.9a1 1 0 0 1-1.2-1.2l.9-3.6a3 3 0 0 1 .8-1.4z" />
      <rect x="4" y="19.2" width="16" height="2.4" rx="1.2" />
    </svg>
  );
}

/** 다른 날로 이동(단순 오른쪽 화살표) Rounded Fill 아이콘 */
export function MoveArrowFillIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M5 9.5h7V6.2a1 1 0 0 1 1.7-.7l6 5.8a1 1 0 0 1 0 1.4l-6 5.8a1 1 0 0 1-1.7-.7V14.5H5a1.5 1.5 0 0 1-1.5-1.5v-2A1.5 1.5 0 0 1 5 9.5z" />
    </svg>
  );
}

/** 삭제하기(휴지통) Rounded Fill 아이콘 */
export function TrashFillIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <rect x="9" y="2.8" width="6" height="3.4" rx="1.7" />
      <rect x="3.5" y="5" width="17" height="2.8" rx="1.4" />
      <path d="M5.6 9.4h12.8l-.8 9.9a3 3 0 0 1-3 2.7H9.4a3 3 0 0 1-3-2.7z" />
    </svg>
  );
}

export function CloudIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9.5a4 4 0 0 1-.5 8.5z" />
    </svg>
  );
}

const FILL_ICONS = {
  done: (
    <svg viewBox="0 0 48 48" width="34" height="34" aria-hidden>
      <path d="M10 25l9 9L39 14" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  ),
};

const EMPTY_ICONS = {
  task: <AssetIcon name="icon_empty_task" size={40} />,
  // Figma `empty_graph`(33.33×30) 원본 비율 그대로
  history: <Image src="/icons/icon_empty_graph.svg" width={33.3333} height={30} alt="" aria-hidden unoptimized loading="eager" className="shrink-0" />,
  done: FILL_ICONS.done,
};

/** 공통 Empty state: White + Outline 카드, 연한 Gray 라운드 아이콘 컨테이너 / 제목 / 설명 / CTA */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className = "",
}: {
  icon: keyof typeof EMPTY_ICONS;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col items-center gap-4 rounded-[20px] border border-line bg-white px-6 py-8 text-center ${className}`}>
      <div className="grid h-[72px] w-[72px] place-items-center rounded-3xl bg-chip text-primary">{EMPTY_ICONS[icon]}</div>
      <div className="flex flex-col gap-1">
        <strong className="block text-body-lg font-semibold">{title}</strong>
        {description && <p className="text-body-md text-subtle">{description}</p>}
      </div>
      {action}
    </div>
  );
}

// ---------- 모달 ----------

const FOCUSABLE = 'a[href],button:not([disabled]),textarea,input:not([type="hidden"]),select,[tabindex]:not([tabindex="-1"])';

/** aria-modal 다이얼로그: 열면 포커스 이동·유지, Esc로 닫기, 닫으면 호출한 요소로 포커스 복귀 */
export function Modal({
  title,
  onClose,
  children,
  dismissible = true,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  dismissible?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const node = ref.current;
    node?.querySelector<HTMLElement>("textarea,input,button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dismissible) {
        e.stopPropagation();
        closeRef.current();
      }
      if (e.key === "Tab" && node) {
        const items = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)];
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, [dismissible]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-[18px]"
      onMouseDown={(e) => {
        if (dismissible && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[90dvh] w-full max-w-[364px] overflow-y-auto rounded-[20px] bg-white p-[21px] shadow-[0_14px_60px_rgba(0,0,0,0.2)]"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="text-head-xs font-bold">
            {title}
          </h2>
          {dismissible && (
            <button type="button" onClick={onClose} aria-label="닫기" className="-m-2.5 p-2.5 text-subtle active:text-ink">
              <CloseIcon size={24} />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

// ---------- 토스트 ----------

let toastMessage: string | null = null;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
const toastListeners = new Set<() => void>();

export function showToast(message: string) {
  toastMessage = message;
  toastListeners.forEach((l) => l());
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastMessage = null;
    toastListeners.forEach((l) => l());
  }, 2700);
}

export function ToastHost() {
  const msg = useSyncExternalStore(
    (l) => {
      toastListeners.add(l);
      return () => toastListeners.delete(l);
    },
    () => toastMessage,
    () => null,
  );
  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-24 z-[80] flex justify-center px-4">
      {msg && (
        <div className="max-w-[min(90vw,340px)] rounded-[11px] bg-selected px-[17px] py-2.5 text-center text-caption-md text-white shadow-[0_8px_30px_rgba(0,0,0,0.2)]">
          {msg}
        </div>
      )}
    </div>
  );
}

/** 완료 진행 바: 16px, 연한 Track + Teal 그라데이션 */
export function ProgressBar({ done, total }: { done: number; total: number }) {
  const pct = ratePct(done, total);
  return (
    <div className="h-4 overflow-hidden rounded-full bg-progress-track" role="progressbar" aria-label="완료율" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-linear-to-r from-progress-from to-progress-to transition-[width] duration-200" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** 온보딩·시작 화면 공통 카피 스타일(메인 24px Bold, 서브 16px) */
export const introTitle = "text-balance text-head-md font-bold text-ink";
export const introSub = "text-body-lg text-subtle";
