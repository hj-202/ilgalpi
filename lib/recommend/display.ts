/*
 * 저장해 둔 추천을 나중에 다시 볼 때, 그 사이 달라진 사실과 어긋나는 문구만 바꿔 보여준다.
 * 저장 데이터·순위·변경 판정(stale)은 건드리지 않는다.
 */
import { truncate } from "../format";
import type { StoredRecommendation, Task } from "../types";

export const EXPIRED_REASON = "추천받은 뒤 마감 시각이 지났어요. 아직 처리할 수 있는지 확인해 보세요.";
export const EXPIRED_NOTE = "추천받은 뒤 마감이 지난 작업이 있어요. 다시 추천받으면 순서를 새로 정리해요.";

/** 추천을 만든 뒤 `now` 사이에 마감 시각이 지난 미완료 작업 */
export function expiredSince(rec: StoredRecommendation, tasks: Task[], now: Date): Set<string> {
  const made = new Date(rec.generatedAt).getTime();
  return new Set(
    tasks
      .filter((t) => {
        if (t.isCompleted || !t.dueDate) return false;
        // 시각이 없는 마감은 그날이 끝날 때 지난 것으로 본다
        const due = new Date(`${t.dueDate}T${t.dueTime ?? "23:59"}:00`).getTime();
        return due > made && due < now.getTime();
      })
      .map((t) => t.id),
  );
}

const RANKS = /(\d+)(?:~(\d+)|((?:·\d+)*))순위/g;

/** 안내 문장이 가리키는 순위 번호 */
function ranksIn(line: string): number[] {
  return [...line.matchAll(RANKS)].flatMap(([, first, last, more]) =>
    last ? Array.from({ length: Number(last) - Number(first) + 1 }, (_, i) => Number(first) + i) : [first, ...(more ?? "").split("·").filter(Boolean)].map(Number),
  );
}

/** 완료한 작업을 '하라'고 말하는 안내와, 지나간 마감을 앞둔 것처럼 말하는 안내를 걷어낸다 */
export function currentNotes(lines: string[], rankings: StoredRecommendation["taskRankings"], tasks: Task[], expired: Set<string>): string[] {
  if (expired.size) return [EXPIRED_NOTE];
  const completed = tasks.filter((t) => t.isCompleted);
  const doneRanks = new Set(rankings.filter((r) => completed.some((t) => t.id === r.taskId)).map((r) => r.rank));
  // 제목을 인용한 안내(이전에 저장한 결과)는 길이가 달랐다
  const titles = completed.flatMap((t) => [20, 24, 30].map((n) => `‘${truncate(t.title, n)}’`));
  return lines.filter((line) => {
    if (titles.some((title) => line.includes(title))) return false;
    const named = ranksIn(line);
    // 마감 위험 안내는 두 작업을 견주는 말이라 한쪽만 끝나도 맞지 않는다
    const gone = line.includes("놓칠 수 있어요") ? named.some((n) => doneRanks.has(n)) : named.every((n) => doneRanks.has(n));
    return !named.length || !gone;
  });
}
