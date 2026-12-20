/**
 * 나의 기록 그래프 하단의 메인·서브 카피와 표정 이모지 단계.
 * 저장된 실제 기록만 규칙 기반으로 계산한다(AI 호출 없음). 한 번에 메인·서브 한 세트만 돌려준다.
 *
 * 날짜·시간대 기준은 서비스 전체와 같다: 모든 날짜는 사용자 로컬 `YYYY-MM-DD`이고 '오늘'은 호출하는 쪽이 넘긴다.
 */
import { addDays, WEEKDAYS, weekdayIndex, weekStart } from "./date";
import { EFFORT_LABEL } from "./constants";
import { computeDayStats, type DayStat } from "./stats";
import type { StoredRecommendation, Task } from "./types";

// ---------- 표정 이모지 단계 ----------

/** 0 아쉬움(Gray) · 1 작은 실천 · 2 미소 · 3 볼터치 미소(Emerald) · 4 활짝(Yellow) */
export type FaceLevel = 0 | 1 | 2 | 3 | 4;

/**
 * 실제 완료 개수와 전체 개수로 고른다(반올림한 표시 수치가 아니다). 등록한 할 일이 없으면 null.
 * 0% / 0% 초과~50% 미만 / 50% 이상~75% 미만 / 75% 이상~100% 미만 / 100%
 */
export function faceLevel(done: number, total: number): FaceLevel | null {
  if (total <= 0) return null;
  if (done <= 0) return 0;
  if (done >= total) return 4;
  if (done * 2 < total) return 1;
  if (done * 4 < total * 3) return 2;
  return 3;
}

/**
 * 기본 문구·하락 메시지 분기에 쓰는 구간(기존 기준 그대로: 80% 이상이 상단). 표정 이모지 기준과는 별개라 이모지 기준을 바꿔도 문구·분기는 달라지지 않는다.
 */
function copyLevel(done: number, total: number): FaceLevel {
  if (done <= 0) return 0;
  if (done >= total) return 4;
  if (done * 2 < total) return 1;
  if (done * 5 < total * 4) return 2;
  return 3;
}

// ---------- 메시지 ----------

/** 메인 카피의 한 조각. `em`은 브랜드 Emerald로 강조한다 */
export interface Part {
  text: string;
  em?: boolean;
}

export type FeedbackKind =
  | "future" // 아직 도래하지 않음
  | "none" // 등록한 할 일 없음
  | "streak"
  | "multiple"
  | "higher"
  | "more"
  | "top-pick"
  | "week-full"
  | "lower"
  | "pattern"
  | "default";

export interface Feedback {
  kind: FeedbackKind;
  main: Part[];
  /** 없으면 보이지 않는다 */
  sub?: string;
  /** 표정 이모지. 등록한 할 일이 없거나 미래면 null */
  face: FaceLevel | null;
}

const plain = (text: string): Part[] => [{ text }];

/** `[[...]]`로 감싼 부분을 강조(em) 조각으로 나눈다. 강조 기준: 긍정·부정이 아니라 핵심 성취·데이터 변화 */
const marked = (text: string): Part[] =>
  text
    .split(/\[\[(.+?)\]\]/)
    .map((t, i): Part => (i % 2 ? { text: t, em: true } : { text: t }))
    .filter((p) => p.text !== "");

type Tense = "today" | "past";

const DAY_DEFAULT: Record<Tense, Array<[string, string]>> = {
  today: [
    ["오늘도 가볍게 시작해 볼까요?", "가장 부담 없는 일 하나부터 시작해요"],
    ["기분 좋은 시작이에요", "하나씩 해내고 있으니 서두르지 않아도 괜찮아요"],
    ["어느새 [[절반 이상]] 해냈어요", "이 리듬 그대로 이어가 볼까요?"],
    ["이제 [[거의 다]] 왔어요", "조금만 더 하면 오늘의 계획도 마무리돼요"],
    ["오늘 할 일을 [[모두]] 끝냈어요!", "계획한 걸 지켜낸 오늘, 꽤 뿌듯하죠?"],
  ],
  past: [
    ["계획대로 흘러가지 않은 날도 있죠", "다음엔 가장 가벼운 일부터 시작해 볼까요?"],
    ["작은 실천도 의미 있어요", "해낸 일이 있다는 것만으로도 좋은 시작이에요"],
    ["[[절반 이상]] 해냈어요", "하나씩 실천하며 쌓아온 성취예요"],
    ["[[대부분]]의 일을 마쳤네요", "남은 일은 여유 있게 다시 계획해도 좋아요"],
    ["[[모든 할 일]]을 끝냈어요!", "계획을 지켜낸 하루, 정말 멋져요"],
  ],
};

/** 한 주의 맥락. 진행 중인 이번 주는 '지금까지' 기준의 진행형, 끝난 주는 회고형 */
const WEEK_DEFAULT: Record<Tense, Array<[string, string]>> = {
  today: [
    ["이번 주도 가볍게 시작해 볼까요?", "부담 없는 일부터 하나씩 시작해요"],
    ["기분 좋은 시작이에요", "서두르지 않고 하나씩 이어가도 좋아요"],
    ["어느새 [[절반 이상]] 해냈어요", "이 리듬 그대로 이어가 볼까요?"],
    ["이번 주 계획도 [[거의 다]] 왔어요", "남은 일도 차근차근 마무리해 봐요"],
    ["지금까지 계획한 일을 [[모두]] 끝냈어요!", "이번 주도 좋은 흐름을 이어가고 있네요"],
  ],
  past: [
    ["계획대로 흘러가지 않은 주도 있죠", "다음 계획은 조금 여유 있게 세워도 좋아요"],
    ["작은 실천도 의미 있어요", "해낸 일이 있다는 것만으로도 좋은 시작이에요"],
    ["한 주 계획의 [[절반 이상]]을 해냈어요", "하나씩 실천하며 쌓아온 성취예요"],
    ["[[대부분]]의 일을 마쳤네요", "남은 일은 여유 있게 다시 계획해도 좋아요"],
    ["한 주의 할 일을 [[모두]] 끝냈어요!", "계획한 걸 지켜낸 한 주, 꽤 뿌듯하죠?"],
  ],
};

const NO_TASKS = { today: ["아직 오늘의 할 일이 없어요", "할 일 하나만 가볍게 적어 볼까요?"], past: ["등록한 할 일이 없어요", undefined] } as const;
const NO_TASKS_WEEK = { today: ["아직 이번 주 기록이 없어요", "작은 계획부터 시작해 볼까요?"], past: NO_TASKS.past } as const;

function made(kind: FeedbackKind, main: Part[], sub: string | undefined, face: FaceLevel | null): Feedback {
  return { kind, main, sub, face };
}

// ---------- 비교 계산 ----------

type Stat = { total: number; done: number };

/** 이전 기록 대비 변화. 이전 기록이 없으면(total 0) 비교하지 않는다 — 0%라고 가정하지 않는다 */
interface Change {
  /** 완료율이 정확히 k배(k≥2)일 때만 값이 있다. 반올림으로 만들지 않는다 */
  multiple: number | null;
  higher: boolean;
  lower: boolean;
  /** 완료 개수가 늘어난 만큼 */
  more: number;
}

export function compare(cur: Stat, prev: Stat | undefined): Change | null {
  if (!prev || prev.total <= 0 || cur.total <= 0) return null;
  // 비율 비교는 교차곱으로 한다(부동소수점 오차 방지)
  const a = cur.done * prev.total;
  const b = prev.done * cur.total;
  let multiple: number | null = null;
  if (prev.done > 0 && a % b === 0 && a / b >= 2) multiple = a / b;
  return { multiple, higher: a > b, lower: a < b, more: Math.max(0, cur.done - prev.done) };
}

const isFull = (s: Stat | undefined): s is Stat => !!s && s.total > 0 && s.done === s.total;

/** `date`에 끝나는 연속 전체 완료 일수. 할 일이 없거나 덜 끝낸 날이 끼면 거기서 끊긴다 */
export function fullStreak(stats: Map<string, DayStat>, date: string): number {
  let n = 0;
  for (let d = date; isFull(stats.get(d)); d = addDays(d, -1)) n += 1;
  return n;
}

function sum(stats: Map<string, DayStat>, from: string, to: string): Stat & { full: number } {
  let total = 0;
  let done = 0;
  let full = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const s = stats.get(d);
    if (!s || s.total === 0) continue;
    total += s.total;
    done += s.done;
    if (s.done === s.total) full += 1;
  }
  return { total, done, full };
}

/** 그날의 추천 1순위 할 일이 실제로 완료됐는지. 추천 기록이 없거나 그 할 일이 사라졌으면 null */
export function topPickDone(rec: StoredRecommendation | undefined, tasks: Task[], date: string): boolean | null {
  const top = rec?.taskRankings.reduce<{ taskId: string; rank: number } | null>((best, r) => (!best || r.rank < best.rank ? r : best), null);
  const task = top && tasks.find((t) => t.id === top.taskId && t.plannedDate === date);
  return task ? task.isCompleted : null;
}

// ---------- 하루 단위(주간 그래프, 오늘/지난 날짜) ----------

export function dayFeedback(input: { tasks: Task[]; recommendations: Record<string, StoredRecommendation>; date: string; today: string }): Feedback {
  const { tasks, recommendations, date, today } = input;
  if (date > today) return made("future", plain("아직 도래하지 않은 날짜예요"), undefined, null);
  const stats = computeDayStats(tasks);
  const cur = stats.get(date);
  const tense: Tense = date === today ? "today" : "past";
  if (!cur || cur.total === 0) return made("none", plain(NO_TASKS[tense][0]), NO_TASKS[tense][1], null);

  const face = faceLevel(cur.done, cur.total)!;
  const copy = copyLevel(cur.done, cur.total);
  const [defMain, defSub] = DAY_DEFAULT[tense][copy];
  const base = made("default", marked(defMain), defSub, face);
  const ref = tense === "today" ? "어제" : "전날";
  const change = compare(cur, stats.get(addDays(date, -1)));
  const full = face === 4;

  const subOf = (today_: string, past: string) => (full && tense === "today" ? defSub : tense === "today" ? today_ : past);
  const compared = (): Feedback | null => {
    if (!change) return null;
    if (change.multiple) {
      return made("multiple", [{ text: `${ref}보다 완료율이 ` }, { text: `${change.multiple}배 높아졌어요!`, em: true }], subOf("이 리듬 그대로 이어가 볼까요?", "눈에 띄는 변화네요. 정말 멋져요"), face);
    }
    if (change.higher) {
      return made("higher", [{ text: `${ref}보다 완료율이 ` }, { text: "높아졌어요", em: true }], subOf("좋은 흐름을 타고 있네요", "작은 실천이 좋은 변화로 이어졌네요"), face);
    }
    if (change.more > 0) {
      return made("more", [{ text: `${ref}보다 ` }, { text: `${change.more}개의 일`, em: true }, { text: "을 더 끝냈어요" }], subOf("할 일이 하나씩 줄어드는 기분, 좋죠?", "더 많은 일을 해낸 하루였네요"), face);
    }
    return null; // 오늘은 하락·동일을 말하지 않는다. 지난 날의 하락은 아래에서 따로 처리한다
  };

  // 완료율 0%: 개인화·성취 메시지 없이 기존 0% 기본 메시지만(오늘·과거 모두. 하락 문구도 쓰지 않는다)
  if (cur.done === 0) return base;
  // 1) 3일 이상 연속 전체 완료
  const streak = full ? fullStreak(stats, date) : 0;
  if (streak >= 3) {
    return made("streak", [{ text: `${streak}일 연속`, em: true }, { text: " 모든 할 일을 끝냈어요!" }], tense === "today" ? "하루하루 쌓이는 성취, 꽤 뿌듯하죠?" : "하루하루 쌓아온 성취, 꽤 뿌듯하죠?", face);
  }
  // 2) 전체 완료 + 긍정적인 비교, 3) 전체 완료 기본
  if (full) return compared() ?? base;
  // 4~6) 배수 상승 → 상승 → 완료 개수 증가
  const up = compared();
  if (up) return up;
  // 7) 이번 주 전체 완료 일수(오늘 기록)
  if (tense === "today") {
    const days = sum(stats, weekStart(date), date).full;
    if (days >= 2) return made("week-full", [{ text: "이번 주 벌써 " }, { text: `${days}일이나`, em: true }, { text: " 모든 할 일을 끝냈어요!" }], "뿌듯한 하루가 하나둘 늘어나고 있어요", face);
  }
  // 8) 추천 1순위 완료 — 완료율이 낮아도(0% 초과 50% 미만) 중요한 일을 해낸 성취를 알려 준다. 50% 이상에서는 다른 메시지를 가리지 않도록 쓰지 않는다
  if (cur.done * 2 < cur.total && topPickDone(recommendations[date], tasks, date)) {
    return made("top-pick", [{ text: "첫 번째로 추천한 일", em: true }, { text: "을 끝냈어요" }], tense === "today" ? "한결 가벼운 마음으로 다음 일을 시작해 볼까요?" : "무엇부터 할지 고민될 땐 추천을 활용해 보세요", face);
  }
  if (tense === "today") return base;
  // 10) 지난 기록의 하락 — 현재 완료율이 80% 이상이면 기본 메시지를 우선한다
  if (change?.lower && copy < 3) return made("lower", [{ text: "전날보다 완료율이 " }, { text: "낮아졌어요", em: true }], "다음 계획은 조금 여유 있게 세워도 좋아요", face);
  return base;
}

// ---------- 한 주 단위(월간 그래프의 주차 막대) ----------

/** 개인 실행 패턴의 최소 표본(보수적으로 잡았다) */
export const PATTERN_MIN = {
  /** 분석에 쓰는 기록 일수(할 일이 등록된 지난 날) */
  days: 14,
  /** 등록 개수별: 두 그룹 각각 */
  groupDays: 5,
  /** 요일별: 전체 일수, 요일마다 */
  weekdayTotalDays: 21,
  weekdayEach: 3,
  /** 추천 1순위: 추천과 연결된 날 수 */
  topPickDays: 5,
  /** 예상 소요시간별: 그룹마다 할 일 수 */
  effortTasks: 10,
  /** 그룹 간 완료율 차이(비율) */
  gap: 0.2,
  /** 요일별: 전체 평균, 2위 요일보다 높아야 하는 폭 */
  weekdayGap: 0.15,
  weekdayLead: 0.1,
  /** 추천 1순위 완료율 */
  topPickRate: 0.7,
} as const;

/**
 * 분석 범위: 처음부터 `upTo`(선택한 기간의 마지막 날, 오늘 이전까지)의 개인 전체 기록.
 * 선택한 날짜 이후의 데이터와 아직 끝나지 않은 오늘은 넣지 않는다.
 */
export function patternInsight(input: {
  tasks: Task[];
  recommendations: Record<string, StoredRecommendation>;
  upTo: string;
  today: string;
  /** 지정하면 선택한 기간과의 관련성도 확인한다: 그 패턴에 해당하는 기록이 이 기간에 있고, 이 기간의 실제 완료율도 50% 이상일 때만 노출 */
  period?: { from: string; to: string };
}): Feedback | null {
  const last = input.upTo < addDays(input.today, -1) ? input.upTo : addDays(input.today, -1);
  const inScope = (d: string) => d <= last;
  const stats = computeDayStats(input.tasks.filter((t) => inScope(t.plannedDate)));
  const days = [...stats.entries()].filter(([, s]) => s.total > 0);
  if (days.length < PATTERN_MIN.days) return null;
  const rate = (rows: Stat[]) => rows.reduce((a, r) => a + r.done, 0) / rows.reduce((a, r) => a + r.total, 0);
  const note = (main: Part[], sub: string): Feedback => made("pattern", main, sub, null);

  // 선택한 기간(주)의 실제 기록. 오늘도 포함한다(분석 표본과 달리 이 주에 실제로 일어난 일)
  const period = input.period;
  const inPeriod = (d: string) => !period || (d >= period.from && d <= period.to);
  const pDays = [...computeDayStats(input.tasks.filter((t) => inPeriod(t.plannedDate))).entries()].filter(([, s]) => s.total > 0);
  /** 그 부분의 이 기간 완료율이 50% 이상이고 실제로 완료한 기록이 있는가 */
  const goodIn = (rows: Stat[]) => !period || (rows.length > 0 && rows.reduce((a, r) => a + r.done, 0) > 0 && rate(rows) >= 0.5);

  // 등록 개수별 완료율
  const few = days.filter(([, s]) => s.total <= 3).map(([, s]) => s);
  const many = days.filter(([, s]) => s.total > 3).map(([, s]) => s);
  if (few.length >= PATTERN_MIN.groupDays && many.length >= PATTERN_MIN.groupDays && rate(few) - rate(many) >= PATTERN_MIN.gap && goodIn(pDays.filter(([, s]) => s.total <= 3).map(([, s]) => s))) {
    return note([{ text: "할 일이 " }, { text: "3개 이하", em: true }, { text: "인 날의 완료율이 높아요" }], "다음 계획도 이 정도로 가볍게 시작해 볼까요?");
  }

  // 요일별 완료율
  if (days.length >= PATTERN_MIN.weekdayTotalDays) {
    const byDay = WEEKDAYS.map((_, i) => days.filter(([d]) => weekdayIndex(d) === i).map(([, s]) => s));
    if (byDay.every((rows) => rows.length >= PATTERN_MIN.weekdayEach)) {
      const rates = byDay.map(rate);
      const order = rates.map((r, i) => [r, i] as const).sort((a, b) => b[0] - a[0]);
      const overall = rate(days.map(([, s]) => s));
      const best = order[0][1];
      if (
        order[0][0] - overall >= PATTERN_MIN.weekdayGap &&
        order[0][0] - order[1][0] >= PATTERN_MIN.weekdayLead &&
        goodIn(pDays.filter(([d]) => weekdayIndex(d) === best).map(([, s]) => s))
      ) {
        return note([{ text: `${WEEKDAYS[order[0][1]]}요일`, em: true }, { text: "의 완료율이 가장 높아요" }], "중요한 일을 계획할 때 참고해도 좋겠어요");
      }
    }
  }

  // 추천 1순위 완료율(추천 기록과 실제 완료 여부가 연결된 날만)
  const picks = days.map(([d]) => topPickDone(input.recommendations[d], input.tasks, d)).filter((v): v is boolean => v !== null);
  if (picks.length >= PATTERN_MIN.topPickDays) {
    const share = picks.filter(Boolean).length / picks.length;
    // 선택한 기간에도 추천과 연결된 날이 있고 그 1순위를 실제로 완료한 비율이 50% 이상이어야 한다
    const pPicks = pDays.map(([d]) => topPickDone(input.recommendations[d], input.tasks, d)).filter((v): v is boolean => v !== null);
    const periodOk = !period || (pPicks.length > 0 && pPicks.filter(Boolean).length * 2 >= pPicks.length && pPicks.some(Boolean));
    if (share >= PATTERN_MIN.topPickRate && periodOk) {
      return note([{ text: "추천 1순위 할 일의 " }, { text: `${Math.round(share * 100)}%`, em: true }, { text: "를 완료했어요" }], "무엇부터 할지 고민될 땐 우선순위 추천을 활용해 보세요");
    }
  }

  // 예상 소요시간별 완료율(작업 규모. 실제 걸린 시간은 저장하지 않는다)
  const scoped = input.tasks.filter((t) => inScope(t.plannedDate) && t.effort);
  const short = scoped.filter((t) => t.effort === "short");
  const longer = scoped.filter((t) => t.effort !== "short");
  const share = (rows: Task[]) => rows.filter((t) => t.isCompleted).length / rows.length;
  const pShort = input.tasks.filter((t) => inPeriod(t.plannedDate) && t.effort === "short");
  const effortOk = !period || (pShort.length > 0 && pShort.some((t) => t.isCompleted) && share(pShort) >= 0.5);
  if (short.length >= PATTERN_MIN.effortTasks && longer.length >= PATTERN_MIN.effortTasks && share(short) - share(longer) >= PATTERN_MIN.gap && effortOk) {
    return note([{ text: EFFORT_LABEL.short, em: true }, { text: "의 할 일을 더 자주 완료했어요" }], "오래 걸리는 일도 작은 단위로 나눠 보는 건 어때요?");
  }
  return null;
}

export interface WeekInput {
  tasks: Task[];
  recommendations: Record<string, StoredRecommendation>;
  /** 막대가 묶는 기간(월 경계에서는 한 주의 일부일 수 있다) */
  from: string;
  to: string;
  today: string;
}

export function weekFeedback(input: WeekInput): Feedback {
  const { tasks, recommendations, from, to, today } = input;
  if (from > today) return made("future", plain("아직 도래하지 않은 주차예요"), undefined, null);
  const stats = computeDayStats(tasks);
  // 진행 중인 주는 오늘까지의 경과 기간만 본다
  const end = to < today ? to : today;
  const inProgress = to >= today;
  const tense: Tense = inProgress ? "today" : "past";
  const cur = sum(stats, from, end);
  if (cur.total === 0) return made("none", plain(NO_TASKS_WEEK[tense][0]), NO_TASKS_WEEK[tense][1], null);

  const face = faceLevel(cur.done, cur.total)!;
  const copy = copyLevel(cur.done, cur.total);
  const [defMain, defSub] = WEEK_DEFAULT[tense][copy];
  const base = made("default", marked(defMain), defSub, face);
  // 같은 길이의 직전 기간과 비교한다(진행 중인 주는 지난주의 같은 경과 구간)
  const prev = sum(stats, addDays(from, -7), addDays(end, -7));
  const change = compare(cur, prev);
  const ref = inProgress ? "지난주" : "앞선 주";
  const full = face === 4;

  const compared = (): Feedback | null => {
    if (!change) return null;
    if (change.multiple) {
      return made("multiple", [{ text: `${ref}보다 완료율이 ` }, { text: `${change.multiple}배 높아졌어요!`, em: true }], "한 주 단위로 봐도 눈에 띄는 변화예요", face);
    }
    if (change.higher) {
      return made("higher", [{ text: `${ref}보다 완료율이 ` }, { text: "높아졌어요", em: true }], "조금씩 쌓아온 노력이 좋은 결과로 이어졌네요", face);
    }
    if (change.more > 0) {
      return made("more", [{ text: `${ref}보다 ` }, { text: `${change.more}개의 일`, em: true }, { text: "을 더 끝냈어요" }], "한 주를 돌아보니 해낸 일이 꽤 많네요", face);
    }
    return null;
  };

  // 완료율 0%: 개인 패턴·성취 메시지 없이 기존 0% 기본 메시지만
  if (cur.done === 0) return base;
  if (full) return compared() ?? base;
  // 4~6) 배수 상승 → 상승 → 완료 개수 증가
  const up = compared();
  if (up) return up;
  // 7) 해당 주 전체 완료 일수(진행 중인 주·종료된 주)
  if (cur.full >= 2) {
    return inProgress
      ? made("week-full", [{ text: "이번 주 벌써 " }, { text: `${cur.full}일이나`, em: true }, { text: " 모든 할 일을 끝냈어요!" }], "뿌듯한 하루가 하나둘 쌓이고 있어요", face)
      : made("week-full", [{ text: `${cur.full}일 동안`, em: true }, { text: " 모든 할 일을 끝냈어요" }], "뿌듯한 하루가 하나둘 쌓였네요", face);
  }
  // 9) 개인 실행 패턴(월간 기록): 이 주의 완료율이 50% 이상이고 선택한 주와 관련 있을 때만.
  //    표본은 처음부터 이 주가 끝나는 날까지의 누적 기록이지만, 결론이 이 주의 실제 기록과 맞지 않으면 건너뛴다
  if (cur.done * 2 >= cur.total) {
    const pattern = patternInsight({ tasks, recommendations, upTo: end, today, period: { from, to: end } });
    if (pattern) return { ...pattern, face };
  }
  // 10) 진행 중인 주에는 하락·동일 비교를 보여주지 않는다. 현재 완료율이 80% 이상이면 기본 메시지를 우선한다
  if (!inProgress && change?.lower && copy < 3) {
    return made("lower", [{ text: `${ref}보다 완료율이 ` }, { text: "낮아졌어요", em: true }], "다음 계획은 조금 여유 있게 세워도 좋아요", face);
  }
  return base;
}
