import { EFFORT_LABEL } from "../constants";
import { daysUntilDue, minutesUntilDue } from "../date";
import { buildValidationContext } from "../recommend/buildRequest";
import { dependencyNote, evidenceNote } from "../recommend/contextNote";
import { buildFacts, findUngrounded, type Facts } from "../recommend/grounding";
import { exceedsAvailable, orderByDependencies, timeWarnings, type Dependency } from "../recommend/plan";
import { fitNote } from "../recommend/overview";
import { checkReasonQuality } from "../recommend/reasonQuality";
import { sanitizeNote, sanitizeRecommendation, type SanitizeContext } from "../recommend/sanitize";
import { deadlineRisk, riskNote, scoreTasks } from "../recommend/score";
import { validateRecommendation } from "../recommend/validate";
import type { RecommendationResult, RecommendErrorCode, RecommendRequest, Task } from "../types";
import { callGemini, type TokenUsage } from "./gemini";
import { buildRetryPrompt, buildUserPrompt } from "./prompt";

export interface AiOptions {
  apiKey: string;
  /** 앞에서부터 시도한다. 일시 장애(과부하·타임아웃·한도)면 다음 모델로 넘어간다. */
  models: string[];
  timeoutMs: number;
  /** 재시도를 포함한 전체 시간 예산 */
  budgetMs: number;
  /** 모든 모델이 과부하(5xx)일 때 한 번 더 시도하기 전에 기다리는 시간 */
  retryDelayMs?: number;
}

/** 호출 1회의 기록. 모델·결과·HTTP 상태·소요 시간·토큰 수만 담는다(작업 내용·응답 본문 없음). */
export interface CallRecord {
  model: string;
  /** "ok" 또는 오류 코드. 응답은 왔지만 검증에 실패하면 AI_INVALID_RESPONSE */
  result: string;
  status?: number;
  ms: number;
  usage?: TokenUsage;
}

/** 모든 호출의 합계와 429 발생 여부 */
export interface CallSummary {
  calls: CallRecord[];
  usage?: TokenUsage;
  rateLimited: boolean;
}

export type AiOutcome =
  | ({ ok: true; recommendation: RecommendationResult; attempts: number; model: string; trail: string[]; quality: { duplicates: number; contradictions: number } } & CallSummary)
  | ({ ok: false; code: RecommendErrorCode; detail: string; attempts: number; trail: string[] } & CallSummary);

const SUM_KEYS = ["promptTokens", "outputTokens", "thoughtsTokens", "totalTokens"] as const;

export function summarizeCalls(calls: CallRecord[]): CallSummary {
  let usage: TokenUsage | undefined;
  for (const c of calls) {
    if (!c.usage) continue;
    usage ??= {};
    for (const k of SUM_KEYS) {
      const v = c.usage[k];
      if (v !== undefined) usage[k] = (usage[k] ?? 0) + v;
    }
  }
  return { calls, usage, rateLimited: calls.some((c) => c.result === "AI_RATE_LIMITED" || c.status === 429) };
}

const MIN_RETRY_MS = 5_000;
const RETRY_DELAY_MS = 1_500;

/** UUID → 짧은 ID(t1, p1)로 바꿔 LLM 복사 오류를 줄이고, 결과는 원래 ID로 되돌린다. */
function buildIdMaps(req: RecommendRequest) {
  const toShort = new Map<string, string>();
  const toOrig = new Map<string, string>();
  req.projects.forEach((p, i) => {
    toShort.set(p.id, `p${i + 1}`);
    toOrig.set(`p${i + 1}`, p.id);
  });
  req.tasks.forEach((t, i) => {
    toShort.set(t.id, `t${i + 1}`);
    toOrig.set(`t${i + 1}`, t.id);
  });
  return { toShort, toOrig };
}

export function buildAiInput(req: RecommendRequest, toShort: Map<string, string>) {
  return {
    currentDate: req.currentDate,
    currentTime: req.currentTime ?? null,
    planDate: req.planDate,
    timezone: req.timezone,
    availableMinutes: req.availableMinutes,
    workloadExceedsAvailable: exceedsAvailable(req.tasks, req.availableMinutes),
    userContext: req.userContext ?? null,
    projects: req.projects.map((p) => ({ id: toShort.get(p.id)!, name: p.name })),
    tasks: req.tasks.map((t) => ({
      id: toShort.get(t.id)!,
      projectId: t.projectId ? toShort.get(t.projectId)! : null,
      title: t.title,
      dueDate: t.dueDate,
      dueTime: t.dueTime,
      daysUntilDue: daysUntilDue(t.dueDate, req.currentDate),
      // 시각이 없는 마감은 그날 끝까지로 계산한다. 시각을 지정한 작업에만 남은 시간이 보이면 그쪽이 더 급해 보인다
      minutesUntilDue: minutesUntilDue(t.dueDate, t.dueTime ?? "23:59", req.currentDate, req.currentTime),
      importance: t.importance,
      effort: t.effort ? EFFORT_LABEL[t.effort] : null,
    })),
  };
}

export async function runAiRecommendation(req: RecommendRequest, opts: AiOptions): Promise<AiOutcome> {
  const { toShort, toOrig } = buildIdMaps(req);
  const input = buildAiInput(req, toShort);
  const ctx = buildValidationContext(
    input.tasks.map((t) => t.id),
    input.projects.map((p) => p.id),
    buildFacts(input),
    Object.fromEntries(input.tasks.map((t) => [t.id, { hasDue: t.dueDate !== null, importance: t.importance, title: t.title }])),
    req.userContext,
  );
  const planTasks = req.tasks.map((t) => ({ ...t, id: toShort.get(t.id)! }));

  const started = Date.now();
  let prompt = buildUserPrompt(input);
  let lastDetail = "";
  // 시도별 결과 기록(모델:결과). 로그 전용이며 호출 순서·타임아웃에는 영향을 주지 않는다. 작업 내용은 담지 않는다.
  const trail: string[] = [];
  const calls: CallRecord[] = [];

  let modelIdx = 0;
  let formatTries = 0;
  let overloadRetried = false;
  let firstFailure: { code: RecommendErrorCode; detail: string } | null = null;
  for (let n = 1; n <= opts.models.length + 3; n++) {
    const remaining = opts.budgetMs - (Date.now() - started);
    const model = opts.models[modelIdx];
    const callStart = Date.now();
    const res = await callGemini({
      apiKey: opts.apiKey,
      model,
      prompt,
      timeoutMs: Math.min(opts.timeoutMs, remaining),
    });
    const record: CallRecord = { model, result: res.ok ? "ok" : res.code, status: res.ok ? 200 : res.status, ms: Date.now() - callStart, usage: res.usage };
    calls.push(record);
    // 다음 시도 여부는 방금 호출에 쓴 시간까지 뺀 값으로 판단한다
    const left = opts.budgetMs - (Date.now() - started);
    if (!res.ok) {
      trail.push(`${model}:${res.code}`);
      if (res.code !== "AI_INVALID_RESPONSE") {
        // 과부하·타임아웃·한도·모델 오류는 다음 모델로 넘어간다. 인증 오류 등은 즉시 종료.
        firstFailure ??= { code: res.code, detail: res.detail };
        const transient = res.code === "AI_UPSTREAM_ERROR" || res.code === "AI_TIMEOUT" || res.code === "AI_RATE_LIMITED" || res.code === "AI_MODEL_ERROR";
        if (transient && !overloadRetried && modelIdx < opts.models.length - 1 && left > MIN_RETRY_MS) {
          modelIdx++;
          continue;
        }
        // 일시적인 과부하(5xx)는 잠깐 뒤 풀리는 경우가 많아, 시간이 남으면 두 번째 모델로 한 번만 더 시도한다.
        // 한도(429)·타임아웃은 다시 부르지 않는다(호출 한도와 대기 시간만 늘어난다)
        const delay = opts.retryDelayMs ?? RETRY_DELAY_MS;
        if (!overloadRetried && res.code === "AI_UPSTREAM_ERROR" && (res.status ?? 0) >= 500 && left > MIN_RETRY_MS + delay) {
          overloadRetried = true;
          modelIdx = Math.min(1, opts.models.length - 1);
          await new Promise((done) => setTimeout(done, delay));
          continue;
        }
        return { ok: false, ...(transient && firstFailure ? firstFailure : { code: res.code, detail: res.detail }), attempts: n, trail, ...summarizeCalls(calls) };
      }
      lastDetail = res.detail;
      prompt = buildUserPrompt(input);
    } else {
      let parsed: unknown;
      let violations: string[];
      try {
        parsed = JSON.parse(res.text);
        const outcome = validateRecommendation(parsed, ctx);
        if (outcome.valid) {
          trail.push(`${model}:ok`);
          // 이유 문구 품질은 검사만 한다(결과는 그대로). 개수만 로그로 남는다.
          const report = checkReasonQuality(
            outcome.result.taskRankings,
            input.tasks.map((t) => ({ id: t.id, dueDate: t.dueDate, dueTime: t.dueTime, daysUntilDue: t.daysUntilDue, minutesUntilDue: t.minutesUntilDue, importance: t.importance, effort: t.effort })),
          );
          const quality = { duplicates: report.duplicates.length, contradictions: report.contradictions.length };
          // 문장에 섞인 ID·내부 용어만 바꾼다(순위는 그대로). 서비스가 붙이는 시간 안내는 applyPlan에서 추가한다
          const words = { tasks: input.tasks, projects: input.projects, userContext: req.userContext, dependencies: outcome.dependencies };
          const readable = sanitizeRecommendation(outcome.result, words);
          const planned = applyPlan(readable, outcome.dependencies);
          const byId = new Map(planTasks.map((t) => [t.id, t]));
          const time = timeWarnings({
            ordered: planned.taskRankings.map((r) => byId.get(r.taskId)!),
            deps: outcome.dependencies,
            availableMinutes: req.availableMinutes,
            today: req.currentDate,
            nowTime: req.currentTime,
            brief: true,
          });
          // AI 순위는 바꾸지 않는다. 기본 추천과 같은 기준으로 놓칠 수 있는 마감이 있으면 맨 앞에서 알린다
          const scored = new Map(scoreTasks(req.tasks.map((t) => ({ ...t, id: toShort.get(t.id)! }) as unknown as Task), outcome.dependencies, req.currentDate, req.currentTime).map((s) => [s.task.id, s]));
          const inOrder = planned.taskRankings.map((r) => scored.get(r.taskId)!);
          const risk = deadlineRisk(inOrder, outcome.dependencies);
          if (risk) {
            const tight = time.findIndex((w) => w.includes("넉넉하지 않아"));
            if (tight >= 0) time.splice(tight, 1);
            time.unshift(riskNote(risk, (s) => inOrder.indexOf(s) + 1));
          }
          addSummary(planned, readable, (parsed as { summary?: unknown }).summary, outcome.dependencies, words, ctx.facts!, time);
          return { ok: true, recommendation: restoreIds(planned, toOrig), attempts: n, model, trail, quality, ...summarizeCalls(calls) };
        }
        violations = outcome.violations;
      } catch {
        violations = ["응답이 올바른 JSON이 아닙니다."];
      }
      trail.push(`${model}:AI_INVALID_RESPONSE`);
      record.result = "AI_INVALID_RESPONSE"; // 응답은 왔지만 JSON·검증에 실패한 호출
      lastDetail = violations.join(" / ");
      prompt = buildRetryPrompt(input, res.text.slice(0, 8000), violations);
    }

    formatTries++;
    if (formatTries >= 2 || opts.budgetMs - (Date.now() - started) < MIN_RETRY_MS) {
      return { ok: false, code: "AI_INVALID_RESPONSE", detail: lastDetail, attempts: n, trail, ...summarizeCalls(calls) };
    }
  }
  return { ok: false, code: "AI_INVALID_RESPONSE", detail: lastDetail, attempts: formatTries, trail, ...summarizeCalls(calls) };
}

/** 선후관계에 맞게 순서를 바로잡고, 안내(warnings)는 addSummary에서 합친다 */
function applyPlan(
  result: RecommendationResult,
  deps: Dependency[],
): RecommendationResult {
  const order = orderByDependencies(result.taskRankings.map((r) => r.taskId), deps);
  const reason = new Map(result.taskRankings.map((r) => [r.taskId, r.reason]));
  return {
    ...result,
    taskRankings: order.map((taskId, i) => ({ taskId, rank: i + 1, reason: reason.get(taskId)! })),
  };
}

/**
 * 종합 안내(`warnings`, 화면은 그대로 보여준다)를 만든다: 전체 근거 → 시간 부족 → 그 밖의 주의사항.
 * AI의 summary를 우선하고, 쓸 수 없으면 결과에서 확인되는 근거로 대신한다. 근거가 없으면 비운다.
 */
function addSummary(
  planned: RecommendationResult,
  readable: RecommendationResult,
  said: unknown,
  deps: Dependency[],
  words: SanitizeContext,
  facts: Facts,
  time: string[],
) {
  const userContext = words.userContext;
  const order = planned.taskRankings.map((r) => r.taskId);
  const compact = (s: string) => s.replace(/[\s.!?]/g, "");
  const reasons = planned.taskRankings.map((r) => compact(r.reason));
  const repeats = (s: string) => reasons.some((r) => r.includes(compact(s)));
  // 개별 사유를 되풀이하거나, 시간 안내와 겹치는 AI 주의사항은 뺀다
  const warnings = readable.warnings.filter((w) => !repeats(w) && !(time.length && /작업 가능 시간|시간 안에|시간이 (부족|모자)/.test(w)));

  let note = "";
  // AI 안내가 이미 추가 상황을 설명했으면 덧붙이지 않는다
  if (!(userContext && warnings.some((w) => w.includes("추가 상황")))) {
    // 서버가 순서를 바로잡았으면 AI가 설명한 순서와 다를 수 있다
    const reordered = readable.taskRankings.some((r, i) => r.taskId !== order[i]);
    // 입력에 없는 날짜·시간을 말하면 쓰지 않는다(이 문장 때문에 다시 호출하지는 않는다)
    if (!reordered && typeof said === "string" && said.trim() && findUngrounded(said, facts).length === 0) {
      note = sanitizeNote(said.trim(), words);
      if ((!userContext && note.includes("추가 상황")) || repeats(note)) note = "";
    }
    note ||=
      (userContext && evidenceNote({ userContext, tasks: words.tasks, dependencies: deps, order })) ||
      // 보여줄 안내가 하나도 없을 때만 선후 관계로 채운다(개별 사유와 겹치기 쉽다)
      (time.length + warnings.length === 0 && dependencyNote({ dependencies: deps, order })) ||
      "";
  }
  planned.warnings = fitNote([note, ...time, ...warnings].filter(Boolean), time);
}

function restoreIds(result: RecommendationResult, toOrig: Map<string, string>): RecommendationResult {
  const orig = (id: string) => toOrig.get(id)!;
  return {
    taskRankings: result.taskRankings.map((r) => ({ ...r, taskId: orig(r.taskId) })),
    projectRankings: result.projectRankings.map((r) => ({ ...r, projectId: orig(r.projectId) })),
    warnings: result.warnings,
  };
}
