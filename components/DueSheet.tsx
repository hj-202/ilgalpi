"use client";

import { useEffect, useRef, useState } from "react";
import {
  addMonths,
  daysBetween,
  formatDotDate,
  formatKoreanTime,
  formatYearMonth,
  monthGrid,
  WEEKDAY_SHORT_SUN_FIRST,
} from "@/lib/date";
import { PlusIcon } from "./icons";
import { AMPM, HOURS, MINUTES, parseHm, toHm, Wheel } from "./TimeWheels";
import { ChevronIcon, CloseIcon } from "./ui";

/*
 * 완료 기한 편집 조각들. 별도 바텀시트가 아니라 조건 설정·할 일 수정 시트 안에서 화면만 바뀌며 쓰인다(ConditionSheet.tsx).
 * 선택값은 호출하는 쪽의 임시 상태이고, `적용하기`를 눌러야 편집 중인 조건에 반영된다.
 */

/** 오전·오후 / 시 / 분 3컬럼 휠(선택값 중심 3줄만 보이는 컴팩트 높이) */
function CompactWheels({
  value,
  onChange,
}: {
  value: string;
  onChange: (hm: string) => void;
}) {
  const init = parseHm(value);
  const [pm, setPm] = useState(init.pm);
  const [hour, setHour] = useState(init.hour);
  const [minute, setMinute] = useState(init.minute);
  const emit = (p: number, h: number, m: number) => onChange(toHm(p, h, m));
  const H = 120;
  return (
    <div className="flex gap-1">
      <Wheel
        viewH={H}
        label="오전·오후"
        items={AMPM}
        value={pm}
        onChange={(v) => {
          setPm(v);
          emit(v, hour, minute);
        }}
      />
      <Wheel
        viewH={H}
        label="시"
        items={HOURS}
        value={hour}
        onChange={(v) => {
          setHour(v);
          emit(pm, v, minute);
        }}
      />
      <Wheel
        viewH={H}
        label="분"
        items={MINUTES}
        value={minute}
        onChange={(v) => {
          setMinute(v);
          emit(pm, hour, v);
        }}
      />
    </div>
  );
}

/**
 * `마감 시간 / + 추가` 행. 시간은 선택 사항이라 기본은 미설정이고, `+ 추가`를 누르면 바로 아래에 휠이 펼쳐진다.
 * 설정되면 `마감 시간 / 오후 6:00 / ×`: 시간을 누르면 휠을 다시 열고, ×는 시간만 지운다.
 * 날짜가 없으면(disabled) 시간을 추가할 수 없다.
 */
export function DueTimeField({
  time,
  onChange,
  disabled = false,
  className = "",
}: {
  time: string | null;
  onChange: (time: string | null) => void;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const wheel = useRef<HTMLDivElement>(null);
  const expanded = open && time !== null;

  useEffect(() => {
    if (!expanded) return;
    // 시트 높이가 늘어난 뒤 휠이 보이도록 본문을 아래로 맞춘다
    const id = setTimeout(
      () =>
        wheel.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
      210,
    );
    return () => clearTimeout(id);
  }, [expanded]);

  return (
    <section aria-label="마감 시간" className={className}>
      <div className="flex h-10 items-center justify-between">
        <span className="text-body-md font-medium text-ink">마감 시간</span>
        {time ? (
          <span className="flex items-center gap-1">
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setOpen(!expanded)}
              aria-label={`마감 시간 ${formatKoreanTime(time)} 수정`}
              className="min-h-[44px] text-body-md font-bold text-ink"
            >
              {formatKoreanTime(time)}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onChange(null);
              }}
              aria-label="마감 시간 삭제"
              className="relative grid size-4 place-items-center text-faint after:absolute after:-inset-y-3.5 after:-left-1 after:-right-3 after:content-[''] active:text-ink"
            >
              <CloseIcon size={16} />
            </button>
          </span>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              onChange("18:00");
              setOpen(true);
            }}
            className="flex min-h-[44px] items-center gap-0.5 pl-3 text-caption-md font-semibold text-ink hover:underline active:underline disabled:cursor-not-allowed disabled:text-disabled disabled:no-underline"
          >
            <PlusIcon />
            추가
          </button>
        )}
      </div>
      {disabled && !time && (
        <p className="text-caption-sm text-subtle">
          날짜를 먼저 선택하면 시간을 추가할 수 있어요.
        </p>
      )}
      {expanded && (
        <div ref={wheel} className="sheet-view">
          <CompactWheels value={time} onChange={onChange} />
        </div>
      )}
    </section>
  );
}

/** 월간 캘린더(기존 완료 기한 시트의 디자인·날짜 선택 그대로) */
export function DueCalendar({
  date,
  onSelect,
  month,
  onMonth,
  today,
}: {
  date: string | null;
  onSelect: (d: string) => void;
  month: string;
  onMonth: (m: string) => void;
  today: string;
}) {
  const past = date !== null && daysBetween(today, date) < 0;
  return (
    <section aria-label="완료 기한">
      {past && (
        <p className="mt-1 text-caption-sm text-subtle">이미 지난 날짜예요.</p>
      )}
      <div className="mt-2 flex items-center justify-between">
        <button
          type="button"
          onClick={() => onMonth(addMonths(month, -1))}
          aria-label="이전 달"
          className="grid h-11 w-11 place-items-center rounded-full text-subtle active:bg-chip"
        >
          <ChevronIcon dir="left" size={20} />
        </button>
        <strong className="text-body-lg">{formatYearMonth(month)}</strong>
        <button
          type="button"
          onClick={() => onMonth(addMonths(month, 1))}
          aria-label="다음 달"
          className="grid h-11 w-11 place-items-center rounded-full text-subtle active:bg-chip"
        >
          <ChevronIcon dir="right" size={20} />
        </button>
      </div>
      <div
        className="mt-1 grid grid-cols-7 text-center text-caption-sm text-subtle"
        aria-hidden
      >
        {WEEKDAY_SHORT_SUN_FIRST.map((w) => (
          <span key={w} className="py-1">
            {w}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-0.5">
        {monthGrid(month)
          .flat()
          .map((d, i) => {
            if (!d) return <span key={i} />;
            const selected = d === date;
            return (
              <button
                key={d}
                type="button"
                aria-pressed={selected}
                aria-label={formatDotDate(d)}
                aria-current={d === today ? "date" : undefined}
                onClick={() => onSelect(d)}
                className={`mx-auto grid h-11 w-11 place-items-center rounded-full text-body-lg ${
                  selected
                    ? "bg-primary font-bold text-white"
                    : d === today
                      ? "font-bold text-primary-ink ring-1 ring-primary/50"
                      : "text-ink active:bg-chip"
                }`}
              >
                {Number(d.slice(8))}
              </button>
            );
          })}
      </div>
    </section>
  );
}
