import { addDays, addMonths, WEEKDAYS, weekDays, weekStart } from "./date";
import type { Task } from "./types";

export interface DayStat {
  total: number;
  done: number;
}

/** 날짜별 완료/등록 수. 저장된 작업에서 매번 계산한다(별도 저장 없음). */
export function computeDayStats(tasks: Task[]): Map<string, DayStat> {
  const map = new Map<string, DayStat>();
  for (const t of tasks) {
    const stat = map.get(t.plannedDate) ?? { total: 0, done: 0 };
    stat.total += 1;
    if (t.isCompleted) stat.done += 1;
    map.set(t.plannedDate, stat);
  }
  return map;
}

/**
 * 표시용 완료율(정수 %). 반올림 때문에 실제와 다른 단계로 보이지 않게 한다:
 * 0%는 완료가 하나도 없을 때만, 100%는 전부 끝냈을 때만 나오고 그 사이는 1~99로 고정한다.
 */
export function ratePct(done: number, total: number): number {
  if (total <= 0 || done <= 0) return 0;
  if (done >= total) return 100;
  return Math.min(99, Math.max(1, Math.round((done / total) * 100)));
}

export function pct(stat: DayStat | undefined): number | null {
  return stat && stat.total > 0 ? ratePct(stat.done, stat.total) : null;
}

/** 일별 완료율(0~1)의 평균. 모든 날이 100%일 때만 100, 하나라도 완료한 날이 있으면 1 이상 */
function meanPct(rates: number[]): number {
  const mean = rates.reduce((a, b) => a + b, 0) / rates.length;
  if (rates.every((r) => r >= 1)) return 100;
  if (rates.every((r) => r <= 0)) return 0;
  return Math.min(99, Math.max(1, Math.round(mean * 100)));
}

export type RecordMode = "week" | "month";

export interface Bar {
  key: string;
  label: string;
  /** 이 막대가 묶는 날짜 범위(해당 기간 안의 날짜만) */
  from: string;
  to: string;
  total: number;
  done: number;
  /** 할 일이 없으면 null (0%와 구분) */
  pct: number | null;
  /** 이 막대가 묶는 기간이 모두 오늘 이후다(아직 도래하지 않음). 계획만 있어도 0%로 세지 않는다 */
  future: boolean;
}

export interface RecordPeriod {
  mode: RecordMode;
  heading: string;
  from: string;
  to: string;
  bars: Bar[];
  /** 일별 완료율 산술평균. 할 일이 있는 날이 없으면 null */
  averagePct: number | null;
  completed: number;
  fullDays: number;
  hasRecords: boolean;
}

function monthLastDay(ymd: string): string {
  return addDays(addMonths(`${ymd.slice(0, 7)}-01`, 1), -1);
}

function sumRange(stats: Map<string, DayStat>, from: string, to: string) {
  let total = 0;
  let done = 0;
  const daily: number[] = [];
  let full = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const s = stats.get(d);
    if (!s || s.total === 0) continue;
    total += s.total;
    done += s.done;
    daily.push(s.done / s.total);
    if (s.done === s.total) full += 1;
  }
  return { total, done, daily, full };
}

/**
 * 내 기록의 조회 기간 계산. offset은 기준일(anchor)이 속한 주/월에서의 이동량.
 * 집계 기준은 계획일(plannedDate). 평균 완료율 = 할 일이 있는 날들의 일별 완료율 산술평균.
 */
export function buildPeriod(tasks: Task[], mode: RecordMode, anchor: string, offset: number, today: string = anchor): RecordPeriod {
  const stats = computeDayStats(tasks);
  let from: string;
  let to: string;
  let heading: string;
  let bars: Bar[];

  if (mode === "week") {
    const start = addDays(weekStart(anchor), offset * 7);
    const days = weekDays(start);
    from = days[0];
    to = days[6];
    const f = from.split("-").map(Number);
    const t = to.split("-").map(Number);
    heading = `${f[1]}월 ${f[2]}일 ~ ${t[1]}월 ${t[2]}일`;
    bars = days.map((d, i) => {
      const s = stats.get(d) ?? { total: 0, done: 0 };
      const future = d > today;
      return { key: d, label: WEEKDAYS[i], from: d, to: d, ...s, pct: future ? null : pct(s), future };
    });
  } else {
    const first = `${addMonths(`${anchor.slice(0, 7)}-01`, offset)}`;
    from = first;
    to = monthLastDay(first);
    const [y, m] = first.split("-").map(Number);
    heading = `${y}년 ${m}월`;
    bars = [];
    let cursor = from;
    let n = 1;
    while (cursor <= to) {
      const weekEnd = addDays(weekStart(cursor), 6);
      const end = weekEnd < to ? weekEnd : to;
      // 오늘 이후의 날짜는 집계하지 않는다(진행 중인 주는 오늘까지)
      const r = cursor > today ? { total: 0, done: 0 } : sumRange(stats, cursor, end < today ? end : today);
      const s = { total: r.total, done: r.done };
      bars.push({ key: cursor, label: `${n}주차`, from: cursor, to: end, ...s, pct: pct(s), future: cursor > today });
      cursor = addDays(end, 1);
      n += 1;
    }
  }

  // 요약 지표도 오늘까지만 센다. 앞으로의 날짜에 계획만 있는 할 일을 0% 날로 평균에 넣지 않는다
  const r = from > today ? { total: 0, done: 0, daily: [] as number[], full: 0 } : sumRange(stats, from, to < today ? to : today);
  return {
    mode,
    heading,
    from,
    to,
    bars,
    averagePct: r.daily.length ? meanPct(r.daily) : null,
    completed: r.done,
    fullDays: r.full,
    hasRecords: r.total > 0,
  };
}

/**
 * 최초 선택 막대. 오늘이 든 기간이면 오늘(월간은 오늘이 속한 주)이 기본이고 기록이 있을 때만 쓴다.
 * 그 외에는 완료율이 가장 높은 항목, 동률이면 가장 최근.
 */
export function defaultBarIndex(bars: Bar[], today?: string): number {
  if (today) {
    const now = bars.findIndex((b) => b.from <= today && today <= b.to);
    if (now >= 0 && bars[now].pct !== null) return now;
  }
  let best = -1;
  bars.forEach((b, i) => {
    if (!b.future && b.pct !== null && (best === -1 || b.pct >= (bars[best].pct as number))) best = i;
  });
  return best;
}

export interface DayRecord {
  date: string;
  total: number;
  done: number;
  pct: number;
}

/** 지난 기록: 오늘 이전, 할 일이 등록된 날짜, 최신순. 오늘은 상단 그래프에서 실시간으로 본다 */
export function pastRecords(tasks: Task[], today: string): DayRecord[] {
  return [...computeDayStats(tasks).entries()]
    .filter(([d, s]) => d < today && s.total > 0)
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, s]) => ({ date, total: s.total, done: s.done, pct: ratePct(s.done, s.total) }));
}

export { weekStart };
