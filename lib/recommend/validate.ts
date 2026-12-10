import { MAX_WARNINGS, REASON_MAX } from "../constants";
import { truncate } from "../format";
import { findUngrounded, type Facts } from "./grounding";
import { cleanDependencies, dependentsOf, type Dependency } from "./plan";
import type {
  ProjectRanking,
  RecommendationResult,
  TaskRanking,
} from "../types";

export interface ValidationContext {
  /** 분석 대상(미완료) 작업 ID */
  taskIds: string[];
  /** 분석 대상(진행 중) 프로젝트 ID */
  projectIds: string[];
  /** 주어지면 이유·주의사항에 입력에 없는 날짜·시각·시간 표현이 있는지 검사한다 */
  facts?: Facts;
  /** 주어지면 입력에 없는 마감·중요도를 이유에서 단정하지 않았는지 검사한다 */
  taskMeta?: Record<string, { hasDue: boolean; importance: string; title?: string }>;
  /** 사용자가 적은 '추가 상황'. 여기에 적힌 마감·우선순위는 근거로 말할 수 있다 */
  userContext?: string;
}

export type ValidationOutcome =
  | { valid: true; result: RecommendationResult; dependencies: Dependency[] }
  | { valid: false; violations: string[] };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text ? truncate(text, max) : null;
}

/** 순위 목록 공통 검증 (V-T1~T5, V-P1~P3) */
function checkRankings(
  raw: unknown,
  idKey: "taskId" | "projectId",
  expectedIds: string[],
  label: string,
  reasonMax: number,
  violations: string[],
): Array<{ id: string; rank: number; reason: string }> {
  if (!Array.isArray(raw)) {
    violations.push(`${label} 목록이 배열이 아닙니다.`);
    return [];
  }
  const expected = new Set(expectedIds);
  const seen = new Set<string>();
  const ranks = new Set<number>();
  const items: Array<{ id: string; rank: number; reason: string }> = [];

  for (const item of raw) {
    if (!isObject(item) || typeof item[idKey] !== "string") {
      violations.push(`${label} 항목에 ${idKey}가 없습니다.`);
      continue;
    }
    const id = item[idKey] as string;
    if (!expected.has(id)) {
      violations.push(`존재하지 않는 ${label} ID가 포함되었습니다: ${id}`);
      continue;
    }
    if (seen.has(id)) {
      violations.push(`${label} ID가 중복되었습니다: ${id}`);
      continue;
    }
    seen.add(id);

    const rank = item.rank;
    if (typeof rank !== "number" || !Number.isInteger(rank)) {
      violations.push(`${label} ${id}의 rank가 정수가 아닙니다.`);
      continue;
    }
    if (ranks.has(rank)) violations.push(`${label} rank ${rank}가 중복되었습니다.`);
    ranks.add(rank);

    const reason = cleanText(item.reason, reasonMax);
    if (!reason) violations.push(`${label} ${id}의 reason이 비어 있습니다.`);

    items.push({ id, rank, reason: reason ?? "" });
  }

  const missing = expectedIds.filter((id) => !seen.has(id));
  if (missing.length > 0) {
    violations.push(`${label} 목록에서 누락된 ID가 있습니다: ${missing.join(", ")}`);
  }
  for (let r = 1; r <= expectedIds.length; r++) {
    if (!ranks.has(r)) {
      violations.push(`${label} rank는 1부터 ${expectedIds.length}까지 연속된 정수여야 합니다.`);
      break;
    }
  }
  return items.sort((a, b) => a.rank - b.rank);
}

/**
 * AI(또는 기본 추천) 결과가 PRD §7-5 규칙을 지키는지 검증하고 정규화한다.
 * 위반 시 결과를 돌려주지 않는다.
 */
export function validateRecommendation(
  raw: unknown,
  ctx: ValidationContext,
): ValidationOutcome {
  if (!isObject(raw)) {
    return { valid: false, violations: ["응답이 JSON 객체가 아닙니다."] };
  }
  const violations: string[] = [];
  const taskIds = ctx.taskIds;

  const taskRankings: TaskRanking[] = checkRankings(
    raw.taskRankings,
    "taskId",
    taskIds,
    "작업",
    REASON_MAX.task,
    violations,
  ).map(({ id, rank, reason }) => ({ taskId: id, rank, reason }));

  const projectRankings: ProjectRanking[] = checkRankings(
    raw.projectRankings,
    "projectId",
    ctx.projectIds,
    "프로젝트",
    REASON_MAX.project,
    violations,
  ).map(({ id, rank, reason }) => ({ projectId: id, rank, reason }));

  if (!Array.isArray(raw.warnings)) {
    violations.push("warnings가 배열이 아닙니다.");
  }
  const warnings = (Array.isArray(raw.warnings) ? raw.warnings : [])
    .map((w) => (typeof w === "string" ? w.trim() || null : null)) // 분량은 종합 안내 단계에서 문장 단위로 맞춘다
    .filter((w): w is string => w !== null)
    .slice(0, MAX_WARNINGS);

  if (ctx.facts) {
    const texts = [...taskRankings.map((r) => r.reason), ...projectRankings.map((r) => r.reason), ...warnings];
    for (const text of texts) {
      const bad = findUngrounded(text, ctx.facts);
      if (bad.length > 0) {
        violations.push(`입력에 없는 날짜·시각·시간 표현이 있습니다(${bad.join(", ")}): "${text}"`);
      }
    }
  }

  // 잘못된 관계는 결과를 거부하지 않고 버린다
  const dependencies = cleanDependencies(raw.dependencies, taskIds);

  if (ctx.taskMeta) {
    const titles = Object.values(ctx.taskMeta).flatMap((m) => (m.title ? [m.title] : []));
    const contextHasDue = /마감|기한|까지/.test(ctx.userContext ?? "");
    const contextHasPriority = /중요|우선|먼저|급/.test(ctx.userContext ?? "");
    for (const r of taskRankings) {
      const meta = ctx.taskMeta[r.taskId];
      if (!meta) continue;
      // 작업 제목을 인용한 부분은 이 작업에 대한 주장이 아니다
      const claim = titles.reduce((text, title) => text.split(title).join(""), r.reason);
      // 선행 작업은 이어지는 작업의 마감·중요도를 근거로 말할 수 있다
      const next = dependentsOf(r.taskId, dependencies).map((id) => ctx.taskMeta![id]);
      if (!contextHasDue && !meta.hasDue && !next.some((m) => m?.hasDue) && /마감/.test(claim) && !/(없|않|미정|아직)/.test(claim)) {
        violations.push(`마감일이 없는 작업에 마감을 언급했습니다: "${r.reason}"`);
      }
      if (!contextHasPriority && meta.importance !== "high" && !next.some((m) => m?.importance === "high") && /중요(한|도가 높|합니다|해요)/.test(claim) && !/(낮|아니|않)/.test(claim)) {
        violations.push(`중요도가 높지 않은 작업을 중요하다고 했습니다: "${r.reason}"`);
      }
    }
  }

  if (violations.length > 0) return { valid: false, violations };
  return { valid: true, result: { projectRankings, taskRankings, warnings }, dependencies };
}
