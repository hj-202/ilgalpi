import { minutesUntilDue, nowTimeLocal, todayLocal } from "@/lib/date";
import type { Task } from "@/lib/types";

/** 마감 임박 기준: 지금부터 마감까지 60분 이하(마감 시각이 지나기 전까지) */
export const DEADLINE_SOON_MINUTES = 60;

/** 날짜만 지정된 할 일은 마감 당일 이 시각부터 임박으로 본다(푸시 알림의 18시 안내와 같은 기준) */
export const DATE_ONLY_SOON_FROM = "18:00";

/**
 * 홈 배너용 마감 임박 개수(미완료만):
 * - 마감 날짜·시간이 모두 있는 할 일: 마감 1시간 전(60분 이하)부터, 마감 시각이 지나기 전까지
 * - 날짜만 지정된 할 일: 마감 당일 오후 6시부터 그날이 끝나기 전까지
 * 두 유형은 합산한다. 완료한 할 일·마감이 지난 할 일·기한 없는 할 일은 세지 않는다(삭제된 할 일은 목록에 없다).
 * 서버 호출 없이 기기에 있는 할 일과 현재 시각만 쓴다(푸시 알림과 독립).
 */
export function countDueSoon(tasks: readonly Task[], now: Date): number {
  const today = todayLocal(now);
  const nowTime = nowTimeLocal(now);
  let count = 0;
  for (const t of tasks) {
    if (t.isCompleted || !t.dueDate) continue;
    if (t.dueTime) {
      const left = minutesUntilDue(t.dueDate, t.dueTime, today, nowTime);
      if (left !== null && left >= 0 && left <= DEADLINE_SOON_MINUTES) count++;
    } else if (t.dueDate === today && nowTime >= DATE_ONLY_SOON_FROM) {
      count++;
    }
  }
  return count;
}

/** 배너 문구를 [앞 문장, 개수, 뒷 문장]으로 나눈다(개수만 굵게 보여주기 위함) */
export function deadlineSoonParts(count: number): [string, string, string] {
  return ["마감이 임박한 할 일이 ", `${count}개`, " 있어요."];
}

/** 배너 문구(전체) */
export function deadlineSoonText(count: number): string {
  return deadlineSoonParts(count).join("");
}
