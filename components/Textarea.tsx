"use client";

import type { ReactNode, TextareaHTMLAttributes } from "react";

/**
 * 공통 Textarea(Figma `Text Area`): r12 · 안쪽 16 · Gray 300 1px · 크기 조절 없음, 글자 수는 입력창 밖 오른쪽 아래.
 * 입력 글자는 16px이다(iOS가 16px 미만 입력창을 자동 확대). 빈 상태의 안내 문구는 시안대로 14px.
 * 높이·placeholder·최대 글자 수는 화면별로 정한다.
 */
export default function Textarea({
  value,
  onValueChange,
  maxLength,
  heightClass = "h-[120px]",
  footer,
  ...props
}: {
  value: string;
  onValueChange: (value: string) => void;
  maxLength: number;
  heightClass?: string;
  /** 글자 수 왼쪽에 둘 내용(오류 안내 등) */
  footer?: ReactNode;
} & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange" | "maxLength" | "className">) {
  return (
    <div className="flex flex-col gap-2">
      <textarea
        {...props}
        value={value}
        maxLength={maxLength}
        onChange={(e) => onValueChange(e.target.value.slice(0, maxLength))}
        className={`block w-full resize-none rounded-xl border border-border bg-white p-4 text-body-lg text-ink placeholder:text-body-md placeholder:text-faint ${heightClass}`}
      />
      <div className="flex items-start justify-between gap-2 text-body-md text-subtle">
        <div className="min-w-0">{footer}</div>
        <span data-counter className="flex shrink-0 gap-0.5">
          <strong className="font-bold text-ink">{value.length}</strong>
          <span>/</span>
          <span>{maxLength}</span>
        </span>
      </div>
    </div>
  );
}
