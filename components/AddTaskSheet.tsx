"use client";

import { useEffect, useRef, useState } from "react";
import { addTask } from "@/hooks/useAppStore";
import { track } from "@/lib/analytics";
import { TITLE_MAX } from "@/lib/constants";
import { DEFAULT_CONDITION, dueFromCondition, type ConditionValue } from "./ConditionFields";
import { ConditionSheetFrame } from "./ConditionSheet";
import { AssetIcon, ResetIcon } from "./icons";
import { inputClass } from "./ui";

export const SAVE_FAILED_MESSAGE = "저장하지 못했어요. 입력한 내용은 그대로 두었어요. 브라우저 저장 공간을 확인한 뒤 다시 시도해 주세요.";

/** 할 일 입력 + 추천 조건(선택)을 한 시트에서 입력하고 `추가하기` 한 번으로 함께 저장한다. AI 추천은 실행하지 않는다 */
export default function AddTaskSheet({
  plannedDate,
  today,
  onClose,
}: {
  plannedDate: string;
  today: string;
  onClose: () => void;
}) {
  const [title, setTitle] = useState("");
  const [cond, setCond] = useState<ConditionValue>(DEFAULT_CONDITION);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false); // 한 번의 입력 동안 Entry Started를 1회만 기록
  const saved = useRef(false); // 연속 탭으로 같은 할 일이 두 번 저장되지 않게 한다

  const input = useRef<HTMLInputElement>(null);
  // 시트가 패널에 포커스를 준 뒤 입력창으로 옮긴다(처음 열릴 때만)
  useEffect(() => {
    const id = requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(id);
  }, []);

  const submit = (): boolean => {
    if (saved.current) return false;
    const trimmed = title.trim();
    if (!trimmed) return (setError("할 일을 입력해 주세요"), false);
    if (trimmed.length > TITLE_MAX) return (setError(`${TITLE_MAX}자 이내로 입력해 주세요`), false);
    if (cond.dueMode === "custom" && !cond.dueDate) return (setError("완료 날짜를 선택해 주세요"), false);
    saved.current = true;
    let ok = false;
    try {
      ok = addTask({ title: trimmed, plannedDate, importance: cond.importance, effort: cond.effort, ...dueFromCondition(cond, today) });
    } catch {
      ok = false;
    }
    if (!ok) {
      saved.current = false;
      setError(SAVE_FAILED_MESSAGE);
    }
    return ok;
  };

  return (
    <ConditionSheetFrame
      title="할 일 추가"
      titleId="add-task-title"
      cond={cond}
      onCond={(next) => {
        setCond(next);
        setError(null);
      }}
      today={today}
      error={error}
      confirmLabel="추가하기"
      confirmDisabled={!title.trim()}
      onConfirm={submit}
      onClose={onClose}
      secondary={{
        label: "초기화",
        icon: <ResetIcon />,
        onClick: () => {
          setCond(DEFAULT_CONDITION); // 추천 조건만 기본값으로, 입력한 할 일은 유지
          setError(null);
        },
      }}
      top={
        <>
          <div className="flex flex-col gap-2">
            <label htmlFor="add-task-input" className="text-body-lg font-semibold">
              할 일
            </label>
            <input
              id="add-task-input"
              ref={input}
              value={title}
              maxLength={TITLE_MAX + 20}
              onChange={(e) => {
                const v = e.target.value;
                setTitle(v);
                if (!v.trim()) started.current = false;
                else if (!started.current) {
                  started.current = true;
                  track("Entry Started");
                }
                setError(null);
              }}
              onKeyDown={(e) => {
                // 한글 조합 중의 Enter는 무시한다
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  if (submit()) onClose();
                }
              }}
              placeholder="예: 회의 자료 준비하기"
              enterKeyHint="done"
              aria-invalid={!!error}
              className={`w-full ${inputClass}`}
            />
          </div>
          <div className="h-px bg-line" />
          <div className="flex flex-col gap-2">
            <h4 className="text-body-lg font-semibold">
              추천 조건 <span className="text-body-md font-normal text-subtle">(선택)</span>
            </h4>
            <p className="flex items-start gap-2 rounded-xl bg-chip px-4 py-3 text-body-md font-medium text-secondary">
              <AssetIcon name="icon_ai_sparkle" size={20} />
              <span>조건을 구체적으로 설정하면 내 상황에 더 잘 맞는 우선순위를 추천받을 수 있어요.</span>
            </p>
          </div>
        </>
      }
    />
  );
}
