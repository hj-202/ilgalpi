/** Gemini 구조화 출력 스키마 (generationConfig.responseSchema). PRD §7-4 */
const ranking = (idKey: string) => ({
  type: "OBJECT",
  properties: {
    [idKey]: { type: "STRING" },
    rank: { type: "INTEGER" },
    reason: { type: "STRING" },
  },
  required: [idKey, "rank", "reason"],
  propertyOrdering: [idKey, "rank", "reason"],
});

/** 작업 간 선후관계. 서버가 순서를 맞추는 데만 쓰고 저장하지 않는다 */
const dependency = {
  type: "OBJECT",
  properties: { before: { type: "STRING" }, after: { type: "STRING" } },
  required: ["before", "after"],
  propertyOrdering: ["before", "after"],
};

export const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    dependencies: { type: "ARRAY", items: dependency },
    taskRankings: { type: "ARRAY", items: ranking("taskId") },
    projectRankings: { type: "ARRAY", items: ranking("projectId") },
    warnings: { type: "ARRAY", items: { type: "STRING" } },
    // 전체 순서를 이렇게 둔 근거 한 문장. 말할 근거가 없으면 빈 문자열
    summary: { type: "STRING" },
  },
  required: ["dependencies", "taskRankings", "projectRankings", "warnings", "summary"],
  // 선후관계 → 작업 순위 → 프로젝트 순위 순으로 판단하도록 유도
  propertyOrdering: ["dependencies", "taskRankings", "projectRankings", "warnings", "summary"],
};
