import { progressCopy, progressTier, type DayWhen } from "@/lib/progress";
import ProgressClover from "./ProgressClover";
import { ProgressBar } from "./ui";

/** 달성률 카드(5단계 공통). 할 일이 없는 날짜에는 호출하는 쪽에서 노출하지 않는다. 0~99%는 Emerald 50, 100%는 Yellow 50 배경 */
export default function ProgressCard({ done, total, when, motionKey }: { done: number; total: number; when: DayWhen; motionKey?: string }) {
  if (total <= 0) return null;
  const tier = progressTier(done, total);
  const [title, sub] = progressCopy(done, total, when);
  return (
    <section aria-label="달성률" className={`flex flex-col gap-1 rounded-2xl p-5 text-left ${tier === "done" ? "bg-progress-card-done" : "bg-progress-card"}`}>
      <div className="flex flex-col gap-0.5">
        <p className="text-head-sm font-bold text-ink">{title}</p>
        <p className="text-body-md text-secondary">{sub}</p>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex h-[52px] items-end justify-between">
          <p className="text-body-md text-subtle">
            <strong className="font-bold text-ink">{done}</strong> / {total}개<span className="sr-only"> 완료</span>
          </p>
          <ProgressClover tier={tier} done={done} total={total} motionKey={motionKey} />
        </div>
        <ProgressBar done={done} total={total} />
      </div>
    </section>
  );
}
