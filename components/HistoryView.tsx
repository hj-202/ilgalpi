"use client";

import { useEffect } from "react";
import { trackPage } from "@/lib/analytics";
import { pastRecords } from "@/lib/stats";
import type { Task } from "@/lib/types";
import RecordListItem from "./RecordListItem";
import { EmptyState } from "./ui";

/** 지난 기록 전체보기(독립 화면): 오늘 이전·최신순·고정 총량 제한 없음. 나의 일갈피와 같은 목록 항목을 쓴다 */
export default function HistoryView({ tasks, today, onOpenDate }: { tasks: Task[]; today: string; onOpenDate: (d: string) => void }) {
  const records = pastRecords(tasks, today);
  useEffect(() => {
    trackPage("history");
  }, []);
  return records.length > 0 ? (
    <ul className="flex flex-col gap-3">
      {records.map((r, i) => (
        <RecordListItem key={r.date} {...r} last={i === records.length - 1} onOpen={onOpenDate} />
      ))}
    </ul>
  ) : (
    <EmptyState icon="history" title="아직 지난 기록이 없어요" />
  );
}
