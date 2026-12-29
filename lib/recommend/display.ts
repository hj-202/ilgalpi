/*
 * 저장해 둔 추천을 나중에 다시 볼 때, 그 사이 달라진 사실과 어긋나는 문구만 바꿔 보여준다.
 * 저장 데이터·순위·변경 판정(stale)은 건드리지 않는다.
 */
import { truncate } from "../format";
import type { StoredRecommendation, Task } from "../types";
import { GUIDE_TITLE_MAX } from "./guide";

export const EXPIRED_REASON = "추천받은 뒤 마감 시각이 지났어요. 아직 처리할 수 있는지 확인해 보세요.";
export const EXPIRED_NOTE = "추천받은 뒤 마감이 지난 작업이 있어요. 다시 추천받으면 순서를 새로 정리해요.";

/** 추천을 만든 뒤 `now` 사이에 마감 시각이 지난 미완료 작업 */
export function expiredSince(rec: StoredRecommendation, tasks: Task[], now: Date): Set<string> {
  const made = new Date(rec.generatedAt).getTime();
  return new Set(
    tasks
      .filter((t) => {
        if (t.isCompleted || !t.dueDate || !t.dueTime) return false;
        const due = new Date(`${t.dueDate}T${t.dueTime}:00`).getTime();
        return due > made && due < now.getTime();
      })
      .map((t) => t.id),
  );
}

const ORDER_LINE = /^(\S+은 )(.+)( 순서를 목표로 해 보세요\.)$/;

/** 완료한 작업을 '하라'고 말하는 안내와, 지나간 마감을 앞둔 것처럼 말하는 안내를 걷어낸다 */
export function currentNotes(lines: string[], tasks: Task[], expired: Set<string>): string[] {
  if (expired.size) return [EXPIRED_NOTE];
  // 24·30자는 이전에 저장한 안내의 인용 길이
  const done = tasks.filter((t) => t.isCompleted).flatMap((t) => [GUIDE_TITLE_MAX, 24, 30].map((n) => `‘${truncate(t.title, n)}’`));
  const mentionsDone = (text: string) => done.some((title) => text.includes(title));
  return lines.flatMap((line) => {
    if (!mentionsDone(line)) return [line];
    // 권장 순서는 완료한 항목만 빼고 남긴다
    const order = ORDER_LINE.exec(line);
    const rest = order?.[2].split(" → ").filter((name) => !mentionsDone(name)) ?? [];
    if (!order || !rest.length) return [];
    return [rest.length > 1 ? `${order[1]}${rest.join(" → ")}${order[3]}` : `${order[1]}${rest[0]}부터 시작해 보세요.`];
  });
}
