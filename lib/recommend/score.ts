/*
 * 기본 추천의 점수·정렬. 마감까지 남은 시간, 중요도, 예상 규모, 선후 관계를 함께 본다.
 * 점수 = 긴급도(마감) + 당일 시간 압박 + 큰 작업 조기 착수 + 중요도
 */
import { daysUntilDue } from "../date";
import type { Effort, Importance, Task } from "../types";
import { dependentsOf, type Dependency } from "./plan";

/**
 * 마감 상황. overdue=지남, short=남은 시간이 최소 소요보다 짧음, imminent=1시간 이내,
 * soon=3시간 이내이거나 시작을 미루기 어려움, open=그 밖
 */
export type Pressure = "overdue" | "short" | "imminent" | "soon" | "open";

export interface Scored {
  task: Task;
  /** 마감까지 남은 날. 마감이 없으면 null */
  d: number | null;
  /** 지금부터 마감까지 남은 분(시각이 없으면 그날 끝). 현재 시각을 모르면 null */
  left: number | null;
  pressure: Pressure;
  /** 곧 마감인데, 규모 구간의 윗값만큼 걸리면 넘긴다(점수에는 쓰지 않는다) */
  mayOverrun: boolean;
  score: number;
  /** 마감 시점(30분 단위). 점수가 같을 때 비교한다 */
  deadline: number;
}

/** 규모 구간의 하한 / 대표값 / 상한(분). 상한 null은 끝이 없음. 미정은 합산하지 않는다 */
export const AT_LEAST: Record<Effort, number> = { short: 0, medium: 60, long: 120 };
export const TYPICAL: Record<Effort, number> = { short: 30, medium: 90, long: 150 };
export const AT_MOST: Record<Effort, number | null> = { short: 60, medium: 120, long: null };

const IMPORTANCE_SCORE: Record<Importance, number> = { high: 60, medium: 35, low: 10 };
const IMPORTANCE_ORDER: Record<Importance, number> = { high: 0, medium: 1, low: 2 };
const EFFORT_ORDER: Record<Effort, number> = { short: 0, medium: 1, long: 2 };

function urgencyScore(d: number | null, overdue: boolean): number {
  if (overdue) return 100;
  if (d === null) return 20; // 마감 없음을 최하위로 고정하지 않음
  if (d === 0) return 90;
  if (d === 1) return 75;
  if (d <= 3) return 55;
  if (d <= 7) return 35;
  if (d <= 14) return 20;
  return 10;
}

const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

export function scoreTasks(tasks: Task[], deps: Dependency[], today: string, nowTime?: string): Scored[] {
  return tasks.map((task) => {
    const d = daysUntilDue(task.dueDate, today);
    const end = d === null ? null : d * 1440 + toMin(task.dueTime ?? "23:59");
    const left = end === null || !nowTime ? null : end - toMin(nowTime);
    const overdue = d !== null && (d < 0 || (d === 0 && left !== null && task.dueTime !== null && left < 0));
    // 먼저 해야 하는 작업의 시간까지 있어야 이 작업을 끝낼 수 있다
    const chain = [task, ...tasks.filter((p) => dependentsOf(p.id, deps).includes(task.id))];
    const sum = (table: Record<Effort, number>) => chain.reduce((n, t) => n + (t.effort ? table[t.effort] : 0), 0);

    // 날짜가 내일이어도 3시간 안에 닥치는 마감(예: 23시에 보는 00:30)은 오늘 마감과 같이 본다
    const near = !overdue && (d === 0 || (d !== null && left !== null && left <= 180));
    let pressure: Pressure = overdue ? "overdue" : "open";
    let boost = 0;
    if (!overdue && left !== null && d !== null) {
      if (left < sum(AT_LEAST)) [pressure, boost] = ["short", 30];
      else if (near && left <= 60) [pressure, boost] = ["imminent", 40];
      else if (near && (left <= 180 || left - sum(TYPICAL) <= 60)) [pressure, boost] = ["soon", 28];
      else if (near && left <= 360 && task.dueTime !== null) boost = 10;
    }
    // '2시간 초과'는 끝이 없어 3시간으로 어림한다
    const mayOverrun = near && left !== null && task.effort !== null && task.effort !== "short" && (pressure === "soon" || pressure === "imminent") && left < sum({ short: 60, medium: 120, long: 180 });
    // 규모가 큰 작업은 마감이 며칠 남았을 때 미리 착수해야 한다. 마감이 없거나 먼 작업은 크다는 이유로 올리지 않는다
    const earlyStart = task.effort === "long" && !near && d !== null && d >= 1 && d <= 3 ? 5 : 0;
    const score = urgencyScore(near ? 0 : d, overdue) + boost + earlyStart + IMPORTANCE_SCORE[task.importance];
    return { task, d, left, pressure, mayOverrun, score, deadline: end === null ? Number.POSITIVE_INFINITY : Math.floor(end / 30) };
  });
}

/** 점수 → 마감 시점 → 중요도 → 규모(작은 것 먼저) → 모두 같으면 등록 순서 */
export function compareScored(a: Scored, b: Scored): number {
  if (b.score !== a.score) return b.score - a.score;
  if (a.deadline !== b.deadline) return a.deadline < b.deadline ? -1 : 1;
  const importance = IMPORTANCE_ORDER[a.task.importance] - IMPORTANCE_ORDER[b.task.importance];
  if (importance !== 0) return importance;
  const effort = (a.task.effort ? EFFORT_ORDER[a.task.effort] : 1) - (b.task.effort ? EFFORT_ORDER[b.task.effort] : 1);
  return effort !== 0 ? effort : a.task.createdAt.localeCompare(b.task.createdAt);
}

/**
 * 정렬한 뒤 선후 관계를 반영한다.
 * - 급한 후행 작업이 있으면 선행 작업이 그 앞자리로 올라온다
 * - 선행 작업 바로 뒤에 후행 작업을 이어 붙인다. 단, 더 급한(점수가 높거나 같은 점수에 마감이 이른) 작업이 남아 있으면 양보한다
 */
export function orderTasks(scored: Scored[], deps: Dependency[]): Scored[] {
  const sorted = [...scored].sort(compareScored);
  const byId = new Map(sorted.map((s) => [s.task.id, s]));
  const placed = new Set<string>();
  const out: Scored[] = [];
  const moreUrgent = (a: Scored, b: Scored) => a.score > b.score || (a.score === b.score && a.deadline < b.deadline);
  const place = (cur: Scored) => {
    if (placed.has(cur.task.id)) return;
    placed.add(cur.task.id);
    const before = sorted.filter((s) => deps.some((d) => d.after === cur.task.id && d.before === s.task.id));
    before.forEach(place);
    out.push(cur);
    for (const d of deps.filter((x) => x.before === cur.task.id)) {
      const next = byId.get(d.after)!;
      const ready = deps.every((x) => x.after !== d.after || placed.has(x.before));
      if (!ready || placed.has(d.after)) continue;
      if (!sorted.some((s) => s !== next && !placed.has(s.task.id) && moreUrgent(s, next))) place(next);
    }
  };
  sorted.forEach(place);
  return rescueDeadlines(out, deps);
}

/** 순서대로 했을 때 각 작업이 끝나는 누적 시간(분). 규모 미정은 1시간으로 어림한다 */
const minutes = (s: Scored) => (s.task.effort ? TYPICAL[s.task.effort] : 60);
function finishTimes(order: Scored[]): Map<Scored, number> {
  let total = 0;
  return new Map(order.map((s) => [s, (total += minutes(s))]));
}
const meets = (s: Scored, times: Map<Scored, number>) => s.left !== null && times.get(s)! <= s.left;

/**
 * 점수 순서대로 하면 곧 마감인 작업을 놓치는데, 앞당겨도 다른 작업의 마감에 지장이 없으면 앞당긴다.
 * (예: 14시 마감인 30분짜리 일은 18시 마감 묶음보다 먼저 해도 둘 다 지킬 수 있다)
 * 시간이 모자라 조정이 필요한 작업(short)보다 앞으로는 가지 않는다. 선행 작업은 함께 옮긴다.
 */
function rescueDeadlines(order: Scored[], deps: Dependency[]): Scored[] {
  let current = order;
  for (const target of rescuable(order)) {
    const moved = earlier(current, target, deps, (jumped) => !jumped.some((s) => s.pressure === "short"));
    if (moved) current = moved.order;
  }
  return current;
}

/** 오늘 마감은 남은 시간이 길어도 앞의 일이 많으면 놓칠 수 있다. 마감이 이른 것부터 */
const rescuable = (order: Scored[]) => order.filter((s) => s.left !== null && s.left > 0 && (s.d === 0 || s.left <= 360)).sort((a, b) => a.left! - b.left!);

/**
 * `target`을 이 순서대로면 놓칠 때, 다른 마감을 깨지 않고 지킬 수 있는 가장 가까운 앞자리로 옮긴 순서.
 * 놓치지 않거나 옮길 자리가 없으면 null
 */
function earlier(current: Scored[], target: Scored, deps: Dependency[], allow: (jumped: Scored[]) => boolean) {
  const before = finishTimes(current);
  if (meets(target, before)) return null;
  const block = current.filter((s) => s === target || dependentsOf(s.task.id, deps).includes(target.task.id));
  const rest = current.filter((s) => !block.includes(s));
  // 덜 흔드는 자리부터 본다
  for (let j = current.indexOf(block[0]) - 1; j >= 0; j--) {
    const next = [...rest.slice(0, j), ...block, ...rest.slice(j)];
    const after = finishTimes(next);
    const jumped = rest.slice(j);
    if (meets(target, after) && allow(jumped) && !jumped.some((s) => meets(s, before) && !meets(s, after))) return { order: next, jumped };
  }
  return null;
}

export interface Risk {
  /** 이 순서대로면 마감을 놓칠 수 있는 작업 */
  target: Scored;
  /** 그 앞에서 시간을 쓰는 작업. 시간이 모자란 작업(short)이 있으면 그것 */
  blocker: Scored;
  /** 선행 작업 없이 target만 먼저 할 수 있는가 */
  alone: boolean;
}

/**
 * 추천 순서대로 하면 놓치지만, 먼저 했다면 지킬 수 있는 가장 급한 마감. 순위는 바꾸지 않고 안내에만 쓴다(기본·AI 공용).
 */
export function deadlineRisk(order: Scored[], deps: Dependency[]): Risk | null {
  for (const target of rescuable(order)) {
    const moved = earlier(order, target, deps, () => true);
    if (!moved) continue;
    const blocker = moved.jumped.find((s) => s.pressure === "short") ?? moved.jumped[0];
    return { target, blocker, alone: deps.every((d) => d.after !== target.task.id) };
  }
  return null;
}

/** 위험과 대안을 말하는 종합 안내 한 줄. `rank`는 화면에 보이는 순위 */
export function riskNote({ target, blocker, alone }: Risk, rank: (s: Scored) => number): string {
  const [b, t] = [rank(blocker), rank(target)];
  if (blocker.pressure !== "short") return `${t}순위는 순서대로 하면 마감을 놓칠 수 있어요. 먼저 챙길 수 있는지 살펴보세요.`;
  const lead = `${b}순위를 먼저 붙잡으면 ${t}순위 마감을 놓칠 수 있어요.`;
  return alone ? `${lead} ${t}순위부터 끝내거나 ${b}순위는 필요한 부분만 해 보세요.` : `${lead} ${b}순위는 필요한 부분만 하고 넘어가 보세요.`;
}
