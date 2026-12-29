/*
 * 순위가 정해진 뒤의 공통 처리(AI·기본 추천 공용): 작업 간 선후관계 반영, 시간 부족 안내.
 * 선후관계는 '어디서 알았는지'와 무관한 (선행 → 후행) 쌍으로 다룬다. 이후 사용자가 적는 추가 상황에서 얻은 관계도 같은 형태로 합치면 된다.
 */
import { MAX_WARNINGS } from "../constants";
import { daysUntilDue, minutesUntilDue } from "../date";
import { formatMinutes, truncate } from "../format";
import type { Effort } from "../types";

export interface Dependency {
  /** 먼저 해야 하는 작업 */
  before: string;
  /** 그 뒤에 할 수 있는 작업 */
  after: string;
}

export interface PlanTask {
  id: string;
  title: string;
  dueDate: string | null;
  dueTime: string | null;
  effort: Effort | null;
}

/** 존재하지 않는 ID·자기 자신·중복·순환을 만드는 관계는 버린다(앞에 온 관계를 우선) */
export function cleanDependencies(raw: unknown, ids: string[]): Dependency[] {
  if (!Array.isArray(raw)) return [];
  const known = new Set(ids);
  const kept: Dependency[] = [];
  const reaches = (from: string, to: string): boolean => kept.some((d) => d.before === from && (d.after === to || reaches(d.after, to)));
  for (const item of raw) {
    const { before, after } = (item ?? {}) as Partial<Dependency>;
    if (typeof before !== "string" || typeof after !== "string") continue;
    if (before === after || !known.has(before) || !known.has(after)) continue;
    if (kept.some((d) => d.before === before && d.after === after) || reaches(after, before)) continue;
    kept.push({ before, after });
  }
  return kept;
}

/**
 * 우선순위 순서를 유지하면서, 어떤 작업을 놓기 전에 그 선행 작업을 먼저 놓는다.
 * 즉 급한 후행 작업이 있으면 선행 작업이 그 앞자리로 따라 올라온다. `deps`는 cleanDependencies를 거친 값이어야 한다.
 */
export function orderByDependencies(ids: string[], deps: Dependency[]): string[] {
  const placed = new Set<string>();
  const out: string[] = [];
  const place = (id: string) => {
    if (placed.has(id)) return;
    placed.add(id);
    const prerequisites = deps.filter((d) => d.after === id).map((d) => d.before);
    prerequisites.sort((a, b) => ids.indexOf(a) - ids.indexOf(b)).forEach(place);
    out.push(id);
  };
  ids.forEach(place);
  return out;
}

/** `id`를 먼저 해야 이어서 할 수 있는 작업 전부(간접 포함) */
export function dependentsOf(id: string, deps: Dependency[]): string[] {
  const out = new Set<string>();
  const walk = (from: string) => {
    for (const d of deps) {
      if (d.before === from && !out.has(d.after)) {
        out.add(d.after);
        walk(d.after);
      }
    }
  };
  walk(id);
  return [...out];
}

/* ---------- 제목으로 추정하는 관계(기본 추천 전용) ---------- */

/** 제출·접수처럼 다른 준비가 끝나야 하는 마무리 작업. '지원서'(서류 이름)는 제외 */
// '지원'은 제목 끝에 올 때만(…공고 지원, 지원하기). "고객 지원 매뉴얼" 같은 말은 제출이 아니다
const SUBMIT = /제출|접수|신청|발송|지원(?=\s*$|\s*\(|\s*하기|\s*마감)/;
/** 제출 뒤에 하는 일은 선행 작업으로 보지 않는다 */
const AFTERWARD = /면접|후속|회신|결과|피드백|정산/;
/** 선행 작업은 제출할 것을 만드는 일이어야 한다. 대상 단어만 같은 일(영어 단어 암기 → 영어 시험 접수)은 잇지 않는다 */
const PREP = /이력서|포폴|포트폴리오|자소서|자기소개서|지원서|신청서|제안서|기획안|보고서|견적서|계획서|서류|원고|초안|증빙|작성/;
/** 같은 대상이라는 근거가 되지 않는 흔한 말 */
const COMMON = new Set([
  "정리", "작성", "제출", "접수", "신청", "발송", "지원", "지원서", "준비", "보완", "보강", "개선", "수정", "추가", "확인", "검토", "완료", "진행",
  "마무리", "업데이트", "맞춤", "기본", "최종", "관련", "오늘", "내일", "이번", "다음", "홈페이지", "공고", "서류", "자료", "작업", "디테일",
]);

function keywords(title: string): Set<string> {
  const words = title.toLowerCase().replace(/\([^)]*\)/g, " ").split(/[\s·,./&+_:|~\-[\]()]+/);
  return new Set(words.filter((w) => w.length >= 2 && !/^\d+(차|번|개|일|월)?$/.test(w) && !COMMON.has(w)));
}

/**
 * 제목만으로 확실하다고 볼 수 있는 좁은 경우만 관계로 본다:
 * 제출류 작업과, 같은 대상 단어(회사·서비스 이름 등)를 가진 제출류가 아닌 작업. 선행 후보의 마감이 더 늦으면 제외한다.
 * 그 밖의 관계는 추정하지 않는다.
 */
export function inferDependencies(tasks: PlanTask[]): Dependency[] {
  const deps: Dependency[] = [];
  for (const final of tasks.filter((t) => SUBMIT.test(t.title))) {
    const target = keywords(final.title);
    for (const prep of tasks) {
      if (SUBMIT.test(prep.title) || AFTERWARD.test(prep.title) || !PREP.test(prep.title)) continue;
      if (prep.dueDate && final.dueDate && prep.dueDate > final.dueDate) continue;
      if ([...keywords(prep.title)].some((w) => target.has(w))) deps.push({ before: prep.id, after: final.id });
    }
  }
  return deps;
}

/* ---------- 시간 안내 ---------- */

/** 규모 구간의 대표값. 부족 여부 판단에만 쓰고 화면에는 숫자로 보이지 않는다. 미정은 세지 않는다 */
const TYPICAL: Record<Effort, number> = { short: 30, medium: 90, long: 150 };
/** 구간의 하한: 이 시간은 적어도 걸린다 */
const AT_LEAST: Record<Effort, number> = { short: 0, medium: 60, long: 120 };

export function exceedsAvailable(tasks: PlanTask[], availableMinutes: number): boolean {
  return tasks.reduce((sum, t) => sum + (t.effort ? TYPICAL[t.effort] : 0), 0) > availableMinutes;
}

const q = (title: string) => `‘${truncate(title, 24)}’`;

/**
 * `ordered`는 추천 순서대로의 작업. 근거가 있을 때만 안내한다.
 * 1) 마감까지 남은 시간이 선행 작업을 포함한 최소 소요보다 짧음 2) 이날 모두 하기 어려움 → 먼저 할 작업 3) 이날 시간보다 긴 작업
 */
export function timeWarnings(input: {
  ordered: PlanTask[];
  deps: Dependency[];
  availableMinutes: number;
  today: string;
  nowTime?: string;
  /** 제목 없이 가장 중요한 안내 하나만 짧게(AI 추천의 종합 안내용) */
  brief?: boolean;
}): string[] {
  const { ordered, deps, availableMinutes, today, nowTime, brief } = input;
  if (brief) {
    // 종류별 짧은 문장. 앞에 있을수록 중요하다
    const full = timeWarnings({ ...input, brief: false });
    if (full.some((w) => w.includes("모두 끝내기는 어려워"))) return [`이날 ${formatMinutes(availableMinutes)} 안에 모두 끝내기는 어려워 보여요. 앞 순서부터 해 보세요.`];
    if (full.some((w) => w.includes("빠듯해요"))) return ["오늘 마감인 일은 시간이 넉넉하지 않아 먼저 챙기면 좋아요."];
    return full.length ? ["2시간을 넘을 수 있는 일은 시간을 따로 잡아 보세요."] : [];
  }
  const warnings: string[] = [];
  const byId = new Map(ordered.map((t) => [t.id, t]));
  const minimum = (t: PlanTask) => (t.effort ? AT_LEAST[t.effort] : 0);

  for (const t of ordered) {
    if (daysUntilDue(t.dueDate, today) !== 0) continue;
    const left = minutesUntilDue(t.dueDate, t.dueTime ?? "23:59", today, nowTime);
    if (left === null || left <= 0) continue;
    const prerequisites = ordered.filter((p) => dependentsOf(p.id, deps).includes(t.id));
    if (minimum(t) + prerequisites.reduce((sum, p) => sum + minimum(byId.get(p.id)!), 0) >= left) {
      warnings.push(`${q(t.title)}은(는) 마감까지 남은 시간이 빠듯해요. 꼭 필요한 부분부터 먼저 챙겨보세요.`);
    }
  }

  if (ordered.length > 1 && exceedsAvailable(ordered, availableMinutes)) {
    const first: PlanTask[] = [];
    for (const t of ordered.slice(0, 3)) {
      if (first.length && exceedsAvailable([...first, t], availableMinutes)) break;
      first.push(t);
    }
    warnings.push(
      `이날 ${formatMinutes(availableMinutes)} 안에 모두 끝내기는 어려워 보여요. ${first.map((t) => q(t.title)).join(", ")}부터 처리하고, 나머지는 다른 날로 옮기는 것도 고려해 보세요.`,
    );
  }

  if (availableMinutes <= 120) {
    for (const t of ordered.filter((x) => x.effort === "long").slice(0, 2)) {
      warnings.push(`${q(t.title)}은(는) 2시간을 넘을 수 있어요. 이날 작업 가능 시간(${formatMinutes(availableMinutes)})보다 길 수 있으니 따로 시간을 확보해 보세요.`);
    }
  }
  return warnings.slice(0, MAX_WARNINGS);
}
