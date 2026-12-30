/*
 * 추천 결과의 '시간 배분' 그래프 데이터. 저장된 추천에 남아 있는 '추천 당시' 값만 읽는다.
 * 작업별 배정 시간은 따로 저장하지 않으므로, 지문(taskFingerprints)에 남은 예상 소요 시간의 대표값을 비율로 쓴다.
 * 현재 작업 목록을 보지 않으므로 완료·완료 취소·수정·삭제에도 그래프는 바뀌지 않고, 다시 추천받으면 갱신된다.
 */
import type { Effort, StoredRecommendation } from "../types";
import { TYPICAL } from "./score";

/** 규모 미정은 1시간으로 어림한다(기본 추천의 순서 계산과 같은 값) */
export const UNSIZED_MINUTES = 60;

export interface AllocationSegment {
  label: string;
  /** 0~3. 1 · 2 · 3순위와 그 밖(4순위 이후)의 색 */
  tone: 0 | 1 | 2 | 3;
  /** 막대 너비 비율 */
  weight: number;
}

function weightOf(fingerprint: string | undefined): number {
  // 지문의 마지막 칸이 예상 소요 시간이다(제목에 '|'가 있어도 마지막 칸은 안전하다)
  const effort = fingerprint?.split("|").at(-1) as Effort | "-" | undefined;
  return effort && effort !== "-" ? (TYPICAL[effort] ?? UNSIZED_MINUTES) : UNSIZED_MINUTES;
}

export function allocationSegments(rec: Pick<StoredRecommendation, "taskRankings" | "taskFingerprints">): AllocationSegment[] {
  const ordered = [...rec.taskRankings].sort((a, b) => a.rank - b.rank);
  const weights = ordered.map((r) => weightOf(rec.taskFingerprints[r.taskId]));
  // 5개 이상이면 4순위부터 합쳐 한 구간으로 보인다. 4개면 4순위를 그대로 보인다
  const head = weights.length > 4 ? 3 : weights.length;
  const segments: AllocationSegment[] = weights.slice(0, head).map((weight, i) => ({ label: `${ordered[i].rank}순위`, tone: Math.min(i, 3) as 0 | 1 | 2 | 3, weight }));
  if (weights.length > head) {
    segments.push({ label: `그 외 ${weights.length - head}개`, tone: 3, weight: weights.slice(head).reduce((a, b) => a + b, 0) });
  }
  return segments;
}
