"use client";

import { useState } from "react";
import { carryOverTasks } from "@/hooks/useAppStore";
import { track } from "@/lib/analytics";
import { addDays, formatMonthDay } from "@/lib/date";
import type { Project, Task } from "@/lib/types";
import Button, { TextButton } from "./Button";
import { PlusIcon } from "./icons";
import TaskItem from "./TaskItem";
import { EmptyState } from "./ui";

/** 목록 상단의 '할 일 옮기기' 진입점 노출 여부. 다중 선택·일괄 이동 로직은 보존하고 진입점만 숨긴다. */
const SHOW_BULK_MOVE_ENTRY = false;

let addRequested = false;

/** 다른 화면에서 홈으로 이동하며 할 일 추가 시트를 열어 달라고 남기는 요청 */
export function requestAddSheet() {
  addRequested = true;
}

export function consumeAddRequest(): boolean {
  const requested = addRequested;
  addRequested = false;
  return requested;
}

/** 선택 날짜의 할 일 제목 + `추가하기` + 구분선 목록 */
export default function DaySection({
  tasks,
  projects,
  allEmpty,
  selected,
  today,
  nowTime,
  onAdd,
}: {
  tasks: Task[];
  projects: Project[];
  allEmpty: boolean;
  selected: string;
  today: string;
  nowTime: string;
  onAdd: () => void;
}) {
  const [carrying, setCarrying] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // 날짜를 바꾸면 이월 선택 상태를 초기화한다
  const [prevSelected, setPrevSelected] = useState(selected);
  if (prevSelected !== selected) {
    setPrevSelected(selected);
    setCarrying(false);
    setPicked(new Set());
  }
  const dayTasks = tasks.filter((t) => t.plannedDate === selected);
  const total = dayTasks.length;
  const incompleteIds = dayTasks.filter((t) => !t.isCompleted).map((t) => t.id);
  const nextDay = addDays(selected, 1);
  // 선택 개수는 미완료 작업만 센다
  const pickedCount = incompleteIds.filter((id) => picked.has(id)).length;
  const move = (target: string) => {
    // 완료된 작업은 이동 대상이 아니다(방어: 선택 후 완료 처리된 항목 제외)
    const ids = [...picked].filter((id) => incompleteIds.includes(id));
    if (ids.length === 0) return;
    carryOverTasks(ids, target);
    setPicked(new Set());
    setCarrying(false);
  };
  const title = selected === today ? "오늘의 할 일" : `${formatMonthDay(selected)}의 할 일`;

  return (
    <>
      <section aria-labelledby="day-title">
        <div className="flex min-h-8 items-center justify-between gap-2">
          <h2 id="day-title" className="text-head-sm font-bold">
            {title}
          </h2>
          <Button variant="secondary" size="xsmall" iconLeft={<PlusIcon />} onClick={onAdd} aria-haspopup="dialog" aria-label="할 일 추가하기" className="gap-0.5!">
            추가하기
          </Button>
        </div>

        {(SHOW_BULK_MOVE_ENTRY || carrying) && incompleteIds.length > 0 && (
          <div className={`mt-2 flex items-center text-caption-sm ${carrying ? "justify-between" : "justify-end"}`}>
            <TextButton
              onClick={() => {
                if (!carrying) track("Task Move Started");
                setCarrying(!carrying);
                setPicked(new Set());
              }}
              aria-pressed={carrying}
              className="min-h-[40px] underline underline-offset-2"
            >
              {carrying ? "옮기기 취소" : "할 일 옮기기"}
            </TextButton>
            {carrying && (
              <button
                type="button"
                onClick={() => setPicked(pickedCount === incompleteIds.length ? new Set() : new Set(incompleteIds))}
                className="min-h-[40px] px-1 text-subtle"
              >
                {pickedCount === incompleteIds.length ? "선택 해제" : "모두 선택"}
              </button>
            )}
          </div>
        )}
        {carrying && (
          <div role="group" aria-label="옮길 날짜" className="mt-1 flex flex-wrap items-center gap-2 rounded-xl border border-line p-3">
            <span className="mr-1 text-body-md">{pickedCount > 0 ? `${pickedCount}개 선택` : "옮길 작업을 선택해 주세요"}</span>
            <button
              type="button"
              disabled={pickedCount === 0}
              onClick={() => move(nextDay)}
              className="min-h-[38px] rounded-full bg-selected px-3.5 text-caption-md text-white disabled:opacity-30"
            >
              내일로 이동
            </button>
            {selected !== today && (
              <button
                type="button"
                disabled={pickedCount === 0}
                onClick={() => move(today)}
                className="min-h-[38px] rounded-full border border-line px-3.5 text-caption-md disabled:opacity-30"
              >
                오늘로 이동
              </button>
            )}
          </div>
        )}

        {total > 0 ? (
          <ul className="divide-y divide-line [&>li:last-child]:pb-0">
            {dayTasks.map((t) => (
              <TaskItem
                key={t.id}
                task={t}
                projects={projects}
                today={today}
                nowTime={nowTime}
                selectable={
                  carrying
                    ? {
                        selected: picked.has(t.id),
                        onChange: (on) => {
                          const next = new Set(picked);
                          if (on) next.add(t.id);
                          else next.delete(t.id);
                          setPicked(next);
                        },
                      }
                    : undefined
                }
              />
            ))}
          </ul>
        ) : (
          <EmptyState
            className="mt-4"
            icon="task"
            title={allEmpty || selected === today ? "아직 등록한 할 일이 없어요" : "이 날짜에 계획된 할 일이 없어요"}
            description={selected === today ? "오늘 해야 할 일을 하나씩 적어보세요." : `${formatMonthDay(selected)}에 해야 할 일을 적어보세요.`}
          />
        )}
      </section>
    </>
  );
}
