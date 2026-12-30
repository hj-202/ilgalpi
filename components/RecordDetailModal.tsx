"use client";

import { useEffect } from "react";
import { formatMonthDay } from "@/lib/date";
import type { Task } from "@/lib/types";
import { CheckCircle } from "./TaskItem";
import { Modal } from "./ui";

/** 지난 날짜의 할 일과 완료 여부를 보기만 하는 팝업. 체크·수정은 할 수 없다 */
export default function RecordDetailModal({ date, tasks, onClose }: { date: string; tasks: Task[]; onClose: () => void }) {
  // 뒤 화면이 함께 스크롤되지 않게 한다(닫으면 보던 위치 그대로다)
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
  const day = tasks.filter((t) => t.plannedDate === date);
  return (
    <Modal title={`${formatMonthDay(date)} 기록`} onClose={onClose}>
      <ul data-record-detail className="mt-3 max-h-[60dvh] divide-y divide-line overflow-y-auto overscroll-contain">
        {day.map((t) => (
          <li key={t.id} className="flex items-start gap-3 py-3.5">
            <span aria-hidden className="shrink-0">
              <CheckCircle checked={t.isCompleted} />
            </span>
            <span className="min-w-0 text-body-lg text-ink">
              {t.title}
              <span className="sr-only">{t.isCompleted ? " 완료" : " 미완료"}</span>
            </span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
