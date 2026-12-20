import Image from "next/image";
import { formatMonthDay, weekdayIndex, WEEKDAYS } from "@/lib/date";
import { faceLevel } from "@/lib/recordFeedback";
import FaceEmoji from "./FaceEmoji";

/** 표정 박스 배경: 0% Light Gray · 1~99% Light Emerald · 100% Light Yellow */
const BOX = ["bg-surface-muted", "bg-primary-soft", "bg-primary-soft", "bg-primary-soft", "bg-yellow-50"] as const;

/** 지난 기록 한 줄(나의 기록·전체보기 공통). 구분선은 항목 사이에만 둔다(last면 없음) */
export default function RecordListItem({
  date,
  total,
  done,
  pct,
  last,
  onOpen,
}: {
  date: string;
  total: number;
  done: number;
  pct: number;
  last?: boolean;
  onOpen: (d: string) => void;
}) {
  const level = faceLevel(done, total) ?? 0;
  return (
    <li className={last ? "" : "border-b border-line"}>
      <button type="button" onClick={() => onOpen(date)} className={`flex w-full items-center gap-4 text-left ${last ? "" : "pb-3"}`}>
        <span className={`grid size-12 shrink-0 place-items-center rounded-xl ${BOX[level]}`}>
          <FaceEmoji level={level} size={28} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-body-md font-semibold text-ink">
            {formatMonthDay(date)} ({WEEKDAYS[weekdayIndex(date)]})
          </span>
          <span className="text-caption-md text-subtle">
            {total}개 중 {done}개 완료
          </span>
        </span>
        <span className={`flex shrink-0 items-center gap-0.5 text-body-lg font-bold ${pct === 100 ? "text-accent-ink" : "text-subtle"}`}>
          {pct}%
          <Image src="/icons/icon_chevron_sm.svg" width={16} height={16} alt="" aria-hidden unoptimized className="-scale-x-100" />
        </span>
      </button>
    </li>
  );
}
