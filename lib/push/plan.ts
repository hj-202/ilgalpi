/*
 * 알림 발송 규칙(순수 함수). DB·네트워크를 모르고, "지금 이 사용자에게 어떤 알림을 보내야 하는가"만 계산한다.
 * 발송 직전의 최신 할 일 상태를 넣어 호출하므로 완료·삭제·마감 변경은 자동으로 반영된다.
 *
 * A. 마감 날짜+시간 지정: 마감 60분 전부터 마감 전까지, 미완료일 때 1회
 * B. 날짜만 지정: 마감일 18시 1차(18~21시 사이에만), 23시 2차(23:00~23:30)
 * C. 기한 없음: 오늘(planned_date) 등록분 중 23시 미완료 리마인드
 * 23시의 B·C는 하루 한 건으로 통합한다(`evening23:<날짜>` 한 키).
 */
import { localParts, zonedToUtc } from "./zone";

export interface PushTask {
  id: string;
  title: string;
  plannedDate: string;
  dueDate: string | null;
  dueTime: string | null;
  isCompleted: boolean;
  /** 마감(날짜·시간)을 처음 정했거나 마지막으로 바꾼 시각(ISO). DB 트리거가 채운다. 없으면 createdAt */
  dueSetAt: string | null;
  createdAt: string;
}

export type PushKind = "due1h" | "date18" | "date23" | "nodue23" | "merged23";

export interface PlannedPush {
  kind: PushKind;
  /** 같은 사용자·같은 회차의 중복 발송을 막는 키 */
  dedupeKey: string;
  title: string;
  body: string;
  /** 알림을 눌렀을 때 열 주소(앱 안 경로) */
  url: string;
  /** 같은 종류 알림끼리 교체되도록 알림 태그 */
  tag: string;
}

export const DUE_LEAD_MIN = 60;
export const DATE18_FROM = 18 * 60;
export const DATE18_UNTIL = 21 * 60;
export const EVENING_FROM = 23 * 60;
export const EVENING_UNTIL = 23 * 60 + 30;
/** 23시 알림 문구("1시간 남은")가 어색해지지 않는 최대 지연(분) */
export const EVENING_ON_TIME_MIN = 10;

const MAX_TITLE = 20;

/** 잠금 화면 노출을 줄이려고 할 일명은 20자까지만(넘으면 말줄임표) */
export function clipTitle(title: string): string {
  const chars = [...title.trim()];
  return chars.length > MAX_TITLE ? `${chars.slice(0, MAX_TITLE).join("")}…` : chars.join("");
}

function setAt(t: PushTask): number {
  return Date.parse(t.dueSetAt ?? t.createdAt);
}

function remainText(minutes: number): string {
  return minutes >= 55 ? "1시간" : `${Math.max(1, minutes)}분`;
}

export function planPushes(input: { tasks: PushTask[]; now: Date; tz: string }): PlannedPush[] {
  const { tasks, now, tz } = input;
  const out: PlannedPush[] = [];
  const nowMs = now.getTime();
  const local = localParts(now, tz);
  const open = tasks.filter((t) => !t.isCompleted);

  // A. 마감 시간 지정형 — 각 할 일마다 한 건
  for (const t of open) {
    if (!t.dueDate || !t.dueTime) continue;
    const dueAt = zonedToUtc(t.dueDate, t.dueTime, tz).getTime();
    const from = dueAt - DUE_LEAD_MIN * 60_000;
    if (nowMs < from || nowMs >= dueAt) continue; // 아직 이르거나 이미 마감이 지남
    // 마감 1시간 이내에 새로 등록했거나 마감 일시를 바꾼 경우만 건너뛴다(제목·소요시간 수정은 무관)
    if (setAt(t) > from) continue;
    const remain = remainText(Math.ceil((dueAt - nowMs) / 60_000));
    out.push({
      kind: "due1h",
      dedupeKey: `due1h:${t.id}:${t.dueDate}T${t.dueTime}`,
      title: "할 일의 마감 시간이 다가와요",
      body: `‘${clipTitle(t.title)}’ 마감까지 ${remain} 남았어요.`,
      url: `/?d=${t.plannedDate}&t=${t.id}&n=due1h`,
      tag: `due1h:${t.id}`,
    });
  }

  const dated = open.filter((t) => t.dueDate === local.date && !t.dueTime);
  const undated = open.filter((t) => !t.dueDate && t.plannedDate === local.date);

  // B. 날짜 지정형 18시 — 18시 이전에 정한 마감이 있을 때만(18시 이후 등록분은 23시에)
  if (local.minutes >= DATE18_FROM && local.minutes < DATE18_UNTIL && dated.length > 0) {
    const t18 = zonedToUtc(local.date, "18:00", tz).getTime();
    if (dated.some((t) => setAt(t) <= t18)) {
      out.push({
        kind: "date18",
        dedupeKey: `date18:${local.date}`,
        title: "오늘까지 완료해야 할 일이 있어요",
        body: `오늘 마감 예정인 할 일이 ${dated.length}개 남았어요.`,
        url: `/?d=${local.date}&n=date18`,
        tag: `date18:${local.date}`,
      });
    }
  }

  // B·C 23시 — 하루 한 건으로 통합. 23시 이후에 등록한 건은 이 알림을 일으키지 않는다
  if (local.minutes >= EVENING_FROM && local.minutes < EVENING_UNTIL) {
    const t23 = zonedToUtc(local.date, "23:00", tz).getTime();
    const triggerB = dated.some((t) => setAt(t) < t23);
    const triggerC = undated.some((t) => Date.parse(t.createdAt) < t23);
    const base = { dedupeKey: `evening23:${local.date}`, tag: `evening23:${local.date}` };
    const onTime = local.minutes - EVENING_FROM < EVENING_ON_TIME_MIN;
    if (triggerB && triggerC) {
      out.push({
        ...base,
        kind: "merged23",
        title: "오늘의 할 일을 확인해 보세요",
        body: `오늘 마감 예정인 할 일 ${dated.length}개와 기한 없는 할 일 ${undated.length}개가 남았어요.`,
        url: `/?d=${local.date}&n=merged23`,
      });
    } else if (triggerB) {
      out.push({
        ...base,
        kind: "date23",
        title: "할 일의 마감이 얼마 남지 않았어요",
        body: onTime ? `오늘 마감까지 1시간 남은 할 일이 ${dated.length}개 있어요.` : `오늘 마감이 얼마 남지 않은 할 일이 ${dated.length}개 있어요.`,
        url: `/?d=${local.date}&n=date23`,
      });
    } else if (triggerC) {
      out.push({
        ...base,
        kind: "nodue23",
        title: "오늘의 할 일을 확인해 보세요",
        body: `아직 완료하지 않은 할 일이 ${undated.length}개 있어요.`,
        url: `/?d=${local.date}&n=nodue23`,
      });
    }
  }
  return out;
}
