import { progressCopy, progressTier, type DayWhen } from "@/lib/progress";
import ProgressFlag from "./ProgressFlag";
import { ProgressBar } from "./ui";

/** 달성률 카드(5단계 공통). 할 일이 없는 날짜에는 호출하는 쪽에서 노출하지 않는다 */
export default function ProgressCard({ done, total, when, motionKey }: { done: number; total: number; when: DayWhen; motionKey?: string }) {
  if (total <= 0) return null;
  const tier = progressTier(done, total);
  const complete = tier === "done";
  const [title, sub] = progressCopy(done, total, when);
  return (
    <section aria-label="달성률" className={`flex flex-col gap-1 rounded-2xl p-5 text-left ${complete ? "bg-highlight" : "bg-primary-soft"}`}>
      <div className="flex flex-col gap-0.5">
        <p className="text-head-sm font-bold text-black">{title}</p>
        <p className="text-body-md text-secondary">{sub}</p>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex h-12 items-end justify-between">
          <p className="text-body-md text-subtle">
            <strong className="font-bold text-ink">{done}</strong> / {total}개<span className="sr-only"> 완료</span>
          </p>
          <ProgressFlag tier={tier} done={done} total={total} motionKey={motionKey} />
        </div>
        <ProgressBar done={done} total={total} />
      </div>
    </section>
  );
}
