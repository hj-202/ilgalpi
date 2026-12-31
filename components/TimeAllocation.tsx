import { formatMinutes } from "@/lib/format";
import type { AllocationSegment } from "@/lib/recommend/allocation";

const TONE = ["bg-alloc-1", "bg-alloc-2", "bg-alloc-3", "bg-alloc-rest"] as const;

/** 나에게 주어진 시간 + 우선순위별 누적 막대(28px · 간격 3px) + 범례 */
export default function TimeAllocation({
  minutes,
  segments,
  legendGap = "gap-x-4",
}: {
  minutes: number;
  segments: AllocationSegment[];
  /** 범례 항목 사이 가로 간격. 온보딩 예시만 12px로 좁힌다 */
  legendGap?: "gap-x-3" | "gap-x-4";
}) {
  return (
    <div data-allocation className="flex flex-col gap-3">
      <p className="flex items-center justify-between gap-2 text-body-lg font-semibold text-ink">
        <span>나에게 주어진 시간</span>
        <span className="whitespace-nowrap text-body-lg font-semibold text-primary">{formatMinutes(minutes)}</span>
      </p>
      {/* 막대와 범례는 한 묶음(8px), 제목 줄과는 12px */}
      <div className="flex flex-col gap-2">
        <div role="img" aria-label={`우선순위별 시간 배분: ${segments.map((s) => s.label).join(", ")}`} className="flex h-7 gap-[3px] overflow-hidden rounded-lg">
          {segments.map((s) => (
            <span key={s.label} data-segment className={`min-w-1 basis-0 rounded-[3px] ${TONE[s.tone]}`} style={{ flexGrow: s.weight }} />
          ))}
        </div>
        <ul aria-hidden className={`flex flex-wrap ${legendGap} gap-y-1.5 text-caption-sm text-subtle`}>
          {segments.map((s) => (
            <li key={s.label} className="flex items-center gap-1.5">
              <span className={`size-2.5 rounded-[3px] ${TONE[s.tone]}`} />
              {s.label}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
