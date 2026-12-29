/*
 * 기본 추천 하단의 종합 안내. 순위와 같은 입력(정렬 결과·선후 관계)에서 만들어 개별 이유와 어긋나지 않게 한다.
 * 규모는 구간이므로 합계는 범위나 최소값으로만 말한다.
 */
import { formatMinutes, truncate } from "../format";
import { josa } from "./sanitize";
import type { Dependency } from "./plan";
import { AT_LEAST, AT_MOST, TYPICAL, type Scored } from "./score";

/** 안내에 인용하는 제목 길이. 모바일에서 안내가 길어지지 않게 줄인다(display.ts가 같은 값으로 찾는다) */
export const GUIDE_TITLE_MAX = 20;
const q = (title: string) => `‘${truncate(title, GUIDE_TITLE_MAX)}’`;
const topic = (title: string) => `${q(title)}${josa(q(title), "은", "는")}`;

/** 규모를 정한 작업들의 합계 설명. 셀 것이 없으면 null */
export function totalLabel(items: Scored[]): string | null {
  const sized = items.flatMap((s) => (s.task.effort ? [s.task.effort] : []));
  if (!sized.length) return null;
  const min = sized.reduce((n, e) => n + AT_LEAST[e], 0);
  const max = sized.some((e) => AT_MOST[e] === null) ? null : sized.reduce((n, e) => n + AT_MOST[e]!, 0);
  if (max === null) return min ? `적어도 ${formatMinutes(min)}` : null;
  return min ? `${formatMinutes(min)}~${formatMinutes(max)}` : `최대 ${formatMinutes(max)}`;
}

export function buildGuide(input: { ordered: Scored[]; deps: Dependency[]; availableMinutes: number; isToday: boolean }): string[] {
  const { ordered, deps, availableMinutes, isToday } = input;
  const day = isToday ? "오늘" : "이날";
  const lines: string[] = [];
  if (!ordered.length) return lines;

  // 1) 시간이 급한 작업: 순위상 가장 앞의 것
  const urgent = ordered.find((s) => s.pressure === "short" || s.pressure === "imminent" || s.pressure === "soon");
  const due = (s: Scored) => (s.task.dueTime ? `${s.task.dueTime} 마감` : "오늘 마감");

  // 2) 가용 시간과 전체 작업량, 3) 그 안에서 할 것
  const typical = ordered.reduce((n, s) => n + (s.task.effort ? TYPICAL[s.task.effort] : 0), 0);
  const overflow = ordered.length > 1 && typical > availableMinutes;
  const fits: Scored[] = [];
  let used = 0;
  for (const s of ordered) {
    used += s.task.effort ? TYPICAL[s.task.effort] : 0;
    if (fits.length && used > availableMinutes) break;
    fits.push(s);
  }
  const first = fits[0];
  const split = overflow && first.task.effort !== null && TYPICAL[first.task.effort] > availableMinutes;
  // 아래 순서 안내의 첫 작업이 그 급한 작업이면 마감을 순서 안에 함께 적어 같은 말을 되풀이하지 않는다
  const merged = overflow && !split && urgent === first && urgent?.pressure !== "short";

  if (urgent && !merged) {
    lines.push(
      urgent.pressure === "short"
        ? `${topic(urgent.task.title)} ${due(urgent)}까지 시간이 빠듯해요. 범위를 줄이거나 마감 조정이 가능한지 먼저 확인해 보세요.`
        : `${topic(urgent.task.title)} ${due(urgent)}이라 먼저 처리해 보세요.`,
    );
  }
  const overdue = ordered.filter((s) => s.pressure === "overdue").length;
  if (overdue) lines.push(`마감이 지난 작업이 ${overdue}개 있어요. 일정을 다시 확인해 보세요.`);

  if (overflow) {
    const min = ordered.reduce((n, s) => n + (s.task.effort ? AT_LEAST[s.task.effort] : 0), 0);
    const total = totalLabel(ordered);
    const unsized = ordered.filter((s) => !s.task.effort).length;
    const amount = total ? `모두 합치면 ${total}${unsized ? `(규모 미정 ${unsized}개 제외)` : ""}이라 ` : "";
    lines.push(`${amount}${day} 가용시간 ${formatMinutes(availableMinutes)} 안에 모두 끝내기는 ${min > availableMinutes ? "어려워요." : "어려워 보여요."}`);

    // 화살표 순서는 순위 그대로라 선후 관계도 함께 드러난다
    // 시간이 빠듯한 작업에는 위에서 이미 범위 조정을 안내했다
    if (split) {
      if (first.pressure !== "short") lines.push(`${topic(first.task.title)} 한 번에 끝내기보다 나눠서 진행해 보세요.`);
    } else {
      const names = fits.slice(0, 3).map((s) => (merged && s === first ? `${q(s.task.title)}(${due(s)})` : q(s.task.title)));
      lines.push(names.length > 1 ? `${day}은 ${names.join(" → ")} 순서를 목표로 해 보세요.` : `${day}은 ${names[0]}부터 시작해 보세요.`);
    }

    const rest = ordered.slice(fits.length);
    const dueNow = rest.filter((s) => s.d !== null && (s.d <= 0 || s.pressure !== "open")).length;
    const tomorrow = rest.filter((s) => s.d === 1 && s.pressure === "open").length;
    const later = rest.length - dueNow - tomorrow;
    const parts: string[] = [];
    if (dueNow) parts.push(`마감이 오늘이거나 지난 나머지 ${dueNow}개는 범위를 줄이거나 일정 조정이 가능한지 확인해 보세요.`);
    if (tomorrow) parts.push(`내일 마감인 ${tomorrow}개는 ${day} 조금이라도 시작할 수 있는지 살펴보세요.`);
    if (later) parts.push(`마감에 여유가 있는 ${later}개는 다른 날로 옮겨도 괜찮아요.`);
    if (parts.length) lines.push(parts.join(" "));
  } else if (ordered.length > 2) {
    // 시간이 넉넉할 때만 이어서 할 일을 따로 알려 준다
    const rank = (id: string) => ordered.findIndex((s) => s.task.id === id);
    const chain = deps.find((d) => rank(d.before) < rank(d.after));
    if (chain) {
      const before = q(ordered[rank(chain.before)].task.title);
      const after = q(ordered[rank(chain.after)].task.title);
      lines.push(`${before}${josa(before, "을", "를")} 마친 뒤 ${after}${josa(after, "으로", "로")} 이어가 보세요.`);
    }
  }
  return lines;
}
