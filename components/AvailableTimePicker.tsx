"use client";

import { useEffect, useState } from "react";
import { track } from "@/lib/analytics";
import { AVAIL_MAX, AVAIL_MIN, AVAIL_PRESETS } from "@/lib/constants";
import { formatAvailable, formatMinutes } from "@/lib/format";
import { inputClass, OptionChip } from "./ui";

const numInput = `w-20 ${inputClass}`;

/** 직접 입력한 시간·분 → 분. 범위를 벗어나면 안내 문구 */
export function parseAvailable(hours: string, mins: string): { minutes: number } | { error: string } {
  const h = hours.trim() === "" ? 0 : Number(hours);
  const m = mins.trim() === "" ? 0 : Number(mins);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || m < 0 || m > 59) return { error: "시간은 0 이상의 정수, 분은 0~59로 입력해 주세요" };
  const total = h * 60 + m;
  if (total < AVAIL_MIN || total > AVAIL_MAX) return { error: `${AVAIL_MIN}분 이상 24시간 이하로 입력해 주세요` };
  return { minutes: total };
}

const split = (value: number | null) =>
  value === null ? { hours: "", mins: "" } : { hours: String(Math.floor(value / 60)), mins: String(value % 60) };

/**
 * 선택한 날짜의 '이날 작업 가능한 시간'. 값은 분 단위로 날짜마다 따로 저장되며(미선택 = null), 작업 완료로 자동 차감되지 않는다.
 * 직접 설정은 칩을 그대로 둔 채 아래에 입력 영역을 펼치고, 입력 영역을 벗어나거나 Enter를 누를 때 저장한다.
 */
export default function AvailableTimePicker({
  value,
  onChange,
  onReady,
  readOnly = false,
}: {
  value: number | null;
  onChange?: (minutes: number | null) => void;
  /** 지금 화면의 선택·입력으로 추천을 요청할 수 있는지(미선택·잘못된 입력이면 false) */
  onReady?: (ready: boolean) => void;
  /** 추천 결과 화면: 추천에 실제 적용된 시간만 보여준다(수정은 할 일 목록 화면에서) */
  readOnly?: boolean;
}) {
  const isPreset = value !== null && AVAIL_PRESETS.includes(value);
  const [custom, setCustom] = useState(value !== null && !isPreset);
  const [draft, setDraft] = useState(() => split(value));
  const [error, setError] = useState<string | null>(null);
  // 저장 값이 바깥에서 바뀌면(동기화 등) 입력칸도 따라간다
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    const parsed = parseAvailable(draft.hours, draft.mins);
    if (!("minutes" in parsed) || parsed.minutes !== value) setDraft(split(value));
    if (value !== null && !AVAIL_PRESETS.includes(value)) setCustom(true);
  }

  const ready = custom ? "minutes" in parseAvailable(draft.hours, draft.mins) : value !== null;
  useEffect(() => {
    if (!readOnly) onReady?.(ready);
  }, [ready, readOnly, onReady]);

  const commit = () => {
    // 아직 아무것도 설정하지 않고 비워 둔 상태는 오류로 알리지 않는다
    if (value === null && !draft.hours.trim() && !draft.mins.trim()) return setError(null);
    const parsed = parseAvailable(draft.hours, draft.mins);
    if ("error" in parsed) return setError(parsed.error);
    setError(null);
    if (parsed.minutes === value) return;
    track("Available Time Updated", { selection_type: "custom" });
    onChange?.(parsed.minutes);
  };

  const toggleCustom = () => {
    setError(null);
    if (!custom) {
      setDraft(split(value));
      setCustom(true);
      return;
    }
    setCustom(false);
    setDraft(split(value));
    // 직접 입력한 값은 선택 해제. 목록의 시간이 저장돼 있었다면 그 선택으로 돌아간다
    if (value !== null && !isPreset) onChange?.(null);
  };

  const showSummary = value !== null && (readOnly || custom);

  return (
    <section aria-labelledby="avail-title" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="avail-title" className="text-head-xs font-bold">
          이날 작업 가능한 시간
        </h2>
        {showSummary && (
          <span className={`whitespace-nowrap ${readOnly ? "text-body-lg font-semibold text-primary-ink" : "text-body-md text-subtle"}`}>{formatMinutes(value)}</span>
        )}
      </div>

      {!readOnly && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="이날 작업 가능한 시간">
            {AVAIL_PRESETS.map((m) => (
              <OptionChip
                key={m}
                selected={!custom && value === m}
                onClick={() => {
                  setError(null);
                  setCustom(false);
                  setDraft(split(m));
                  if (m === value) return;
                  track("Available Time Updated", { selection_type: "preset" });
                  onChange?.(m);
                }}
              >
                {formatAvailable(m)}
              </OptionChip>
            ))}
            <OptionChip selected={custom} onClick={toggleCustom}>
              직접 설정
            </OptionChip>
          </div>

          {custom && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commit();
              }}
              onBlur={(e) => {
                // 시간 ↔ 분 사이를 옮길 때는 저장하지 않고, 입력 영역을 벗어날 때 저장한다
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) commit();
              }}
              className="flex flex-wrap items-center gap-x-3 gap-y-2"
            >
              <label className="flex items-center gap-2 text-body-md text-faint">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={24}
                  value={draft.hours}
                  onChange={(e) => {
                    setError(null);
                    setDraft({ ...draft, hours: e.target.value });
                  }}
                  className={numInput}
                />
                시간
              </label>
              <label className="flex items-center gap-2 text-body-md text-faint">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={59}
                  value={draft.mins}
                  onChange={(e) => {
                    setError(null);
                    setDraft({ ...draft, mins: e.target.value });
                  }}
                  className={numInput}
                />
                분
              </label>
              {/* Enter 제출용 */}
              <button type="submit" className="sr-only" tabIndex={-1}>
                적용
              </button>
            </form>
          )}
          {error && (
            <p role="alert" className="text-caption-sm text-danger-ink">
              {error}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
