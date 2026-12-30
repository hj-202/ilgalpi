"use client";

import {
  DUE_MODE_OPTIONS,
  EFFORT_OPTIONS,
  IMPORTANCE_LABEL,
  type DueMode,
} from "@/lib/constants";
import { formatDotDate, formatKoreanTime } from "@/lib/date";
import type { Effort, Importance } from "@/lib/types";
import { DueTimeField } from "./DueSheet";
import { AssetIcon } from "./icons";
import { inputClass, OptionChip } from "./ui";

export interface ConditionValue {
  importance: Importance;
  effort: Effort | null;
  dueMode: DueMode;
  dueDate: string | null;
  dueTime: string | null;
  /** 사용자가 '날짜 지정'에서 직접 고른 날짜·시간. 오늘까지로 잠시 바꿨다가 돌아올 때만 복원하고, 오늘 날짜를 자동으로 채우지 않는다 */
  customDate: string | null;
  customTime: string | null;
}

export const DEFAULT_CONDITION: ConditionValue = {
  importance: "medium",
  effort: null,
  dueMode: "none",
  dueDate: null,
  dueTime: null,
  customDate: null,
  customTime: null,
};

const IMPORTANCE_VALUES: Importance[] = ["low", "medium", "high"];

export const conditionLabel = "mb-2 block text-body-md font-medium text-ink";
/** 편집 값 → 저장할 완료 기한. 날짜가 없으면 시간도 없다(시간만 저장되지 않는다) */
export function dueFromCondition(
  c: ConditionValue,
  today: string,
): { dueDate: string | null; dueTime: string | null } {
  const dueDate =
    c.dueMode === "today" ? today : c.dueMode === "custom" ? c.dueDate : null;
  return { dueDate, dueTime: dueDate ? c.dueTime : null };
}

/**
 * 중요도 / 예상 소요시간 / 완료 기한 선택 (신규 등록과 할 일 수정이 함께 쓴다).
 * '오늘까지'는 바로 아래에서 마감 시간을 선택적으로 추가하고, '날짜 지정'은 날짜 필드를 누르면 같은 시트 안의 완료 기한 화면(onOpenDue)으로 전환된다.
 */
export default function ConditionFields({
  value,
  onChange,
  today,
  onOpenDue,
  hideUnknownEffort = false,
  hideDue = false,
}: {
  value: ConditionValue;
  onChange: (next: ConditionValue) => void;
  today: string;
  /** '날짜 지정' 날짜 필드를 눌렀을 때: 같은 시트 안에서 완료 기한 화면으로 전환 */
  onOpenDue: () => void;
  /** 온보딩 예시 화면 전용: '미정' 칩을 뺀다. 실제 등록·수정 시트는 쓰지 않는다 */
  hideUnknownEffort?: boolean;
  /** 온보딩 예시 화면 전용: '완료 기한' 항목 전체를 뺀다 */
  hideDue?: boolean;
}) {
  // 화면에 보이지 않는 값이 남지 않게 한다.
  // 없음 → 날짜·시간·직접 지정 기억을 모두 해제 / 오늘까지 → 오늘 날짜, 시간은 해제(이후 추가) / 날짜 지정 → 직접 고른 값만 복원(없으면 비어 있음)
  const selectDue = (mode: DueMode) => {
    if (mode === value.dueMode) return;
    const wasCustom = value.dueMode === "custom";
    const mem = wasCustom
      ? { customDate: value.dueDate, customTime: value.dueTime }
      : { customDate: value.customDate, customTime: value.customTime };
    if (mode === "none")
      onChange({
        ...value,
        dueMode: mode,
        dueDate: null,
        dueTime: null,
        customDate: null,
        customTime: null,
      });
    else if (mode === "today")
      onChange({
        ...value,
        ...mem,
        dueMode: mode,
        dueDate: today,
        dueTime: null,
      });
    else
      onChange({
        ...value,
        dueMode: mode,
        dueDate: mem.customDate,
        dueTime: mem.customDate ? mem.customTime : null,
      });
  };

  return (
    <>
      <div>
        <span className={conditionLabel}>중요도</span>
        <div className="flex flex-wrap gap-[6px]">
          {IMPORTANCE_VALUES.map((v) => (
            <OptionChip
              key={v}
              selected={value.importance === v}
              onClick={() => onChange({ ...value, importance: v })}
            >
              {IMPORTANCE_LABEL[v]}
            </OptionChip>
          ))}
        </div>
      </div>

      <div>
        <span className={conditionLabel}>예상 소요 시간</span>
        <div className="flex flex-wrap gap-[6px]">
          {EFFORT_OPTIONS.map((o) => (
            <OptionChip
              key={o.value}
              selected={value.effort === o.value}
              onClick={() => onChange({ ...value, effort: o.value })}
            >
              {o.label}
            </OptionChip>
          ))}
          {!hideUnknownEffort && (
            <OptionChip
              selected={value.effort === null}
              onClick={() => onChange({ ...value, effort: null })}
            >
              미정
            </OptionChip>
          )}
        </div>
      </div>

      {!hideDue && (
        <div>
          <span className={conditionLabel}>완료 기한</span>
          <div className="flex flex-wrap gap-[6px]">
            {DUE_MODE_OPTIONS.map((o) => (
              <OptionChip
                key={o.value}
                selected={value.dueMode === o.value}
                onClick={() => selectDue(o.value)}
              >
                {o.label}
              </OptionChip>
            ))}
          </div>
          {value.dueMode === "custom" && (
            <button
              type="button"
              onClick={onOpenDue}
              aria-haspopup="dialog"
              aria-label="완료 기한 날짜 선택"
              data-field
              className={`${inputClass} mt-2 flex w-full items-center justify-between gap-1 whitespace-nowrap text-left`}
            >
              <span
                className={`min-w-0 truncate ${value.dueDate ? "" : "text-faint"}`}
              >
                {value.dueDate
                  ? `${formatDotDate(value.dueDate)}${value.dueTime ? ` ${formatKoreanTime(value.dueTime)}` : ""}`
                  : "완료 기한을 선택해 주세요"}
              </span>
              <AssetIcon name="icon_calendar" size={20} />
            </button>
          )}
          {value.dueMode === "today" && (
            <DueTimeField
              time={value.dueTime}
              onChange={(t) => onChange({ ...value, dueTime: t })}
              className="mt-2"
            />
          )}
        </div>
      )}
    </>
  );
}
