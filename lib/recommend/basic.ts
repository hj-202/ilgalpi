import { MAX_WARNINGS } from "../constants";
import { truncate } from "../format";
import type { Project, RecommendationResult, Task } from "../types";
import { buildGuide } from "./guide";
import { cleanDependencies, inferDependencies, type Dependency } from "./plan";
import { explainAll } from "./reasons";
import { orderTasks, scoreTasks } from "./score";

export interface BasicInput {
  /** 추천 대상 날짜의 미완료 작업 */
  tasks: Task[];
  /** 미완료 작업이 있는 프로젝트 */
  projects: Project[];
  /** 이날 작업 가능한 시간(분). 순위 점수가 아니라 이유·종합 안내의 분할·조정 설명에 쓴다 */
  availableMinutes: number;
  /** 사용자 로컬 '오늘' */
  today: string;
  /** 추천 대상 날짜(안내에서 '오늘'/'이날'을 구분). 없으면 오늘 */
  planDate?: string;
  /** 사용자 로컬 현재 시각 "HH:mm" (오늘 마감 시각 판단용, 선택) */
  nowTime?: string;
}

const q = (title: string) => `‘${truncate(title, 30)}’`;

/** 규칙 기반 기본 추천. AI 분석이 아니며 입력된 조건(마감·중요도·규모·선후 관계·가용 시간)만으로 설명한다. */
export function basicRecommend(input: BasicInput): RecommendationResult {
  const { tasks, projects, availableMinutes, today, nowTime, planDate = today } = input;

  const deps: Dependency[] = cleanDependencies(inferDependencies(tasks), tasks.map((t) => t.id));
  const scored = scoreTasks(tasks, deps, today, nowTime);
  const ordered = orderTasks(scored, deps);
  const rankOf = new Map(ordered.map((s, i) => [s.task.id, i + 1]));
  const reasons = explainAll(ordered, deps, availableMinutes, planDate === today);
  const taskRankings = ordered.map((s, i) => ({ taskId: s.task.id, rank: i + 1, reason: reasons[i] }));

  // 프로젝트 순위
  const projectStats = projects.map((project) => {
    const own = scored.filter((s) => s.task.projectId === project.id);
    const top = own.reduce((best, s) =>
      rankOf.get(s.task.id)! < rankOf.get(best.task.id)! ? s : best,
    );
    return {
      project,
      top,
      bestRank: rankOf.get(top.task.id)!,
      urgentCount: own.filter((s) => s.d !== null && s.d <= 3).length,
      highCount: own.filter((s) => s.task.importance === "high").length,
    };
  });
  projectStats.sort(
    (a, b) =>
      a.bestRank - b.bestRank || b.urgentCount - a.urgentCount || b.highCount - a.highCount,
  );
  const projectRankings = projectStats.map((s, i) => {
    let reason = `가장 앞선 작업: ${q(s.top.task.title)}(${s.bestRank}순위)`;
    if (s.urgentCount > 0) reason += ` · 3일 안에 마감되는 작업 ${s.urgentCount}개`;
    return { projectId: s.project.id, rank: i + 1, reason };
  });

  const warnings = buildGuide({ ordered, deps, availableMinutes, isToday: planDate === today });

  return {
    projectRankings,
    taskRankings,
    warnings: warnings.slice(0, MAX_WARNINGS),
  };
}
