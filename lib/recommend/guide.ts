/*
 * 기본 추천 하단의 종합 안내. 순위와 같은 입력(정렬 결과·선후 관계)에서 만들어 개별 이유와 어긋나지 않게 한다.
 * 규모는 구간이므로 합계는 범위나 최소값으로만 말한다.
 */
import { formatMinutes } from "../format";
import type { Dependency } from "./plan";
import { AT_LEAST, AT_MOST, TYPICAL, type Scored } from "./score";

/** 규모를 정한 작업들의 합계 설명. 셀 것이 없으면 null */
export function totalLabel(items: Scored[]): string | null {
  const sized = items.flatMap((s) => (s.task.effort ? [s.task.effort] : []));
  if (!sized.length) return null;
  const min = sized.reduce((n, e) => n + AT_LEAST[e], 0);
  const max = sized.some((e) => AT_MOST[e] === null) ? null : sized.reduce((n, e) => n + AT_MOST[e]!, 0);
  if (max === null) return min ? `적어도 ${formatMinutes(min)}` : null;
  return min ? `${formatMinutes(min)}~${formatMinutes(max)}` : `최대 ${formatMinutes(max)}`;
}

/** 순위 번호 묶음. 작업 제목은 바로 위 목록에 있으므로 안내에서 되풀이하지 않는다 */
function ranks(list: number[]): string {
  if (list.length > 2 && list[list.length - 1] - list[0] === list.length - 1) return `${list[0]}~${list[list.length - 1]}순위`;
  return `${list.join("·")}순위`;
}

export function buildGuide(input: { ordered: Scored[]; deps: Dependency[]; availableMinutes: number; isToday: boolean }): string[] {
  const { ordered, deps, availableMinutes, isToday } = input;
  const day = isToday ? "오늘" : "이날";
  const lines: string[] = [];
  if (!ordered.length) return lines;
  const rank = (s: Scored) => ordered.indexOf(s) + 1;
  const size = (s: Scored) => (s.task.effort ? TYPICAL[s.task.effort] : 0);
  const dueNow = (s: Scored) => s.d !== null && (s.d <= 0 || s.pressure !== "open");

  // 1) 시간이 급한 작업: 순위상 가장 앞의 것
  const urgent = ordered.find((s) => s.pressure === "short" || s.pressure === "imminent" || s.pressure === "soon");
  if (urgent) {
    const due = urgent.task.dueTime ? `${urgent.task.dueTime} 마감` : "오늘 마감";
    lines.push(urgent.pressure === "short" ? `${rank(urgent)}순위는 ${due}까지 시간이 빠듯해요.` : `${rank(urgent)}순위는 ${due}이라 먼저 처리해 보세요.`);
  }
  const overdue = ordered.filter((s) => s.pressure === "overdue").length;
  if (overdue) lines.push(`마감이 지난 작업이 ${overdue}개 있어요. 일정을 다시 확인해 보세요.`);

  // 2) 가용 시간과 전체 작업량
  if (ordered.length > 1 && ordered.reduce((n, s) => n + size(s), 0) > availableMinutes) {
    const min = ordered.reduce((n, s) => n + (s.task.effort ? AT_LEAST[s.task.effort] : 0), 0);
    const total = totalLabel(ordered);
    const unsized = ordered.filter((s) => !s.task.effort).length;
    const amount = total ? `모두 합치면 ${total}${unsized ? `(규모 미정 ${unsized}개 제외)` : ""}이라 ` : "";
    lines.push(`${amount}${day} 가용시간 ${formatMinutes(availableMinutes)} 안에 모두 끝내기는 ${min > availableMinutes ? "어려워요." : "어려워 보여요."}`);

    // 3) 그 시간 안에서 할 것. 순위대로 담고, 안 들어가는 작업 뒤에서는 마감이 닥친 것만 더 담는다
    const picked: Scored[] = [ordered[0]];
    const split = size(ordered[0]) > availableMinutes;
    let used = split ? 0 : size(ordered[0]);
    let skipped = false;
    for (const s of ordered.slice(1)) {
      const ready = deps.every((d) => d.after !== s.task.id || picked.some((p) => p.task.id === d.before));
      if (ready && used + size(s) <= availableMinutes && (dueNow(s) || (!split && !skipped))) {
        picked.push(s);
        used += size(s);
      } else skipped = true;
    }
    if (split) {
      // 1순위를 한 번에 못 끝내면, 그 시간에 처리할 수 있는 마감 닥친 일을 함께 알려 준다
      const quick = picked[1];
      // 시간이 빠듯한 1순위에는 카드에서 이미 조정을 안내하므로 '나눠서'를 덧붙이지 않는다
      const tight = picked[0].pressure === "short";
      const extra = quick ? `짧게 처리할 일이 필요하면 ${rank(quick)}순위를 살펴보세요.` : "";
      // 두 문장으로 나눠 둔다: 한쪽 작업을 완료하면 그 문장만 빠진다
      if (!tight) lines.push(quick ? "1순위는 나눠서 진행해 보세요." : `${day}은 1순위를 나눠서 시작해 보세요.`);
      if (extra) lines.push(extra);
    } else {
      const names = picked.slice(0, 3).map(rank);
      lines.push(names.length > 1 ? `${day}은 ${ranks(names)}를 목표로 해 보세요.` : `${day}은 ${names[0]}순위부터 시작해 보세요.`);
    }

    const rest = ordered.filter((s) => !(split ? picked.slice(0, 2) : picked).includes(s));
    const tomorrow = rest.filter((s) => !dueNow(s) && s.d === 1).length;
    // 오늘·지난 마감의 조정 안내는 각 작업 카드에 있어 여기서 되풀이하지 않는다
    const later = rest.length - rest.filter(dueNow).length - tomorrow;
    const parts: string[] = [];
    if (tomorrow) parts.push(`내일 마감 ${tomorrow}개는 조금이라도 시작해 두면 좋아요.`);
    if (later) parts.push(`여유 있는 ${later}개는 다른 날로 옮겨도 돼요.`);
    if (parts.length) lines.push(parts.join(" "));
  } else if (ordered.length > 2) {
    // 시간이 넉넉할 때만 이어서 할 일을 따로 알려 준다
    const at = (id: string) => ordered.findIndex((s) => s.task.id === id);
    const chain = deps.find((d) => at(d.before) < at(d.after));
    if (chain) lines.push(`${at(chain.before) + 1}순위를 마친 뒤 ${at(chain.after) + 1}순위로 이어가 보세요.`);
  }
  return lines;
}
